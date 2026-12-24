const test = require("node:test");
const assert = require("node:assert/strict");
const { renderOfferPdf } = require("../src/modules/offers/offer-pdf");

test("saved offer details render as an attachable PDF", async () => {
  const pdf = await renderOfferPdf({
    id: "94bc8525-b44f-4678-916f-80977c572057",
    createdAt: new Date("2026-12-24T10:00:00Z"),
    candidateName: "Test Candidate",
    position: "Engineer",
    currency: "NPR",
    annualSalary: "600000.50",
    signOnBonus: "0.00",
    benefits: "Health coverage",
    joiningDate: "2027-01-15",
    expiryDate: "2027-01-05",
  });
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  assert(pdf.length > 1500);
  assert.equal(pdf.subarray(-6).toString().trim(), "%%EOF");
});
