import { RecipientPicker } from "@/components/shared/forms/recipient-picker";
import { NativeSelect } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/shared/forms/form-field";
import { Textarea } from "@/components/ui/textarea";
import type { FormEvent } from "react";
import type { Recipient } from "@/data/recipients-api";
import type { OfferRecord, OfferFields } from "@/data/offers-api";
import { Send } from "lucide-react";
const todayInNepal = () => new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Kathmandu", year: "numeric", month: "2-digit", day: "2-digit",
}).format(new Date());
export function OfferDetailsForm({
  saved,
  applicant,
  setApplicant,
  fields,
  change,
  submit,
  disabled,
}: {
  saved: OfferRecord | null;
  applicant: Recipient | null;
  setApplicant: (value: Recipient) => void;
  fields: OfferFields;
  change: (name: keyof OfferFields, value: string) => void;
  submit: (event: FormEvent<HTMLFormElement>) => void;
  disabled: boolean;
}) {
  const today = todayInNepal();
  return (
    <form
      id="offer-details"
      className="offer-details"
      onSubmit={submit}
    >
      <fieldset disabled={disabled} className="offer-fields">
        <h2>Offer Details</h2>
        <FormField htmlFor="offer-application" label="Candidate / Application">
          <RecipientPicker
            purpose="offer"
            id="offer-application"
            disabled={!!saved}
            value={
              saved
                ? {
                    id: saved.applicationId,
                    fullName: saved.candidateName ?? "Applicant",
                    email: saved.candidateEmail ?? "",
                    jobTitle: saved.jobTitle ?? saved.position,
                  }
                : applicant
            }
            onSelect={(item) => {
              setApplicant(item);
              change("position", item.jobTitle);
            }}
          />
        </FormField>
        <FormField htmlFor="offer-position" label="Position">
          <Input
            id="offer-position"
            value={fields.position}
            maxLength={200}
            required
            onChange={(event) => change("position", event.target.value)}
          />
        </FormField>
        <FormField htmlFor="offer-currency" label="Currency">
          <NativeSelect
            id="offer-currency"
            className="form-select"
            value={fields.currency}
            onChange={(event) => change("currency", event.target.value)}
          >
            {["NPR", "USD", "INR", "EUR", "GBP"].map((currency) => (
              <option key={currency}>{currency}</option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField htmlFor="offer-salary" label="Annual base salary">
          <Input
            id="offer-salary"
            type="text"
            inputMode="decimal"
            pattern="[0-9]{1,12}(\.[0-9]{1,2})?"
            maxLength={15}
            required
            value={fields.annualSalary}
            onChange={(event) => change("annualSalary", event.target.value)}
          />
        </FormField>
        <FormField htmlFor="offer-bonus" label="Sign-on bonus">
          <Input
            id="offer-bonus"
            type="text"
            inputMode="decimal"
            pattern="[0-9]{1,12}(\.[0-9]{1,2})?"
            maxLength={15}
            required
            value={fields.signOnBonus}
            onChange={(event) => change("signOnBonus", event.target.value)}
          />
        </FormField>
        <div className="offer-dates">
          <FormField htmlFor="offer-start" label="Joining date">
            <Input
              id="offer-start"
              type="date"
              required
              min={today}
              value={fields.joiningDate}
              onChange={(event) => change("joiningDate", event.target.value)}
            />
          </FormField>
          <FormField htmlFor="offer-expiry" label="Offer expiry">
            <Input
              id="offer-expiry"
              type="date"
              required
              min={today}
              max={fields.joiningDate || undefined}
              value={fields.expiryDate}
              onChange={(event) => change("expiryDate", event.target.value)}
            />
          </FormField>
        </div>
        <FormField htmlFor="offer-benefits" label="Key Benefits">
          <Textarea
            id="offer-benefits"
            maxLength={10000}
            value={fields.benefits}
            onChange={(event) => change("benefits", event.target.value)}
          />
        </FormField>
        <Button type="submit">
          <Send aria-hidden="true" />
          Send offer
        </Button>
      </fieldset>
    </form>
  );
}
