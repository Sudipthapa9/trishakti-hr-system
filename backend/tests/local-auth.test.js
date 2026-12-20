const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const { PGlite } = require("@electric-sql/pglite");

test("register pending accounts and enforce them with local sessions", async t => {
  const client = new PGlite();
  t.after(() => client.close());
  const pool = require("../src/config/db");
  pool.query = async (sql,args) => {
    const result = await client.query(sql,args);
    return { rows: result.rows, rowCount: result.rows.length || result.affectedRows };
  };
  for (const file of ["012_local_auth", "013_password_setup", "014_recovery_email"]) {
    await client.exec(readFileSync(require.resolve("../migrations/"+file+".sql"),"utf8"));
  }
  const sent = [];
  t.mock.method(require("../src/services/brevo"),"sendTransactionalEmail",async mail=>sent.push(mail));
  const { digest } = require("../src/services/local-auth");
  const app = require("express")();
  // Exercise individual roles without exposing diagnostic routes in the live API.
  const authenticate = require("../src/middleware/auth");
  const requireRole = require("../src/middleware/rbac");
  for (const role of ["hr", "manager"]) {
    app.get("/api/test/" + role + "-only", authenticate, requireRole(role),
      (_req, res) => res.sendStatus(200));
  }
  app.use(require("../src/app"));
  const server = app.listen(0,"127.0.0.1");
  await once(server,"listening");
  t.after(()=>server.close());
  const base = "http://127.0.0.1:" + server.address().port + "/api/";
  let cookie = "";
  const request = (path, data, headers={}) => fetch(base+path,{
    method:data?"POST":"GET", headers:{"X-TSHR":"1","Content-Type":"application/json",cookie,...headers},
    body: data ? JSON.stringify(data) : undefined
  });
  cookie = "login_user_token=unrelated";
  const anonymous = await request("auth/session");
  assert.equal(anonymous.status,401);
  assert.equal((await anonymous.json()).code, "trishakti.auth.session_invalid");
  const denied = await request("auth/login", {username:"unknown",password:"invalid"});
  assert.equal(denied.status,401);
  assert.equal((await denied.json()).code, "trishakti.auth.invalid_credentials");
  const boundaryUser = "staff-" + randomUUID();
  const boundaryEmail = randomUUID() + "@example.org";
  assert.equal((await request("auth/signup", {username:boundaryUser,email:boundaryEmail,password:"1234567"})).status,422);
  assert.equal((await request("auth/signup", {username:boundaryUser,email:boundaryEmail,password:"12345678"})).status,201);
  assert.equal((await request("auth/login",{}, {Origin:"https://invalid.example"})).status,403);
  for (const roles of [[],["hr"],["manager"],["hr-head"],["hr","hr-head"],["manager","hr"]]) {
    const sub = randomUUID();
    const username = "staff-" + sub;
    const password = randomUUID();
    const email = sub+"@example.org";
    const signup = () => request("auth/signup",{username,email,password,roles:["hr-head"]});
    assert.equal((await signup()).status,201);
    const account = (await pool.query("SELECT subject,roles FROM tshr_auth.accounts WHERE username=$1",[username])).rows[0];
    assert.deepEqual(account.roles,[]);
    if (!roles.length) {
      assert.equal((await signup()).status,409);
      const code = require("node:crypto").randomBytes(24).toString("hex");
      await pool.query("UPDATE tshr_auth.accounts SET password_hash=NULL, reset_digest=$1,reset_until=now()+interval '1 minute' WHERE subject=$2",[digest(code),account.subject]);
      assert.equal((await request("auth/reset",{code,password})).status,204);
      assert.equal((await request("auth/reset",{code,password})).status,400);
    }
    await pool.query("UPDATE tshr_auth.accounts SET roles=$1 WHERE subject=$2",[roles,account.subject]);
    assert.equal((await request("auth/login",{username,password:"invalid"})).status,401);
    const login = await request("auth/login",{username,password});
    assert.equal(login.status,204);
    assert.match(login.headers.get("set-cookie"),/Path=\/api;.*HttpOnly.*SameSite=Strict/);
    cookie = login.headers.get("set-cookie").split(";")[0];
    if (!roles.length) {
      assert.equal((await request("auth/forgot",{email:"unknown@example.org"})).status,202);
      assert.equal((await request("auth/forgot",{email})).status,202);
      await pool.query("SELECT 1");
      assert.equal(sent.length,1);
      assert.equal(sent[0].email,email);
      const url = new URL(sent[0].resetLink);
      assert.equal(url.pathname,"/reset-password");
      const code = url.hash.slice(1);
      assert.match(code,/^[a-f0-9]{48}$/);
      assert.equal((await request("auth/forgot",{email})).status,202);
      await pool.query("SELECT 1");
      assert.equal(sent.length,1);
      const nextPassword = randomUUID();
      assert.equal((await request("auth/reset",{code,password:nextPassword})).status,204);
      assert.equal((await request("auth/reset",{code,password})).status,400);
      assert.equal((await request("auth/session")).status,401);
      assert.equal((await request("auth/login",{username,password})).status,401);
      const again = await request("auth/login",{username,password:nextPassword});
      assert.equal(again.status,204);
      cookie = again.headers.get("set-cookie").split(";")[0];
    }
    const profile = (await (await request("auth/session")).json()).data;
    assert.ok(Date.parse(profile.expiresAt) > Date.now());
    assert.equal(profile.username,username);
    assert.deepEqual(profile.roles.sort(),roles.sort());
    const hr = roles.includes("hr") || roles.includes("hr-head");
    for (const [path,body,expected] of [
      ["test/hr-only",null,roles.includes("hr")?200:403],
      ["test/manager-only",null,roles.includes("manager")?200:403],
      ["jobs",{},hr?422:403]
    ]) {
      assert.equal((await request(path,body)).status,expected,path);
    }
    if (!hr) for (const path of ["jobs","applications","candidates","communications","offers",
      "employees","interviews","dashboard","employees/"+sub+"/documents"])
      assert.equal((await request(path)).status,403,path);
    if (!hr) assert.equal((await request("offers/"+sub+"/hire",{expectedVersion:1})).status,403);
    const screening = "screening/" + sub;
    if (!hr) assert.equal((await request(screening,{})).status,403);
    if (process.env.TEST_SCREENING === "1" && roles.join() === "hr") {
      await testScreening(client, request, sub);
    }
    await pool.query("UPDATE tshr_auth.accounts SET roles='{}' WHERE subject=$1",[account.subject]);
    assert.equal((await request("jobs",{})).status,403);
    await pool.query("UPDATE tshr_auth.accounts SET enabled=false WHERE subject=$1",[account.subject]);
    assert.equal((await request("auth/session")).status,401);
    await pool.query("UPDATE tshr_auth.accounts SET enabled=true WHERE subject=$1",[account.subject]);
    assert.equal((await request("auth/logout",{})).status,204);
    assert.equal((await request("auth/session")).status,401);
  }
});


// Optional end-to-end check using synthetic documents and the running local Python service.
async function testScreening(client, request, id) {
  const { execFileSync } = require("node:child_process");
  const cwd = require("node:path").resolve(__dirname, "../../cv-screening");
  const python = process.platform === "win32" ? ".venv/Scripts/python.exe" : ".venv/bin/python";
  const docs = JSON.parse(execFileSync(require("node:path").resolve(cwd,python),["-c",
    "import sys,json,base64;sys.path.insert(0,'tests');from test_documents import pdf,docx;print(json.dumps([base64.b64encode(b).decode() for b in [pdf('Python SQL'),docx('Illustration design'),pdf('')]]))"
  ], {cwd, encoding:"utf8"}));
  await client.exec(`
    CREATE TABLE jobs(id uuid,title text,description text,responsibilities text,required_skills jsonb,preferred_skills jsonb);
    CREATE TABLE applications(id uuid,job_id uuid,full_name text,candidate_id uuid,resume_original_name text,created_at timestamp,stage text default 'Review',updated_at timestamp);
    CREATE TABLE application_resumes(application_id uuid,content bytea);
  `);
  await client.query("INSERT INTO jobs VALUES($1,'Python','SQL','','[]','[]')",[id]);
  for (const [i,name] of ["Matching","Other","Blank","Missing"].entries()) {
    const application = randomUUID();
    await client.query("INSERT INTO applications VALUES($1,$2,$3,$4,'sample',now())",[application,id,name,randomUUID()]);
    if (docs[i]) await client.query("INSERT INTO application_resumes VALUES($1,$2)",[application,Buffer.from(docs[i],"base64")]);
  }
  const response = await request("screening/"+id,{});
  assert.equal(response.status,200);
  const {ranked,manual} = (await response.json()).data;
  assert.deepEqual(ranked.map(r=>r.fullName),["Matching","Other"]);
  assert.ok(ranked[0].score > 0.99 && ranked[1].score === 0);
  assert.deepEqual(manual.map(r=>r.fullName).sort(),["Blank","Missing"]);
}
