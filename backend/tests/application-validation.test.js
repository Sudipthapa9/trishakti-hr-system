const test = require("node:test");
const assert = require("node:assert/strict");
const { applicationSchema } = require("../src/modules/applications/applications.schema");

const application = {
  requestId: "31194282-3cf9-41bb-b416-c63cd80c10d9",
  jobId: "9fc00f8b-7b53-4c07-8f73-fc7572e0ef5f",
  fullName: "Sudip Thapa",
  email: "sudip@example.com",
  phone: "9812345678",
};

test("applications require a name, valid email and exactly ten phone digits", () => {
  assert.equal(applicationSchema.safeParse(application).success, true);
  assert.equal(applicationSchema.safeParse({ ...application, fullName: "Sita Karki-Śrestha" }).success, true);
  for (const fullName of ["A", "12345", "Sudip123", "  "]) {
    assert.equal(applicationSchema.safeParse({ ...application, fullName }).success, false);
  }
  for (const email of ["invalid", "a@", "@example.com"]) {
    assert.equal(applicationSchema.safeParse({ ...application, email }).success, false);
  }
  for (const phone of ["7777", "123456789", "12345678901", "+9779812345678", "98123 45678", "abcdefghij"]) {
    assert.equal(applicationSchema.safeParse({ ...application, phone }).success, false);
  }
});
