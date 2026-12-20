/** One-time, explicit reset of HR data and local accounts for manual testing. */
const fs = require("node:fs");
const path = require("node:path");
const { gzipSync } = require("node:zlib");
const { createHash } = require("node:crypto");
require("dotenv").config({ path: path.join(__dirname, "../.env"), quiet: true });
const pool = require("../src/config/db");

const tables = {
  public: ["application_resumes", "applications", "candidates", "communications",
    "employee_changes", "employee_documents", "employees", "interviews", "jobs",
    "offer_responses", "offers", "onboarding"],
  tshr_auth: ["accounts", "sessions"],
};
const names = Object.entries(tables).flatMap(([schema, list]) =>
  list.map((table) => `${schema}.${table}`));

async function main() {
  if (!["--inspect", "--apply"].includes(process.argv[2]))
    throw Error("Use --inspect or --apply. This removes all HR records and staff accounts.");
  const client = await pool.connect();
  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ");
    await client.query("SET LOCAL lock_timeout='10s'");
    const data = {};
    const counts = {};
    for (const name of names) {
      const rows = (await client.query(`SELECT * FROM ${name}`)).rows;
      counts[name] = rows.length;
      if (process.argv[2] === "--apply") data[name] = rows;
    }
    if (process.argv[2] === "--inspect") {
      await client.query("ROLLBACK");
      console.log(JSON.stringify({ mode: "read-only", counts }));
      return;
    }
    const folder = path.resolve(__dirname, "../../private/test-reset");
    fs.mkdirSync(folder, { recursive: true });
    const backup = path.join(folder, `before-reset-${new Date().toISOString().replace(/[:.]/g, "-")}.json.gz`);
    const bytes = gzipSync(Buffer.from(JSON.stringify({ createdAt: new Date().toISOString(), data })));
    fs.writeFileSync(backup, bytes, { flag: "wx" });
    const checksum = createHash("sha256").update(fs.readFileSync(backup)).digest("hex");
    if (checksum !== createHash("sha256").update(bytes).digest("hex"))
      throw Error("Backup verification failed; nothing was deleted.");
    await client.query(`TRUNCATE ${names.join(", ")} RESTART IDENTITY CASCADE`);
    for (const name of names) {
      const remaining = (await client.query(`SELECT count(*)::int AS n FROM ${name}`)).rows[0].n;
      if (remaining !== 0) throw Error(`Reset verification failed for ${name}.`);
    }
    await client.query("COMMIT");
    console.log(JSON.stringify({ removed: counts, backup, sha256: checksum }));
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw Error(error.code || error.message);
  } finally {
    client.release();
    await pool.end();
  }
}
main().catch((error) => { console.error("Database reset failed (" + error.message + ")."); process.exitCode = 1; });
