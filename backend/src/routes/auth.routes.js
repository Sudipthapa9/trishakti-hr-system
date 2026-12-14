const router = require("express").Router();
const { rateLimit } = require("express-rate-limit");
const { randomBytes } = require("node:crypto");
const db = require("../config/db");
const local = require("../services/local-auth");
const { checkJwt } = require("../middleware/auth");

router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (req.get("X-TSHR") !== "1") return res.sendStatus(403);
  next();
});
const limit = rateLimit({ windowMs: 900000, limit: 15, skipSuccessfulRequests: true });
router.get("/session", local.authenticate, (req, res) => {
  res.json({username:req.auth.preferred_username, roles:req.auth.realm_access.roles});
});

router.post("/activate", limit, checkJwt, async (req, res) => {
  const { sub, preferred_username: username, realm_access, azp, auth_time } = req.auth;
  if (process.env.ALLOW_KEYCLOAK === "false" || !username || !sub ||
      azp !== (process.env.KEYCLOAK_CLIENT_ID || "trishakti-hr-web") ||
      !Number.isFinite(auth_time) || Date.now()/1000 - auth_time > 300) return res.sendStatus(403);
  const password = req.body?.password;
  if (typeof password !== "string" || password.length < 12 || password.length > 256)
    return res.sendStatus(400);
  const roles = ["hr","hr-head","manager"].filter(role =>
    Array.isArray(realm_access?.roles) && realm_access.roles.includes(role));
  const result = await db.query(
    `INSERT INTO tshr_auth.accounts(subject,username,password_hash,roles)
     VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
    [sub, username, await local.hashPassword(password), roles]);
  res.sendStatus(result.rowCount ? 201 : 409);
});

router.post("/login", limit, async (req, res) => {
  const {username,password} = req.body || {};
  if (typeof username !== "string" || username.length > 320 ||
      typeof password !== "string" || password.length > 256) return res.sendStatus(400);
  const {rows:[user]} = await db.query(
    "SELECT subject,password_hash FROM tshr_auth.accounts WHERE lower(username)=lower($1) AND enabled",
    [username.trim()]);
  if (!await local.verify(password,user?.password_hash)) return res.sendStatus(401);
  const token = randomBytes(32).toString("hex");
  await db.query("DELETE FROM tshr_auth.sessions WHERE expires_at<=now() OR digest=$1", [local.sessionId(req)]);
  await db.query("INSERT INTO tshr_auth.sessions(digest,subject) VALUES($1,$2)",
    [local.digest(token),user.subject]);
  res.cookie(local.cookie,token,{...local.options,maxAge:28800000}).sendStatus(204);
});

router.post("/logout", async (req,res) => {
  await db.query("DELETE FROM tshr_auth.sessions WHERE digest=$1",[local.sessionId(req)]);
  res.clearCookie(local.cookie,local.options).sendStatus(204);
});
module.exports = router;
