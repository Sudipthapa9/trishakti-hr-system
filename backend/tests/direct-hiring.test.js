const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs");
const { PGlite } = require("@electric-sql/pglite");
const pool = require("../src/config/db");
const offers = require("../src/modules/offers/offers.controller");
const hire = require("../src/modules/offers/confirm-hire");
const interviews = require("../src/modules/interviews/interviews.controller");
const applications = require("../src/modules/applications/applications.controller");
const employees = require("../src/modules/employees/employees.controller");
const documents = require("../src/modules/documents/documents.controller");

test("direct hire requires a completed interview, delivery and acceptance, and is retry-safe", async (t) => {
  const pg = new PGlite();
  t.after(() => pg.close());
  const query = async (sql, args) => {
    const result = await pg.query(sql, args);
    return { ...result, rowCount: result.rows.length || result.affectedRows };
  };
  t.mock.method(pool, "query", query);
  t.mock.method(pool, "connect", async () => ({ query, release() {} }));
  const sentEmails = [];
  t.mock.method(
    require("../src/services/brevo"),
    "sendTransactionalEmail",
    async (message) => { sentEmails.push(message); return "test-message"; },
  );
  const dir = require("node:path").join(__dirname, "../migrations");
  for (const file of fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await pg.exec(fs.readFileSync(dir + "/" + file, "utf8"));
  async function call(handler, id, body = {}, params = {}) {
    let status = 200,
      data;
    const res = {
      status(n) {
        status = n;
        return this;
      },
      json(v) {
        data = v;
      },
      sendStatus(n) {
        status = n;
      },
    };
    await handler(
      { params: { id }, auth: { sub: "test-hr" }, query: params, body },
      res,
      (e) => {
        throw e;
      },
    );
    return { status, data };
  }
  const job = randomUUID(),
    candidate = randomUUID(),
    id = randomUUID(),
    offer = randomUUID(),
    meeting = randomUUID();
  await query(
    "INSERT INTO jobs(id,title,location,department,employment_type) VALUES($1,'Test','Office','HR','Full-time')",
    [job],
  );
  await query(
    "INSERT INTO candidates(id,full_name,email,phone) VALUES($1,'Test','demo@example.com','123456')",
    [candidate],
  );
  await query(
    "INSERT INTO applications(id,candidate_id,job_id,full_name,email,phone) VALUES($1,$2,$3,'Test','demo@example.com','123456')",
    [id, candidate, job],
  );
  const stage = async () =>
    (await query("SELECT stage FROM applications WHERE id=$1", [id])).rows[0]
      .stage;
  const fields = {
    id: offer,
    applicationId: id,
    position: "Analyst",
    currency: "NPR",
    annualSalary: "8000",
    signOnBonus: "0",
    joiningDate: "2099-12-01",
    expiryDate: "2099-11-01",
    benefits: "",
  };
  assert.equal((await call(offers.createOffer, offer, fields)).status, 409);
  assert.equal(
    (
      await call(applications.updateApplicationStage, id, {
        expectedStage: "Review",
        stage: "Hired",
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await call(applications.updateApplicationStage, id, {
        expectedStage: "Review",
        stage: "Shortlisted",
      })
    ).status,
    200,
  );
  const schedule = {
    id: meeting,
    applicationId: id,
    startsAt: "2098-11-01T08:00Z",
    endsAt: "2098-11-01T09:00Z",
    interviewer: "HR",
    meetingUrl: "",
    location: "Office",
    notes: "",
  };
  assert.equal((await call(interviews.create, meeting, schedule)).status, 201);
  assert.equal(await stage(), "Interview");
  assert.equal((await call(offers.createOffer, offer, fields)).status, 409);
  await query(
    "UPDATE interviews SET starts_at=now()-interval '2 hours',ends_at=now()-interval '1 hour'",
  );
  await call(interviews.status, meeting, {
    expectedVersion: 1,
    status: "Completed",
  });
  assert.equal((await call(offers.createOffer, offer, fields)).status, 409);
  assert.equal((await call(interviews.decision, meeting, {
    expectedVersion: 2,
    decision: "Passed",
  })).status, 200);
  assert.equal(
    (await call(applications.listApplications, id, {}, { purpose: "offer" }))
      .data.applications.length,
    1,
  );
  assert.equal((await call(offers.createOffer, offer, fields)).status, 201);
  let previewPdf;
  await offers.getOfferPdf({ params: { id: offer } }, {
    type(value) { assert.equal(value, "application/pdf"); return this; },
    set() { return this; },
    send(value) { previewPdf = value; return this; },
  }, (error) => { throw error; });
  assert.equal(previewPdf.subarray(0, 5).toString(), "%PDF-");
  const sent = await call(offers.sendOffer, offer, { expectedVersion: 1 });
  assert.equal(sent.status, 200);
  const offerEmail = sentEmails.find((message) => message.subject.startsWith("Employment offer"));
  assert.equal(offerEmail.attachment.name, `offer-${offer}.pdf`);
  assert.equal(offerEmail.attachment.content.subarray(0, 5).toString(), "%PDF-");
  assert.equal(await stage(), "Offer");
  assert.equal(
    (await call(hire, offer, { expectedVersion: sent.data.offer.version }))
      .status,
    409,
  );
  const responseDate = (
    await query(
      "SELECT to_char(now() AT TIME ZONE 'Asia/Kathmandu','YYYY-MM-DD') AS today",
    )
  ).rows[0].today;
  const accepted = await call(offers.recordOfferResponse, offer, {
    expectedVersion: sent.data.offer.version,
    responseDate,
    notes: "Test",
    outcome: "Accepted",
  });
  assert.equal(accepted.status, 200);
  const expectedVersion = accepted.data.offer.version;
  assert.equal((await call(hire, offer, { expectedVersion: 1 })).status, 409);
  const result = await call(hire, offer, { expectedVersion });
  assert.equal(result.status, 201);
  assert.equal(await stage(), "Hired");
  assert.equal(
    (await call(hire, offer, { expectedVersion })).data.employeeId,
    result.data.employeeId,
  );
  assert.equal(
    (await call(employees.get, result.data.employeeId)).data.employee.offerId,
    offer,
  );
  assert.equal(
    (await call(offers.getOffer, offer)).data.offer.employeeId,
    result.data.employeeId,
  );
  assert.deepEqual(
    (await call(offers.listOffers, offer, {}, { status: "Accepted" })).data.offers,
    [],
  );
  assert.equal(
    (await call(documents.list, result.data.employeeId)).data.documents.length,
    0,
  );
  assert.equal((await query("SELECT id FROM employees")).rows.length, 1);
});

test("hiring, employees and documents require a staff session", async (t) => {
  const server = require("../src/app").listen(0, "127.0.0.1");
  await require("node:events").once(server, "listening");
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port + "/api/";
  for (const [path, method] of [
    ["employees", "GET"],
    ["employees/" + randomUUID() + "/documents", "GET"],
    ["offers/" + randomUUID() + "/hire", "POST"],
  ]) {
    assert.equal((await fetch(base + path, { method })).status, 401);
  }
  assert.equal((await fetch(base + "onboarding")).status, 404);
});
