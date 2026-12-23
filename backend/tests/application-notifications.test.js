const test = require("node:test");
const assert = require("node:assert/strict");
const { queueApplicationNotice, noticeId } = require("../src/modules/applications/application-notifications");

const application = {
  id: "94bc8525-b44f-4678-916f-80977c572057",
  fullName: "Sudip Thapa",
  email: "sudip@example.com",
  jobTitle: "Frontend Engineer",
};

test("automatic application notices are unique, linked and ready for history", async () => {
  const calls = [];
  const client = { query: async (sql, values) => calls.push({ sql, values }) };
  for (const kind of ["acknowledgement", "shortlisted", "rejected"]) {
    const id = await queueApplicationNotice(client, application, kind);
    assert.equal(id, noticeId(application.id, kind));
    assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  }
  assert.equal(new Set(calls.map(({ values }) => values[0])).size, 3);
  for (const { sql, values } of calls) {
    assert.match(sql, /ON CONFLICT \(id\) DO NOTHING/);
    assert.equal(values[1], application.id);
    assert.equal(values[2], application.email);
    assert.ok(values[4].length <= 200);
    assert.ok(values[5].includes(application.jobTitle));
  }
  assert.equal(await queueApplicationNotice(client, { ...application, email: "demo.invalid" }, "acknowledgement"), null);
  assert.equal(calls.length, 3);
});
