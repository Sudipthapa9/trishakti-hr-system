const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { api, logger } = require("../src/middleware/api");
const errorHandler = require("../src/middleware/errorHandler");

test("only safe error metadata reaches callers and logs", async t => {
  const events = [];
  for (const level of ["info", "warn", "error"])
    t.mock.method(logger, level, event => events.push(event));
  const secret = "PRIVATE_SENTINEL";
  const app = express();
  app.use(api, express.json({ limit: 64 }));
  app.post("/api/auth/:id", (req, res) => {
    const status = Number(req.params.id);
    if (status === 500) throw new Error(secret);
    if (status === 503) throw Object.assign(new Error(secret), { code: "ECONNREFUSED" });
    if (status < 400) return res.sendStatus(status);
    res.status(status).json({ error: secret, message: secret, candidate: req.body, offer: req.body });
  });
  app.use((_req, res) => res.sendStatus(404));
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await require("node:events").once(server, "listening");
  const ids = new Set();
  for (const status of [201, 202, 204, 400, 401, 403, 404, 409, 413, 415, 422, 429, 500, 502, 503]) {
    const path = status === 404 ? secret : "auth/" + status;
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/" + path + "?token=" + secret, {
      method: "POST", headers: { "Content-Type": "application/json", cookie: secret, authorization: secret, "X-Request-Id": secret },
      body: status === 400 ? "{" + secret : JSON.stringify({ password: secret.repeat(status === 413 ? 6 : 1) }),
    });
    assert.equal(response.status, status);
    const id = response.headers.get("x-request-id");
    assert.match(id, /^srv-[a-f0-9]{32}$/);
    assert(!ids.has(id));
    ids.add(id);
    const event = events.at(-1);
    assert.equal(event.request_id, id);
    assert.equal(event.status, status);
    const text = await response.text();
    assert(!text.includes(secret));
    if (status === 204) { assert.equal(text, ""); continue; }
    const body = JSON.parse(text);
    assert.equal(body.request_id, id);
    if (response.ok) assert.equal(body.success, true);
    else {
      assert.deepEqual(Object.keys(body).sort(), ["code", "error", "message", "request_id"]);
      assert.equal(event.code, body.code);
    }
  }
  assert(!JSON.stringify(events).includes(secret));
});
