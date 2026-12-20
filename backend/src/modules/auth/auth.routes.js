const { logger, source } = require("../../middleware/api");
const handler = (_req, res) => res.sendStatus(429);
const router = require("express").Router();
const { rateLimit } = require("express-rate-limit");
const { randomBytes } = require("node:crypto");
const db = require("../../config/db");
const local = require("../../services/local-auth");
const { requestReset } = require("../../services/password-reset");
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
  const { username, password } = req.body || {};
  const email = emailSchema.safeParse(req.body?.email);
  if (!email.success) return res.status(422).json({ reason: "invalid_email" });
  if (typeof username !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9_.@-]{2,79}$/.test(username)
    || !validPassword(password)) return res.status(422).json({ reason: "invalid_registration" });
  const result = await db.query(
    "INSERT INTO tshr_auth.accounts(subject, username, password_hash, recovery_email) VALUES(gen_random_uuid(),$1,$2,$3) ON CONFLICT DO NOTHING",
    [username, await local.hashPassword(password), email.data]);
  res.sendStatus(result.rowCount ? 201 : 409);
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
