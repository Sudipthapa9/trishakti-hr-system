import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";

const root = fileURLToPath(new URL("../", import.meta.url));
const windows = process.platform === "win32";
const python = resolve(root, "cv-screening/.venv", windows ? "Scripts/python.exe" : "bin/python");
const children = new Set();
let stopping = false;

function run(cwd, command, args) {
  const result = spawnSync(command, args, { cwd: resolve(root, cwd), stdio: "inherit" });
  if (result.error || result.status !== 0) throw Error("Failed: " + [command, ...args].join(" "));
}

function setupPython() {
  if (!existsSync(python)) {
    const command = process.env.PYTHON || (windows ? "python" : "python3");
    run("cv-screening", command, ["-m", "venv", ".venv"]);
  }
  const marker = resolve(root, "cv-screening/.venv/requirements.sha256");
  const hash = createHash("sha256").update(readFileSync(resolve(root,"cv-screening/requirements.txt"))).digest("hex");
  if (!existsSync(marker) || readFileSync(marker, "utf8") !== hash) {
    run("cv-screening", python, ["-m", "pip", "install", "--disable-pip-version-check", "-r", "requirements.txt"]);
    writeFileSync(marker, hash);
  }
}

function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill();
  setTimeout(() => { for (const child of children) child.kill("SIGKILL"); }, 4000).unref();
}

function start(cwd, command, args) {
  const child = spawn(command, args, { cwd: resolve(root,cwd), stdio: "inherit" });
  children.add(child);
  child.on("error", error => { console.error(error.message); stop(1); });
  child.on("exit", () => {
    children.delete(child);
    if (!stopping) {
      console.error(cwd + " exited unexpectedly. Stopping the other services.");
      stop(1);
    }
  });
}

async function checkPort(port, host) {
  await new Promise((accept, reject) => {
    const probe = createServer();
    probe.on("error", () => reject(Error("Port " + port + " is unavailable. Stop the previous service and retry.")));
    probe.listen(port, host, () => probe.close(accept));
  });
}

async function ready(url, expected, headers) {
  for (let i = 0; i < 120 && !stopping; i++) {
    try {
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(1500) });
      await response.body?.cancel();
      if (response.status === expected && (!headers?.Origin ||
          response.headers.get("access-control-allow-origin") === headers.Origin)) return;
    } catch { /* The service may still be importing dependencies. */ }
    await delay(500);
  }
  if (!stopping) throw Error("Service did not become ready: " + url);
}

try {
  if (process.argv.includes("--screening-test")) {
    process.env.TEST_SCREENING = "1";
    run("backend", process.execPath, ["--test", "tests/local-auth.test.js"]);
  } else if (process.argv.includes("--test")) {
    setupPython();
    run("cv-screening", python, ["-m", "unittest", "discover", "-s", "tests", "-v"]);
  } else {
    if (!existsSync(resolve(root,"backend/.env")) && !process.env.DATABASE_URL)
      throw Error("Configure backend/.env using backend/.env.example first.");
    await Promise.all([checkPort(4000,"127.0.0.1"), checkPort(5173,"localhost"), checkPort(8000,"127.0.0.1")]);
    for (const dir of ["backend","frontend"]) {
      const lock = readFileSync(resolve(root,dir,"package-lock.json"),"utf8");
      const installed = resolve(root,dir,"node_modules/.package-lock.json");
      const packages = existsSync(installed) ? JSON.parse(readFileSync(installed,"utf8")).packages : {};
      const required = JSON.parse(lock).packages;
      const missing = Object.entries(required).some(([name,entry]) =>
        name && !entry.optional && packages[name]?.version !== entry.version);
      if (missing) run(dir, process.execPath, [process.env.npm_execpath,"ci","--no-audit","--no-fund"]);
    }
    setupPython();
    process.on("SIGINT", () => stop(0));
    process.on("SIGTERM", () => stop(0));
    start("cv-screening",python,["-m","uvicorn","app:app","--host","127.0.0.1","--port","8000"]);
    start("backend",process.execPath,["--watch","src/server.js"]);
    start("frontend",process.execPath,["node_modules/vite/bin/vite.js","--strictPort","--port","5173"]);
    await Promise.all([
      ready("http://127.0.0.1:8000/health",200),
      ready("http://localhost:4000/api/auth/session",401, {
        Origin: "http://localhost:5173", "X-TSHR": "1",
      }),
      ready("http://localhost:5173/",200),
    ]);
    if (!stopping) console.log("Trishakti HR ready at http://localhost:5173/  |  API 4000  |  CV screening 8000");
  }
} catch (error) {
  console.error(error.message);
  stop(1);
}
