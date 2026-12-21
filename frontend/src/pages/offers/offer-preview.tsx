import { Eye, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { OfferFields, OfferRecord } from "@/data/offers-api";
export function OfferPreview({
  fields,
  saved,
  dirty,
  name,
  email,
  step,
  isSaving,
  editable,
  onEdit,
  acceptPreview,
}: {
  fields: OfferFields;
  saved: OfferRecord | null;
  dirty: boolean;
  name: string;
  email: string;
  step: "details" | "preview" | "send";
  isSaving: boolean;
  editable: boolean;
  onEdit: () => void;
  acceptPreview: () => Promise<void>;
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
      hidden={step === "send"}
      id="offer-preview"
      className="offer-preview"
      aria-label="Offer letter preview"
    >
      <header>
        <h2>
          <Eye aria-hidden="true" />
          {dirty ? "Document Preview / Unsaved" : "Document Preview"}
        </h2>
        <Button
          variant="outline"
          disabled={isSaving || step === "details"}
          onClick={() => window.print()}
        >
          <Printer aria-hidden="true" /> Generate PDF
        </Button>
      </header>
      {step === "preview" && editable && (
        <div className="offer-preview-actions">
          <Button
            type="button"
            variant="outline"
            disabled={isSaving}
            onClick={onEdit}
          >
            Back to Details
          </Button>
          <Button
            type="button"
            disabled={isSaving}
            onClick={() => void acceptPreview()}
          >
            {isSaving ? "Continuing..." : "Accept and Continue"}
          </Button>
          <p>
            Confirms this preview for sending; it does not record the
            candidate's acceptance.
          </p>
        </div>
      )}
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
