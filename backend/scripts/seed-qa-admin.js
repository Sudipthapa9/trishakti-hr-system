/** Create one approved QA login after a complete test database reset. */
const path = require("node:path");
const { randomUUID } = require("node:crypto");
require("dotenv").config({ path: path.join(__dirname, "../.env"), quiet: true });
const pool = require("../src/config/db");

async function main() {
  if (process.argv[2] !== "--apply") throw Error("Use --apply after resetting the test database.");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: [state] } = await client.query(`SELECT
      (SELECT count(*)::int FROM tshr_auth.accounts) AS accounts,
      (SELECT count(*)::int FROM public.applications) AS applications`);
    if (state.accounts || state.applications) throw Error("Database is not reset; QA login was not created.");
    await client.query(`INSERT INTO tshr_auth.accounts
      (subject, username, display_name, password_hash, roles, enabled, recovery_email,
       approval_status, reviewed_at)
      VALUES ($1, $2, $3, NULL, ARRAY['hr','hr-head']::text[], true, $2,
              'approved', now())`,
      [randomUUID(), "kazit8119@gmail.com", "QA Admin"]);
    await client.query("COMMIT");
    await require("../src/services/password-reset").requestReset("kazit8119@gmail.com");
    console.log(JSON.stringify({ username: "kazit8119@gmail.com", passwordSetup: "email submitted through Brevo" }));
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw Error(error.code || error.message);
  } finally {
    client.release();
    await pool.end();
  }
}
main().catch((error) => { console.error("QA login seed failed (" + error.message + ")."); process.exitCode = 1; });
