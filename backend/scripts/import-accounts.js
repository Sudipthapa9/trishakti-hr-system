// Read only identity metadata from the active local realm. Never import passwords.
require("dotenv").config({quiet:true});
const db = require("../src/config/db");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const sql = `SELECT json_agg(a) FROM (WITH RECURSIVE groups_of_user AS (SELECT user_id,group_id FROM user_group_membership
 UNION SELECT g.user_id,k.parent_group FROM groups_of_user g JOIN keycloak_group k ON g.group_id=k.id WHERE k.parent_group IS NOT NULL), users AS (SELECT u.id,u.username,u.enabled FROM user_entity u JOIN realm r ON r.id=u.realm_id WHERE r.name='trishakti-hr' AND u.service_account_client_link IS NULL), memberships AS (SELECT user_id,role_id FROM user_role_mapping
 UNION SELECT g.user_id,m.role_id FROM groups_of_user g JOIN group_role_mapping m ON m.group_id=g.group_id), effective AS (SELECT * FROM memberships
 UNION SELECT e.user_id,c.child_role FROM effective e JOIN composite_role c ON c.composite=e.role_id) SELECT u.id,u.username,u.enabled,ARRAY(SELECT k.name FROM effective e JOIN keycloak_role k ON k.id=e.role_id WHERE e.user_id=u.id AND k.client_role=false AND k.name IN ('hr','hr-head','manager') ORDER BY 1) roles FROM users u) a;`;
async function migrate() {
  const users = JSON.parse(execFileSync("docker",["exec","-i","trishakti-hr-system-postgres-1","sh","-c",
    'psql -XAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'],{input:sql,encoding:"utf8"}));
  if (!users?.length) throw Error("No users");
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    for (const name of ["012_local_auth","013_password_setup"]) {
      const ddl = fs.readFileSync(__dirname+"/../migrations/"+name+".sql","utf8");
      await client.query(ddl.replace(/^BEGIN;|COMMIT;$/gm,""));
    }
    for (const u of users) {
      await client.query("INSERT INTO tshr_auth.accounts(subject,username,enabled,roles) VALUES($1,$2,$3,$4) ON CONFLICT(subject) DO NOTHING",
        [u.id,u.username,u.enabled,u.roles]);
      const result = await client.query("SELECT subject FROM tshr_auth.accounts WHERE subject=$1 AND username=$2 AND enabled=$3 AND roles @> $4 AND roles <@ $4",
        [u.id,u.username,u.enabled,u.roles]);
      if (!result.rowCount) throw Error("Account mismatch");
    }
    await client.query("COMMIT");
    console.log("Verified account IDs, usernames, status and roles:",users.length);
  } catch(e) {
    await client.query("ROLLBACK");
    throw e;
  } finally { client.release(); }
}
migrate().catch(e=>{console.error(e.code || e.message);process.exitCode=1;}).finally(()=>db.end());
