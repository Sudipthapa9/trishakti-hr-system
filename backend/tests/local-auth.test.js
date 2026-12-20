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
  pool.connect = async () => ({ query: pool.query, release() {} });
  for (const file of ["012_local_auth", "013_password_setup", "014_recovery_email", "016_account_approval"]) {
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
  const boundaryEmail = randomUUID() + "@example.org";
  assert.equal((await request("auth/signup", {displayName:"Test Staff",email:boundaryEmail,password:"1234567"})).status,422);
  assert.equal((await request("auth/signup", {displayName:"Test 123",email:boundaryEmail,password:"12345678"})).status,422);
  assert.equal((await request("auth/signup", {displayName:"सुदीप थापा",email:boundaryEmail,password:"12345678"})).status,201);
  assert.equal((await pool.query("SELECT username,display_name FROM tshr_auth.accounts WHERE recovery_email=$1",[boundaryEmail])).rows[0].username,boundaryEmail);
  assert.equal((await request("auth/login",{}, {Origin:"https://invalid.example"})).status,403);
  for (const roles of [[],["hr"],["manager"],["hr-head"],["hr","hr-head"],["manager","hr"]]) {
    const sub = randomUUID();
    const username = sub+"@example.org";
    const password = randomUUID();
    const email = username;
    const signup = () => request("auth/signup",{displayName:"Test Staff",email,password,roles:["hr-head"]});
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
    await pool.query("UPDATE tshr_auth.accounts SET roles=$1,approval_status='approved' WHERE subject=$2",[roles,account.subject]);
    assert.equal((await request("auth/login",{username,password:"invalid"})).status,401);
    const login = await request("auth/login",{username,password});
    assert.equal(login.status,204);
    assert.match(login.headers.get("set-cookie"),/Path=\/api;.*HttpOnly.*SameSite=Strict/);
    cookie = login.headers.get("set-cookie").split(";")[0];
    if (!roles.length) {
      assert.equal((await request("auth/forgot",{email:"unknown@example.org"})).status,202);
      assert.equal((await request("auth/forgot",{email})).status,202);
      await pool.query("SELECT 1");
      const resetMail = sent.filter(mail => mail.resetLink);
      assert.equal(resetMail.length,1);
      assert.equal(resetMail[0].email,email);
      const url = new URL(resetMail[0].resetLink);
      assert.equal(url.pathname,"/reset-password");
      const code = url.hash.slice(1);
      assert.match(code,/^[a-f0-9]{48}$/);
      assert.equal((await request("auth/forgot",{email})).status,202);
      await pool.query("SELECT 1");
      assert.equal(sent.filter(mail => mail.resetLink).length,1);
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

  const approverPassword = randomUUID();
  await pool.query(
    `INSERT INTO tshr_auth.accounts(subject,username,password_hash,recovery_email,display_name,roles,approval_status)
     VALUES($1,$2,$3,$4,$5,$6,$7)`, [randomUUID(), "reviewer", await require("../src/services/local-auth").hashPassword(approverPassword),
      "kazit8119@gmail.com", "Reviewer", ["hr-head"], "approved"]);
  const applicantId = randomUUID();
  const applicantEmail = applicantId + "@example.org";
  assert.equal((await request("auth/signup", {
    displayName: "New HR Staff", email: applicantEmail, password: "12345678"
  })).status, 201);
  const reviewMail = sent.findLast(mail => mail.actionLink);
  assert.equal(reviewMail.email, "kazit8119@gmail.com");
  const reviewId = new URL(reviewMail.actionLink).pathname.split("/").pop();
  assert.equal((await request("auth/account-requests/" + reviewId)).status, 401);
  const applicantLogin = await request("auth/login", { username: applicantEmail, password: "12345678" });
  assert.equal(applicantLogin.status, 204);
  cookie = applicantLogin.headers.get("set-cookie").split(";")[0];
  assert.equal((await request("auth/account-requests/" + reviewId)).status, 403);
  const reviewerLogin = await request("auth/login", { username: "reviewer", password: approverPassword });
  assert.equal(reviewerLogin.status, 204);
  cookie = reviewerLogin.headers.get("set-cookie").split(";")[0];
  const review = (await (await request("auth/account-requests/" + reviewId)).json()).data;
  assert.equal(review.display_name, "New HR Staff");
  assert.equal(review.approval_status, "pending");
  assert.equal((await request("auth/account-requests/" + reviewId + "/decision", { decision: "approved" })).status, 204);
  assert.equal((await request("auth/account-requests/" + reviewId + "/decision", { decision: "rejected" })).status, 409);
  const approved = (await pool.query("SELECT roles,approval_status FROM tshr_auth.accounts WHERE subject=$1", [reviewId])).rows[0];
  assert.deepEqual(approved.roles, ["hr"]);
  assert.equal(approved.approval_status, "approved");
  assert.equal(sent.findLast(mail => mail.email === applicantEmail)?.subject, "Trishakti HR account approved");
  const rejectedEmail = randomUUID() + "@example.org";
  assert.equal((await request("auth/signup", {
    displayName: "Declined Staff", email: rejectedEmail, password: "12345678"
  })).status, 201);
  const rejectId = new URL(sent.findLast(mail => mail.actionLink).actionLink).pathname.split("/").pop();
  assert.equal((await request("auth/account-requests/" + rejectId + "/decision", { decision: "rejected" })).status, 204);
  const rejected = (await pool.query("SELECT enabled,roles,approval_status FROM tshr_auth.accounts WHERE subject=$1", [rejectId])).rows[0];
  assert.equal(rejected.enabled, false);
  assert.deepEqual(rejected.roles, []);
  assert.equal(rejected.approval_status, "rejected");
  assert.equal(sent.findLast(mail => mail.email === rejectedEmail)?.subject, "Trishakti HR account rejected");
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
    CREATE TABLE jobs(id uuid,title text,description text,responsibilities text,required_skills jsonb,preferred_skills jsonb,updated_at timestamptz default now());
    CREATE TABLE applications(id uuid,job_id uuid,full_name text,candidate_id uuid,resume_original_name text,created_at timestamp,stage text default 'Review',updated_at timestamp,screening_score double precision,screened_at timestamptz,screening_job_updated_at timestamptz);
    CREATE TABLE application_resumes(application_id uuid,content bytea);
  `);
  await client.query("INSERT INTO jobs VALUES($1,'Python','SQL','','[]','[]',now())",[id]);
  const applicationIds = [];
  for (const [i,name] of ["Matching","Other","Blank","Missing","Already Offered"].entries()) {
    const application = randomUUID();
    applicationIds.push(application);
    await client.query("INSERT INTO applications(id,job_id,full_name,candidate_id,resume_original_name,created_at) VALUES($1,$2,$3,$4,'sample',now())",[application,id,name,randomUUID()]);
    if (i === 4) await client.query("UPDATE applications SET stage='Offer' WHERE id=$1",[application]);
    if (docs[i] || i === 4) await client.query("INSERT INTO application_resumes VALUES($1,$2)",[application,Buffer.from(docs[i] || docs[0],"base64")]);
  }
  const response = await request("screening/"+id,{});
  assert.equal(response.status,200);
  const {ranked,manual} = (await response.json()).data;
  assert.equal(ranked.length,3);
  assert.equal(ranked[0].fullName,"Matching");
  assert.ok(ranked[0].score > 0.99);
  assert.ok(ranked.some(r=>r.fullName === "Other" && r.score === 0));
  assert.deepEqual(manual.map(r=>r.fullName).sort(),["Blank","Missing"]);
  const stored = (await client.query("SELECT stage,screening_score,screened_at FROM applications WHERE id=$1",[applicationIds[4]])).rows[0];
  assert.equal(stored.stage,"Offer");
  assert.ok(stored.screening_score > 0);
  assert.ok(stored.screened_at);
  const manualStored = (await client.query("SELECT screening_score,screened_at FROM applications WHERE id=$1",[applicationIds[3]])).rows[0];
  assert.equal(manualStored.screening_score,null);
  assert.ok(manualStored.screened_at);
  const saved = await request("screening/"+id);
  assert.equal(saved.status,200);
  const savedResults = (await saved.json()).data;
  assert.equal(savedResults.ranked.length,3);
  assert.equal(savedResults.manual.length,2);
  assert.equal(savedResults.notScored.length,0);
  assert.equal(savedResults.totalApplications,5);
  await client.query("UPDATE jobs SET updated_at=updated_at+interval '1 minute' WHERE id=$1",[id]);
  const afterEdit = (await (await request("screening/"+id)).json()).data;
  assert.equal(afterEdit.ranked.every(row => row.screeningStale),true);
}
