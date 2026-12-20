const crypto = require("node:crypto");
const scrypt = require("node:util").promisify(crypto.scrypt);
const db = require("../config/db");

const cookie = "tshr_session";
const options = { httpOnly: true, sameSite: "strict", path: "/api",
  secure: process.env.NODE_ENV === "production" };
const digest = value => crypto.createHash("sha256").update(value).digest("hex");
function sessionId(req) {
  const token = req.headers.cookie?.match(/(?:^|; *)tshr_session=([a-f0-9]{64})(?:;|$)/);
  return token && digest(token[1]);
}

async function derive(password, salt) {
  return scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 });
}
async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = await derive(password, salt);
  return salt + ":" + hash.toString("hex");
}
async function verify(password, stored) {
  const [salt, hash] = stored?.split(":") || ["0".repeat(32), "0".repeat(128)];
  return crypto.timingSafeEqual(await derive(password, salt), Buffer.from(hash, "hex")) && !!stored;
}

async function authenticate(req, res, next) {
  const id = sessionId(req);
  if (id) {
    const { rows: [user] } = await db.query(
      `SELECT subject,username,roles,approval_status,expires_at FROM tshr_auth.sessions JOIN tshr_auth.accounts USING(subject)
       WHERE digest=$1 AND expires_at>now() AND enabled`, [id]);
    if (user) {
      req.auth = { expiresAt: user.expires_at, sub: user.subject, preferred_username: user.username,
        realm_access: { roles: user.approval_status === "approved" ? user.roles : [] } };
      res.set("Cache-Control", "no-store");
      return next();
    }
  }
  res.status(401).json({error:"Sign in again."});
}
module.exports = { cookie, options, digest, sessionId, hashPassword, verify, authenticate };
