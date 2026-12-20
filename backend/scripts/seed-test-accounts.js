/** Create two mail-testing staff logins after the explicit test database reset. */
const path = require("node:path");
const { randomBytes, randomUUID } = require("node:crypto");
require("dotenv").config({ path: path.join(__dirname, "../.env"), quiet: true });
const pool = require("../src/config/db");
const { digest } = require("../src/services/local-auth");

const accounts = [
  { email: "birdsflying516@gmail.com", roles: ["hr"] },
  { email: "thapasudip2003@gmail.com", roles: ["hr", "hr-head"] },
];

async function main() {
  if (process.argv[2] !== "--apply")
    throw Error("Use --apply only after the test database reset.");
  const client = await pool.connect();
  const links = [];
  try {
    await client.query("BEGIN");
    const existing = (await client.query("SELECT count(*)::int AS n FROM tshr_auth.accounts")).rows[0].n;
    if (existing !== 0) throw Error("Accounts already exist; no test accounts were added.");
    for (const account of accounts) {
      const code = randomBytes(24).toString("hex");
      await client.query(
        `INSERT INTO tshr_auth.accounts(subject,username,password_hash,roles,enabled,recovery_email,reset_digest,reset_until)
         VALUES($1,$2,NULL,$3,true,$2,$4,now()+interval '20 minutes')`,
        [randomUUID(), account.email, account.roles, digest(code)],
      );
      links.push({ username: account.email, roles: account.roles,
        setupLink: new URL("/reset-password#" + code,
          process.env.FRONTEND_ORIGIN || "http://localhost:5173").href });
    }
    await client.query("COMMIT");
    console.log(JSON.stringify({ accounts: links, expiresInMinutes: 20 }));
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw Error(error.code || error.message);
  } finally {
    client.release();
    await pool.end();
  }
}
main().catch((error) => { console.error("Test account seed failed (" + error.message + ")."); process.exitCode = 1; });
