const { source } = require("./api");

module.exports = function errorHandler(err, req, res, next) {
  if (res.headersSent) return res.destroy();
  const trace = res.locals.trace;
  trace.source = source(err);
  if (err.type === "entity.parse.failed" || err.type === "request.size.invalid" || (err instanceof URIError && err.status === 400)) {
    trace.parseFailure = true;
    return res.sendStatus(400);
  }
  if (err.type === "entity.too.large") return res.sendStatus(413);
  if (["encoding.unsupported", "charset.unsupported"].includes(err.type)) return res.sendStatus(415);
  if (err.code === "23505") return res.sendStatus(409);
  if (["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "ETIMEDOUT", "ECONNRESET", "57P01", "53300"].includes(err.code)) {
    trace.cause = err.code;
    return res.sendStatus(503);
  }
  return res.sendStatus(500);
};
