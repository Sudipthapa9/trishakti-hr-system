const test = require("node:test");
const assert = require("node:assert/strict");
const pool = require("../src/config/db");
const notifications = require("../src/modules/applications/application-notifications");

test("interview decisions queue the right result email before commit and send it afterward", async () => {
  const originalConnect = pool.connect;
  const originalQuery = pool.query;
  const originalQueue = notifications.queueApplicationNotice;
  const originalSend = notifications.sendApplicationNotice;
  const controllerPath = require.resolve("../src/modules/interviews/interviews.controller");
  try {
    for (const [decision, kind] of [
      ["Passed", "interview_passed"],
      ["Rejected", "interview_rejected"],
      ["Another interview", null],
    ]) {
      const events = [];
      const client = {
        async query(sql) {
          if (sql === "BEGIN" || sql === "COMMIT") {
            events.push(sql);
            return { rows: [] };
          }
          if (sql.includes("FROM public.interviews i JOIN public.applications a")) {
            return { rows: [{
              application_id: "application-id", status: "Completed", decision: null,
              version: 2, stage: "Interview", fullName: "Test Applicant",
              email: "candidate@example.com", jobTitle: "Engineer",
            }] };
          }
          if (sql.includes("UPDATE public.interviews")) {
            events.push("decision");
            return { rows: [] };
          }
          if (sql.includes("UPDATE public.applications")) {
            events.push("stage");
            return { rows: [] };
          }
          throw new Error(`Unexpected query: ${sql}`);
        },
        release() { events.push("release"); },
      };
      pool.connect = async () => client;
      pool.query = async () => ({ rows: [{ id: "interview-id", decision }] });
      notifications.queueApplicationNotice = async (_client, application, noticeKind) => {
        assert.equal(application.email, "candidate@example.com");
        assert.equal(noticeKind, kind);
        events.push("queue");
        return "notice-id";
      };
      notifications.sendApplicationNotice = async (id) => {
        assert.equal(id, kind ? "notice-id" : null);
        events.push("send");
        return kind ? "Accepted" : "Skipped";
      };
      delete require.cache[controllerPath];
      const { decision: saveDecision } = require(controllerPath);
      const response = {
        locals: {},
        json(value) { this.body = value; return this; },
      };
      await saveDecision({ params: { id: "interview-id" }, body: { expectedVersion: 2, decision }, auth: { sub: "hr-id" } }, response, (error) => { throw error; });
      assert.equal(response.body.notification, kind ? "Accepted" : "Skipped");
      assert.deepEqual(events, kind
        ? ["BEGIN", "decision", ...(decision === "Rejected" ? ["stage"] : []), "queue", "COMMIT", "send", "release"]
        : ["BEGIN", "decision", "stage", "COMMIT", "send", "release"]);
    }
  } finally {
    pool.connect = originalConnect;
    pool.query = originalQuery;
    notifications.queueApplicationNotice = originalQueue;
    notifications.sendApplicationNotice = originalSend;
    delete require.cache[controllerPath];
  }
});
