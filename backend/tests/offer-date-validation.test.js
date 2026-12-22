const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { createOfferSchema } = require("../src/modules/offers/offers.schema");

test("offers reject past dates and expiry after joining", () => {
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kathmandu", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const yesterday = new Date(Date.parse(`${today}T00:00:00+05:45`) - 86400000)
    .toLocaleDateString("sv-SE", { timeZone: "Asia/Kathmandu" });
  const future = "2099-12-31";
  const offer = {
    id: randomUUID(), applicationId: randomUUID(), position: "Analyst",
    currency: "NPR", annualSalary: "100000", signOnBonus: "0",
    joiningDate: future, expiryDate: today, benefits: "",
  };
  assert.equal(createOfferSchema.safeParse(offer).success, true);
  assert.equal(createOfferSchema.safeParse({ ...offer, expiryDate: yesterday }).success, false);
  assert.equal(createOfferSchema.safeParse({ ...offer, joiningDate: yesterday }).success, false);
  assert.equal(createOfferSchema.safeParse({ ...offer, expiryDate: future, joiningDate: today }).success, false);
});
