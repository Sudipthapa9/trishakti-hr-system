const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { randomUUID, generateKeyPairSync } = require("node:crypto");
const { createServer } = require("node:http");
const { once } = require("node:events");
const jwt = require("jsonwebtoken");
const { Client } = require("pg");

test("migrate signed roles and enforce them with local sessions", {
  skip: process.env.TEST_LOCAL_AUTH !== "1"
}, async t => {
  const env = process.env;
  const client = new Client({ host:"127.0.0.1", port:5433, user:env.APP_POSTGRES_USER,
    password:env.APP_POSTGRES_PASSWORD, database:env.APP_POSTGRES_DB });
  await client.connect();
  t.after(async () => { await client.query("ROLLBACK"); await client.end(); });
  await client.query("BEGIN");
  const schema = "test_" + randomUUID().replaceAll("-","");
  const pool = require("../src/config/db");
  pool.query = (sql,args) => client.query(sql.replaceAll("tshr_auth",schema),args);
  await pool.query(readFileSync(require.resolve("../migrations/012_local_auth.sql"),"utf8")
    .replace("BEGIN;","").replace("COMMIT;",""));

  const {privateKey,publicKey} = generateKeyPairSync("rsa",{modulusLength:2048});
  const keys = createServer((req,res) => {
    res.setHeader("Content-Type","application/json");
    res.end(JSON.stringify({keys:[{...publicKey.export({format:"jwk"}),kid:"test",use:"sig"}]}));
  }).listen(0,"127.0.0.1");
  await once(keys,"listening");
  t.after(()=>keys.close());
  env.KEYCLOAK_URL = "http://127.0.0.1:" + keys.address().port;
  env.KEYCLOAK_REALM = "test";
  env.ALLOW_KEYCLOAK = "true";
  env.LOCAL_AUTH_ENABLED = "true";
  const app = require("../src/app");
  const server = app.listen(0,"127.0.0.1");
  await once(server,"listening");
  t.after(()=>server.close());
  const base = "http://127.0.0.1:" + server.address().port + "/api/";
  let cookie = "";
  const request = (path, data, headers={}) => fetch(base+path,{
    method:data?"POST":"GET", headers:{"X-TSHR":"1","Content-Type":"application/json",cookie,...headers},
    body: data ? JSON.stringify(data) : undefined
  });
  assert.equal((await request("auth/session")).status,401);
  assert.equal((await request("auth/login",{}, {Origin:"https://invalid.example"})).status,403);
  assert.equal((await request("auth/activate",{})).status,401);
  for (const roles of [[],["hr"],["manager"],["hr-head"],["hr","hr-head"],["manager","hr"]]) {
    const sub = randomUUID();
    const username = "staff-" + sub;
    const password = randomUUID();
    const authorization = "Bearer " + jwt.sign({
      sub, preferred_username:username, realm_access:{roles:[...roles,"other"]},
      azp:"trishakti-hr-web",auth_time:Math.floor(Date.now()/1000)
    },privateKey,{algorithm:"RS256",keyid:"test",expiresIn:300,issuer:env.KEYCLOAK_URL+"/realms/test"});
    const activate = () => request("auth/activate",{password,roles:["hr-head"]},{authorization});
    assert.equal((await activate()).status,201);
    assert.equal((await activate()).status,409);
    assert.equal((await request("auth/login",{username,password:"invalid"})).status,401);
    const login = await request("auth/login",{username,password});
    assert.equal(login.status,204);
    assert.match(login.headers.get("set-cookie"),/HttpOnly.*SameSite=Strict/);
    cookie = login.headers.get("set-cookie").split(";")[0];
    const profile = await (await request("auth/session")).json();
    assert.equal(profile.username,username);
    assert.deepEqual(profile.roles.sort(),roles.sort());
    const hr = roles.includes("hr") || roles.includes("hr-head");
    for (const [path,body,expected] of [
      ["test/hr-only",null,roles.includes("hr")?200:403],
      ["test/manager-only",null,roles.includes("manager")?200:403],
      ["jobs",{},hr?400:403]
    ]) {
      assert.equal((await request(path,body)).status,expected,path);
      assert.equal((await request(path,body,{"X-TSHR":"0",authorization})).status,expected,path);
    }
    if (!hr) for (const path of ["jobs","applications","candidates","communications","offers",
      "onboarding","employees","interviews","dashboard","onboarding/"+sub+"/documents"])
      assert.equal((await request(path)).status,403,path);
    await pool.query("UPDATE tshr_auth.accounts SET roles='{}' WHERE subject=$1",[sub]);
    assert.equal((await request("jobs",{})).status,403);
    await pool.query("UPDATE tshr_auth.accounts SET enabled=false WHERE subject=$1",[sub]);
    assert.equal((await request("auth/session")).status,401);
    await pool.query("UPDATE tshr_auth.accounts SET enabled=true WHERE subject=$1",[sub]);
    assert.equal((await request("auth/logout",{})).status,204);
    assert.equal((await request("auth/session")).status,401);
  }
});
