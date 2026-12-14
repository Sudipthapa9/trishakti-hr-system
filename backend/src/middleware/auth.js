const { authenticate } = require("../services/local-auth");

module.exports = function requireSession(req, res, next) {
  if (req.get("X-TSHR") !== "1") return res.sendStatus(401);
  return authenticate(req, res, next);
};
