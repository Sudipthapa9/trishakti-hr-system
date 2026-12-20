const { logger, source } = require("../../middleware/api");
const handler = (_req, res) => res.sendStatus(429);
const router = require("express").Router();
const { rateLimit } = require("express-rate-limit");
const { randomBytes } = require("node:crypto");
const db = require("../../config/db");
const local = require("../../services/local-auth");
const { requestReset } = require("../../services/password-reset");
const approval = require("../../services/account-approval");
const emailSchema = require("zod").z.string().trim().max(254).email().toLowerCase();

router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (req.get("X-TSHR") !== "1") return res.sendStatus(403);
  next();
});
const limit = rateLimit({ handler, windowMs: 900000, limit: 15, skipSuccessfulRequests: true });
router.get("/session", local.authenticate, (req, res) => {
  res.json({ expiresAt: req.auth.expiresAt, username: req.auth.preferred_username, roles: req.auth.realm_access.roles });
});

function validPassword(value) {
  return typeof value === "string" && value.length >= 8 && value.length <= 256;
}

router.post("/signup", limit, async (req, res) => {
  const { password } = req.body || {};
  const displayName = typeof req.body?.displayName === "string" ? req.body.displayName.trim() : "";
  const email = emailSchema.safeParse(req.body?.email);
  if (!email.success) return res.status(422).json({ reason: "invalid_email" });
  if (displayName.length < 2 || displayName.length > 100 ||
      !/^[\p{L}\p{M}]+(?: [\p{L}\p{M}]+)*$/u.test(displayName))
    return res.status(422).json({ reason: "invalid_name" });
  if (!validPassword(password)) return res.status(422).json({ reason: "invalid_password" });
  const result = await db.query(
    `INSERT INTO tshr_auth.accounts(subject, username, password_hash, recovery_email, display_name)
     VALUES(gen_random_uuid(),$1,$2,$3,$4) ON CONFLICT DO NOTHING
     RETURNING subject,username,recovery_email,display_name`,
    [email.data, await local.hashPassword(password), email.data, displayName]);
  if (result.rowCount) void approval.notifyApprover(result.rows[0]).catch(error => {
    logger.error({ ...res.locals.trace, code: "trishakti.auth.approval_notice_failed", source: source(error) }, "account.approval_notice_failed");
  });
  res.sendStatus(result.rowCount ? 201 : 409);
});

router.get("/account-requests/:id", local.authenticate, async (req, res) => {
  if (!await approval.isApprover(req.auth.sub)) return res.sendStatus(403);
  if (!/^[a-f0-9-]{36}$/i.test(req.params.id)) return res.sendStatus(400);
  const { rows: [account] } = await db.query(
    `SELECT subject,username,recovery_email,display_name,approval_status
       FROM tshr_auth.accounts WHERE subject=$1`, [req.params.id]);
  if (!account) return res.sendStatus(404);
  res.json(account);
});

router.post("/account-requests/:id/decision", local.authenticate, async (req, res) => {
  if (!await approval.isApprover(req.auth.sub)) return res.sendStatus(403);
  if (!/^[a-f0-9-]{36}$/i.test(req.params.id) || !["approved", "rejected"].includes(req.body?.decision))
    return res.sendStatus(400);
  const { rows: [account] } = await db.query(
    `UPDATE tshr_auth.accounts SET approval_status=$1, reviewed_by=$2, reviewed_at=now(),
       roles=CASE WHEN $1='approved' THEN ARRAY['hr']::text[] ELSE '{}'::text[] END,
       enabled=($1='approved')
     WHERE subject=$3 AND approval_status='pending' AND subject<>$2
     RETURNING subject,username,recovery_email,display_name`,
    [req.body.decision, req.auth.sub, req.params.id]);
  if (!account) return res.sendStatus(409);
  void approval.notifyApplicant(account, req.body.decision).catch(error => {
    logger.error({ ...res.locals.trace, code: "trishakti.auth.decision_notice_failed", source: source(error) }, "account.decision_notice_failed");
  });
  res.sendStatus(204);
});

router.post("/forgot", rateLimit({ handler, windowMs: 900000, limit: 5 }), (req, res) => {
  const email = emailSchema.safeParse(req.body?.email);
  if (!email.success) return res.status(422).json({ reason: "invalid_email" });
  res.sendStatus(202);
  // Keep timing and response independent of whether an account exists.
  void requestReset(email.data).catch(error => {
    logger.error({ ...res.locals.trace, code: "trishakti.auth.reset_delivery_failed", source: source(error) }, "reset.failed");
  });
});

router.post("/reset", limit, async (req, res) => {
  const { code, password } = req.body || {};
  if (!validPassword(password)) return res.sendStatus(422);
  if (typeof code !== "string" || !/^[a-f0-9]{48}$/.test(code))
    return res.sendStatus(400);
  const result = await db.query(
    "WITH changed AS (UPDATE tshr_auth.accounts SET password_hash=$1, reset_digest=NULL, reset_until=NULL, " +
    "email_reset_digest=NULL, email_reset_until=NULL WHERE enabled AND " +
    "((reset_digest=$2 AND reset_until>now()) OR (email_reset_digest=$2 AND email_reset_until>now())) RETURNING subject), " +
    "revoked AS (DELETE FROM tshr_auth.sessions WHERE subject IN (SELECT subject FROM changed)) SELECT subject FROM changed",
    [await local.hashPassword(password), local.digest(code)]);
  res.sendStatus(result.rowCount ? 204 : 400);
});

router.post("/login", limit, async (req, res) => {
  const { username, password } = req.body || {};
  if (typeof username !== "string" || username.length > 320 ||
    typeof password !== "string" || password.length > 256) return res.sendStatus(400);
  const { rows: [user] } = await db.query(
    "SELECT subject,password_hash FROM tshr_auth.accounts WHERE lower(username)=lower($1) AND enabled",
    [username.trim()]);
  if (!await local.verify(password, user?.password_hash)) return res.sendStatus(401);
  const token = randomBytes(32).toString("hex");
  await db.query("DELETE FROM tshr_auth.sessions WHERE expires_at<=now() OR digest=$1", [local.sessionId(req)]);
  const created = await db.query("INSERT INTO tshr_auth.sessions(digest,subject) SELECT $1,subject FROM tshr_auth.accounts WHERE subject=$2 AND password_hash=$3 AND enabled",
    [local.digest(token), user.subject, user.password_hash]);
  if (!created.rowCount) return res.sendStatus(401);
  res.cookie(local.cookie, token, { ...local.options, maxAge: 28800000 }).sendStatus(204);
});

router.post("/logout", async (req, res) => {
  await db.query("DELETE FROM tshr_auth.sessions WHERE digest=$1", [local.sessionId(req)]);
  res.clearCookie(local.cookie, local.options).sendStatus(204);
});
module.exports = router;
