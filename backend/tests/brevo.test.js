const { test } = require("node:test");
const assert = require("node:assert/strict");
const { checkBrevoConnection, sendTransactionalEmail, BrevoSendError } = require("../src/services/brevo");

test("Brevo configuration and read-only connection checks", async () => {
  const originalFetch = global.fetch;
  const names = ["BREVO_API_KEY", "BREVO_SENDER_EMAIL", "BREVO_SENDER_NAME"];
  const original = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  try {
    for (const name of names) delete process.env[name];
    global.fetch = () => assert.fail("Missing settings must not make a network request");
    await assert.rejects(checkBrevoConnection, /Set BREVO_API_KEY/);
    Object.assign(process.env, {
      BREVO_API_KEY: "verification-placeholder",
      BREVO_SENDER_EMAIL: "sender@example.invalid",
      BREVO_SENDER_NAME: "Verification",
    });
    global.fetch = async (url, options) => {
      assert.equal(options.headers["api-key"], "verification-placeholder");
      assert.equal(options.method, undefined);
      assert.equal(options.redirect, "error");
      assert(options.signal instanceof AbortSignal);
      return {
        ok: true, status: 200,
        json: async () => url.endsWith("/account")
          ? { relay: { enabled: true } }
          : { senders: [{ email: "Sender@example.invalid", active: true }] },
      };
    };
    assert.deepEqual(await checkBrevoConnection(), { connected: true, senderVerified: true });
    for (const status of [401, 403, 429, 500]) {
      global.fetch = async () => ({ ok: false, status });
      await assert.rejects(checkBrevoConnection);
    }
    global.fetch = async () => { throw new Error("Network failure"); };
    await assert.rejects(checkBrevoConnection, /Could not reach/);
    global.fetch = async (url) => ({
      ok: true, status: 200,
      json: async () => url.endsWith("/account")
        ? { relay: { enabled: true } }
        : { senders: [{ email: "sender@example.invalid", active: false }] },
    });
    await assert.rejects(checkBrevoConnection, /verify/);
    global.fetch = async () => ({ ok: true, status: 200, json: async () => ({ relay: { enabled: false } }) });
    await assert.rejects(checkBrevoConnection, /Enable transactional/);
    global.fetch = async (url, options) => {
      assert.equal(url, "https://api.brevo.com/v3/smtp/email");
      assert.equal(options.method, "POST");
      const payload = JSON.parse(options.body);
      assert.equal(payload.to[0].email, "recipient@example.invalid");
      assert(payload.htmlContent.includes("&lt;script&gt;"));
      assert(!payload.htmlContent.includes("<script>"));
      if (payload.subject === "Reset") {
        assert.ok(payload.htmlContent.includes('href="https://hr.example.org/reset-password#abc"'));
        assert.ok(payload.textContent.includes("https://hr.example.org/reset-password#abc"));
      }
      if (payload.subject === "Offer") {
        assert.equal(payload.attachment[0].name, "offer.pdf");
        assert.equal(Buffer.from(payload.attachment[0].content, "base64").toString(), "%PDF-test");
      }
      return { ok: true, status: 201, json: async () => ({ messageId: "verification-id" }) };
    };
    const message = { email: "recipient@example.invalid", name: "Verification", subject: "Test", body: "<script>\nTest" };
    assert.equal(await sendTransactionalEmail(message), "verification-id");
    await sendTransactionalEmail({...message, subject:"Reset", resetLink:"https://hr.example.org/reset-password#abc"});
    await sendTransactionalEmail({...message, subject:"Offer", attachment: { name: "offer.pdf", content: Buffer.from("%PDF-test") }});
    for (const status of [400, 401, 429, 500, 408]) {
      global.fetch = async () => ({ ok: false, status });
      await assert.rejects(() => sendTransactionalEmail(message), (error) =>
        error instanceof BrevoSendError && error.deliveryStatus === (status >= 500 || status === 408 ? "Unknown" : "Failed"));
    }
    global.fetch = async () => ({
      ok: false, status: 401,
      json: async () => ({ message: "We have detected you are using an unrecognised IP address 203.0.113.1" }),
    });
    await assert.rejects(() => sendTransactionalEmail(message), (error) =>
      error instanceof BrevoSendError && error.deliveryStatus === "Failed" &&
      /blocked this server IP/.test(error.message) && !error.message.includes("203.0.113.1"));
    await assert.rejects(checkBrevoConnection, /blocked this server IP/);
    global.fetch = async () => { throw new Error("Network failure"); };
    await assert.rejects(() => sendTransactionalEmail(message), (error) => error.deliveryStatus === "Unknown");
  } finally {
    global.fetch = originalFetch;
    for (const name of names) {
      if (original[name] === undefined) delete process.env[name];
      else process.env[name] = original[name];
    }
  }
});
