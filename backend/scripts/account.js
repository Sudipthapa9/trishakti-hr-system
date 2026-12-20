require("dotenv").config({quiet:true});
const db = require("../src/config/db");
const { randomBytes } = require("node:crypto");
const { digest } = require("../src/services/local-auth");

async function manage() {
  const [action,username,...roles] = process.argv.slice(2);
  if (action === "list") {
    console.table((await db.query("SELECT username,roles,enabled,password_hash IS NOT NULL AS ready FROM tshr_auth.accounts ORDER BY username")).rows);
    return;
  }
  if (username && action === "email" && roles.length === 1) {
    const email = require("zod").z.string().trim().max(254).email().toLowerCase().parse(roles[0]);
    const result = await db.query(
      "UPDATE tshr_auth.accounts SET recovery_email=$1,email_reset_digest=NULL,email_reset_until=NULL,reset_requested_at=NULL WHERE lower(username)=lower($2)",
      [email,username]);
    if (!result.rowCount) throw Error("Unknown account.");
    console.log("Recovery address updated.");
    return;
  }
  if (username && action === "code" && process.stdout.isTTY) {
    const code = randomBytes(24).toString("hex");
    const result = await db.query(
      "UPDATE tshr_auth.accounts SET reset_digest=$1,reset_until=now()+interval '20 minutes' WHERE lower(username)=lower($2) AND enabled",
      [digest(code),username]);
    if (!result.rowCount) throw Error("No active account found.");
    const link = new URL("/reset-password#" + code, process.env.FRONTEND_ORIGIN || "http://localhost:5173");
    console.log("Private password reset link (20 minutes)", link.href);
    return;
  }
  if (username && action === "roles" && roles.length &&
      (roles.join() === "none" || roles.every(r=>["manager","hr","hr-head"].includes(r)))) {
    const result = await db.query("UPDATE tshr_auth.accounts SET roles=$1,approval_status=$3,reviewed_at=now() WHERE lower(username)=lower($2) RETURNING roles",
      [roles[0] === "none" ? [] : roles,username,roles[0] === "none" ? "pending" : "approved"]);
    if (!result.rowCount) throw Error("Unknown account.");
    console.log(result.rows[0]);
    return;
  }
  throw Error("Use list, code USERNAME in a private terminal, or roles USERNAME hr hr-head manager (or none).");
}
manage().catch(e=>{console.error(e.code || e.message);process.exitCode=1;}).finally(()=>db.end());
