const PDFDocument = require("pdfkit");

function amount(currency, value) {
  const [whole, fraction = ""] = String(value).split(".");
  return `${currency} ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${fraction.padEnd(2, "0").slice(0, 2)}`;
}

async function renderOfferPdf(offer) {
  const doc = new PDFDocument({ size: "A4", margin: 56, info: {
    Title: `Employment offer - ${offer.position}`,
    Author: "Trikshati Poly Packs",
  } });
  const chunks = [];
  const complete = new Promise((resolve, reject) => {
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  const text = (value) => doc.font("Helvetica").fontSize(11).fillColor("#17344a")
    .text(String(value), { lineGap: 4 }).moveDown(0.8);
  const heading = (value) => doc.font("Helvetica-Bold").fontSize(11)
    .fillColor("#087a60").text(value.toUpperCase()).moveDown(0.5);

  doc.font("Helvetica-Bold").fontSize(21).fillColor("#087a60")
    .text("Trikshati Poly Packs");
  doc.font("Helvetica").fontSize(10).fillColor("#59716d")
    .text("Employment offer")
    .text(`Reference: TSH-OFFER-${offer.id}`)
    .text(`Date: ${new Date(offer.createdAt).toISOString().slice(0, 10)}`);
  doc.moveDown(1.5);
  doc.strokeColor("#cad9d5").moveTo(56, doc.y).lineTo(539, doc.y).stroke();
  doc.moveDown(1.5);

  text(`Dear ${offer.candidateName},`);
  text(`We offer you the position of ${offer.position} at Trikshati Poly Packs.`);
  heading("Compensation");
  text(`Annual base salary: ${amount(offer.currency, offer.annualSalary)}`);
  text(`Sign-on bonus: ${amount(offer.currency, offer.signOnBonus)}`);
  heading("Benefits");
  text(offer.benefits || "No benefits specified.");
  heading("Terms and acceptance");
  text(`Joining date: ${offer.joiningDate}`);
  text(`Offer expiry: ${offer.expiryDate}`);
  text("Please review this offer. If you accept, sign below and return a signed copy to the HR team by the offer expiry date.");
  if (doc.y > 665) doc.addPage();
  doc.moveDown(2);
  const lineY = doc.y;
  doc.strokeColor("#59716d")
    .moveTo(56, lineY).lineTo(260, lineY)
    .moveTo(335, lineY).lineTo(539, lineY).stroke();
  doc.font("Helvetica").fontSize(9).fillColor("#59716d")
    .text("Authorized signature", 56, lineY + 7)
    .text("Candidate signature", 335, lineY + 7);
  doc.end();
  return complete;
}

module.exports = { renderOfferPdf };
