const { randomBytes } = require("node:crypto");
const db = require("../config/db");
const { digest } = require("./local-auth");
const brevo = require("./brevo");

async function requestReset(email) {
  const origin = new URL(process.env.FRONTEND_ORIGIN || "http://localhost:5173");
  if (origin.protocol !== "https:" && !["localhost","127.0.0.1"].includes(origin.hostname))
    throw new Error("Password recovery requires HTTPS.");
  const code = randomBytes(24).toString("hex");
  const hash = digest(code);
  const { rows: [user] } = await db.query(
    `UPDATE tshr_auth.accounts
       SET email_reset_digest=$1, email_reset_until=now()+interval '20 minutes', reset_requested_at=now()
     WHERE enabled AND lower(recovery_email)=lower($2)
       AND (reset_requested_at IS NULL OR reset_requested_at < now()-interval '2 minutes')
     RETURNING recovery_email`, [hash,email]);
  if (!user) return;
  try {
    await brevo.sendTransactionalEmail({
      email: user.recovery_email,
      subject: "Reset your Trishakti HR password",
      body: "Use the link below to choose a new Trishakti HR password. It expires in 20 minutes and works once.\n\nIf you did not request this, you can ignore this email.",
      resetLink: new URL("/reset-password#"+code,origin).href,
    });
  } catch (error) {
    if (error.deliveryStatus === "Failed") {
      await db.query("UPDATE tshr_auth.accounts SET email_reset_digest=NULL, email_reset_until=NULL WHERE email_reset_digest=$1",[hash]);
    }
    throw error;
  }
}
module.exports = { requestReset };
