const db = require("../config/db");
const brevo = require("./brevo");

const approverEmail = "kazit8119@gmail.com";

function frontendOrigin() {
  const origin = new URL(process.env.FRONTEND_ORIGIN || "http://localhost:5173");
  if (origin.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(origin.hostname))
    throw new Error("Account review links require HTTPS.");
  return origin;
}

async function isApprover(subject) {
  const { rowCount } = await db.query(
    `SELECT 1 FROM tshr_auth.accounts WHERE subject=$1 AND enabled
       AND approval_status='approved' AND lower(recovery_email)=$2`,
    [subject, approverEmail]);
  return rowCount > 0;
}

async function notifyApprover(account) {
  const link = new URL(`/account-requests/${account.subject}`, frontendOrigin()).href;
  return brevo.sendTransactionalEmail({
    email: approverEmail,
    subject: "Review a Trishakti HR account request",
    body: `A new HR account needs your review.\n\nName: ${account.display_name}\nUsername: ${account.username}\nEmail: ${account.recovery_email}\nAccount ID: ${account.subject}\n\nSign in to review the request.`,
    actionLink: link,
    actionLabel: "Review request",
  });
}

async function notifyApplicant(account, decision) {
  return brevo.sendTransactionalEmail({
    email: account.recovery_email,
    name: account.display_name,
    subject: `Trishakti HR account ${decision}`,
    body: decision === "approved"
      ? `Hello ${account.display_name},\n\nYour HR account was approved. You can now sign in.`
      : `Hello ${account.display_name},\n\nYour HR account request was declined. Contact your administrator if you have questions.`,
  });
}

module.exports = { isApprover, notifyApprover, notifyApplicant };
