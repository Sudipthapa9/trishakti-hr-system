import { Eye, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { OfferFields, OfferRecord } from "@/data/offers-api";
export function OfferPreview({
  fields,
  saved,
  dirty,
  name,
  email,
  isSaving,
}: {
  fields: OfferFields;
  saved: OfferRecord | null;
  dirty: boolean;
  name: string;
  email: string;
  isSaving: boolean;
}) {
  function money(value: string) {
    if (!value) return "—";
    const [whole, fraction = ""] = value.split(".");
    return (
      fields.currency +
      " " +
      whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") +
      "." +
      fraction.padEnd(2, "0").slice(0, 2)
    );
  }
  return (
    <section
      id="offer-preview"
      className="offer-preview"
      aria-label="Offer letter preview"
    >
      <header>
        <h2>
          <Eye aria-hidden="true" />
          {dirty ? "Document Preview / Unsaved" : "Document Preview"}
        </h2>
        {saved && !dirty ? (
          <Button asChild variant="outline">
            <a
              href={`${(import.meta.env.VITE_API_URL || "http://localhost:4000").replace(/\/$/, "")}/api/offers/${saved.id}/pdf`}
              target="_blank"
              rel="noreferrer"
            >
              <Printer aria-hidden="true" /> View PDF
            </a>
          </Button>
        ) : (
          <Button variant="outline" disabled={isSaving} onClick={() => window.print()}>
            <Printer aria-hidden="true" /> Print preview
          </Button>
        )}
      </header>
      <article className="offer-paper">
        <div className="offer-letterhead">
          <div>
            <h2>Trikshati Poly Packs</h2>
            <p>Employment offer · {saved ? (saved.status === "Draft" ? "Saved" : saved.status) : "Unsaved"}</p>
          </div>
          <div>
            <p>
              {saved
                ? "Ref: TSH-OFFER-" + saved.id
                : "Save to generate a reference"}
            </p>
            {saved && (
              <p>Date: {new Date(saved.updatedAt).toLocaleDateString()}</p>
            )}
          </div>
        </div>
        <p>Dear {name},</p>
        <p>{email}</p>
        <p>
          We offer you the position of <strong>{fields.position || "—"}</strong>{" "}
          at Trikshati Poly Packs.
        </p>
        <h3>Compensation</h3>
        <p>Annual base salary: {money(fields.annualSalary)}</p>
        <p>Sign-on bonus: {money(fields.signOnBonus)}</p>
        <h3>Benefits</h3>
        <p className="whitespace-pre-line">
          {fields.benefits || "No benefits specified."}
        </p>
        <h3>Terms &amp; Acceptance</h3>
        <p>Joining date: {fields.joiningDate || "—"}</p>
        <p>Offer expiry: {fields.expiryDate || "—"}</p>
        <div className="offer-signature">
          Authorized signature<span>Candidate acceptance</span>
        </div>
      </article>
    </section>
  );
}
