const test = require("node:test");
const assert = require("node:assert/strict");
const pool = require("../src/config/db");
const notifications = require("../src/modules/applications/application-notifications");

test("shortlist and reject queue their email before commit and send after commit", async () => {
  const originalConnect = pool.connect;
  const originalQueue = notifications.queueApplicationNotice;
  const originalSend = notifications.sendApplicationNotice;
  const controllerPath = require.resolve("../src/modules/applications/applications.controller");
  const id = "94bc8525-b44f-4678-916f-80977c572057";
  try {
    for (const [stage, kind] of [["Shortlisted", "shortlisted"], ["Rejected", "rejected"]]) {
      const events = [];
      const client = {
        async query(sql) {
          if (sql === "BEGIN" || sql === "COMMIT") {
            events.push(sql);
            return { rows: [] };
          }
          if (sql.includes("UPDATE public.applications")) return { rows: [{ id, stage }] };
          if (sql.includes("FROM public.applications a JOIN public.jobs"))
            return { rows: [{ id, fullName: "Sudip Thapa", email: "sudip@example.com", jobTitle: "Engineer" }] };
          throw new Error("Unexpected query");
        },
        release() { events.push("release"); },
      };
      pool.connect = async () => client;
      notifications.queueApplicationNotice = async (_client, target, type) => {
        assert.equal(target.id, id);
        assert.equal(type, kind);
        events.push("queue");
        return "queued-id";
      };
      notifications.sendApplicationNotice = async (noticeId) => {
        assert.equal(noticeId, "queued-id");
        events.push("send");
        return "Accepted";
      };
      delete require.cache[controllerPath];
      const { updateApplicationStage } = require(controllerPath);
      let body;
      await updateApplicationStage(
        { params: { id }, body: { stage, expectedStage: "Screening" } },
        { json(value) { body = value; } },
        (error) => { throw error; },
      );
      assert.equal(body.notification, "Accepted");
      assert.deepEqual(events, ["BEGIN", "queue", "COMMIT", "send", "release"]);
    }
  } finally {
    pool.connect = originalConnect;
    notifications.queueApplicationNotice = originalQueue;
    notifications.sendApplicationNotice = originalSend;
    delete require.cache[controllerPath];
  }
});
