import { OfferDetailsForm } from "./offer-details-form";
import { DataState } from "@/components/shared/feedback/data-state";
import { ConfirmAction } from "@/components/shared/feedback/confirm-action";
import type { Recipient } from "@/data/recipients-api";
import { OfferPreview } from "./offer-preview";
import { PageHeader } from "@/components/Layout/page-header";
import { Card } from "@/components/ui/card";
import { FeedbackMessage } from "@/components/shared/feedback/feedback-message";
import "./offer-generation-page.css";
import { HireButton } from "./hire-button";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { hrRequest } from "@/data/hr-api";

import {
  getOffer,
  saveOffer,
  sendOffer,
  OfferRequestError,
  type OfferRecord,
  type OfferFields,
} from "@/data/offers-api";

export function OfferGenerationPage() {
  const { offerId } = useParams();
  return <OfferWorkspace key={offerId ?? "new"} offerId={offerId} />;
}

function OfferWorkspace({ offerId }: { offerId?: string }) {
  const [selected, setSelected] = useState<OfferRecord | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(!!offerId);

  const [savedNotice, setSavedNotice] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!offerId) return;
    const controller = new AbortController();
    void getOffer(offerId, controller.signal)
      .then(({ offer }) => {
        if (!controller.signal.aborted) setSelected(offer);
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setError(
            error instanceof Error
              ? error.message
              : "Could not load this offer.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [offerId, attempt]);

  return (
    <div className="page-recruitment-offer-generation-page">
      <div className="page-stack">
        <PageHeader
          className="page-heading"
          title={offerId ? "Offer details" : "Generate Offer"}
          description={<>Prepare an offer for a submitted application.</>}
          action={
            offerId ? (
              <Button asChild variant="outline">
                <Link to="/offers/new">New offer</Link>
              </Button>
            ) : (
              <Button asChild variant="outline">
                <Link to="/offers">All offers</Link>
              </Button>
            )
          }
        />
        {savedNotice && (
          <FeedbackMessage role="status">{savedNotice}</FeedbackMessage>
        )}
        {loading ? (
          <DataState kind="loading">Loading offer…</DataState>
        ) : error ? (
          <DataState
            kind="error"
            onRetry={() => {
              setError(null);
              setLoading(true);
              setAttempt((n) => n + 1);
            }}
          >
            {error}
          </DataState>
        ) : (
          <OfferEditor
            saved={selected}
            onSaved={(record, notice) => {
              setSelected(record);
              setSavedNotice(notice ?? "Offer saved.");
            }}
          />
        )}{" "}
      </div>
    </div>
  );
}
function OfferEditor({
  saved,
  onSaved,
}: {
  saved: OfferRecord | null;
  onSaved: (offer: OfferRecord, notice?: string) => void;
}) {
  const [confirmSend, setConfirmSend] = useState(false);
  const [applicant, setApplicant] = useState<Recipient | null>(null);
  const [searchParams] = useSearchParams();
  const applicationId = saved?.applicationId ?? applicant?.id ?? "";
  const [fields, setFields] = useState<OfferFields>({
    position: saved?.position ?? "",
    currency: saved?.currency ?? "NPR",
    annualSalary: saved?.annualSalary ?? "",
    signOnBonus: saved?.signOnBonus ?? "0",
    joiningDate: saved?.joiningDate ?? "",
    expiryDate: saved?.expiryDate ?? "",
    benefits: saved?.benefits ?? "",
  });
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const applicationId = searchParams.get("application");
    if (saved || !applicationId) return;
    const controller = new AbortController();
    void hrRequest(`applications?purpose=offer&applicationId=${encodeURIComponent(applicationId)}`, { signal: controller.signal })
      .then((result) => {
        const person = result.applications?.[0] as Recipient | undefined;
        if (!controller.signal.aborted && person?.id === applicationId) {
          setApplicant(person);
          setFields((current) => ({ ...current, position: person.jobTitle }));
        }
      })
      .catch(() => { if (!controller.signal.aborted) setError("This application is no longer ready for an offer."); });
    return () => controller.abort();
  }, [saved, searchParams]);
  const [notice, setNotice] = useState("");
  const [sendUncertain, setSendUncertain] = useState(false);
  const lock = useRef(false);
  const id = useRef(saved?.id ?? crypto.randomUUID());
  const editable =
    !sendUncertain &&
    (!saved ||
      (saved.status === "Draft" &&
        ["NotSent", "Failed"].includes(saved.sendStatus)));
  const dirty =
    !saved ||
    Object.entries(fields).some(
      ([name, value]) => value !== saved[name as keyof OfferFields],
    );
  function change(name: keyof OfferFields, value: string) {
    if ((name === "annualSalary" || name === "signOnBonus") &&
      !/^\d{0,12}(?:\.\d{0,2})?$/.test(value)) return;
    setFields((current) => ({ ...current, [name]: value }));
    if (!saved) id.current = crypto.randomUUID();
    setNotice("");
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || !editable) return;
    if (!applicationId) {
      setError("Select an application.");
      return;
    }
    if (Number(fields.annualSalary) <= 0) {
      setError("Annual base salary must be greater than zero.");
      return;
    }
    if (fields.expiryDate > fields.joiningDate) {
      setError("Expiry must be on or before joining date.");
      return;
    }
    setError(null);
    setConfirmSend(true);
  }
  async function sendCurrentOffer() {
    if (lock.current || !editable || !applicationId) return;
    lock.current = true;
    setIsSaving(true);
    setError(null);
    setNotice("");
    let record = saved;
    let sending = false;
    try {
      if (!record || dirty) {
        const response = await saveOffer(fields, id.current, applicationId, record?.version);
        record = response.offer;
        onSaved(record, "Offer saved. Submitting email to Brevo…");
      }
      sending = true;
      const result = await sendOffer(record.id, record.version);
      onSaved(result.offer, "Offer accepted by Brevo. Delivery confirmation is pending.");
    } catch (error) {
      if (sending && record) {
        if (error instanceof OfferRequestError && error.offer) {
          onSaved(error.offer, "Review the saved send status before continuing.");
        } else {
          try {
            const refreshed = await getOffer(record.id, new AbortController().signal);
            onSaved(refreshed.offer, "Check the current offer and communication history before sending again.");
          } catch {
            setSendUncertain(true);
          }
        }
      }
      setError(error instanceof Error ? error.message : sending ? "Could not confirm the send outcome." : "Could not save offer.");
    } finally {
      lock.current = false;
      setIsSaving(false);
    }
  }
  async function reloadSavedOffer() {
    if (!saved || lock.current) return;
    lock.current = true;
    setIsSaving(true);
    setError(null);
    try {
      const response = await getOffer(saved.id, new AbortController().signal);
      setFields(
        (current) =>
          Object.fromEntries(
            Object.keys(current).map((name) => [
              name,
              response.offer[name as keyof OfferFields],
            ]),
          ) as OfferFields,
      );
      setSendUncertain(false);
      onSaved(response.offer, "Saved offer reloaded.");
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Could not reload the offer.",
      );
    } finally {
      lock.current = false;
      setIsSaving(false);
    }
  }
  const name =
    saved?.candidateName ?? applicant?.fullName ?? "Select an applicant";
  const email = saved?.candidateEmail ?? applicant?.email ?? "";
  return (
    <div className="offer-editor">
      <ConfirmAction
        open={confirmSend}
        onOpenChange={setConfirmSend}
        title="Send this offer?"
        description={<>
          Review the offer document beside the form before confirming.<br />
          Recipient: <strong>{name} · {email}</strong><br />
          Position: <strong>{fields.position}</strong><br />
          Annual salary: <strong>{fields.currency} {fields.annualSalary}</strong><br />
          Joining: <strong>{fields.joiningDate}</strong> · Expires: <strong>{fields.expiryDate}</strong><br />
          This sends the offer email to the candidate.
        </>}
        action="Send offer"
        onConfirm={() => void sendCurrentOffer()}
      />
      <div className="offer-layout">
        <div>
          {error && <FeedbackMessage role="alert">{error}</FeedbackMessage>}
          {notice && <FeedbackMessage role="status">{notice}</FeedbackMessage>}
          <OfferDetailsForm
            {...{ saved, applicant, setApplicant, fields, change, submit }}
            disabled={isSaving || !editable}
          />
          <div id="offer-delivery">
            {saved && (
              <div className="offer-delivery-controls">
                <p>Send status: {saved.sendStatus}</p>
                {saved.delivery?.lastError && (
                  <FeedbackMessage role="alert">
                    {saved.delivery.lastError}
                  </FeedbackMessage>
                )}
                {saved.delivery && (
                  <Link
                    className="underline"
                    to={"/communication?message=" + saved.delivery.id}
                  >
                    View email history and check delivery
                  </Link>
                )}
                {saved.sendStatus === "Accepted" && (
                  <p>Accepted by Brevo. Delivery confirmation is pending.</p>
                )}
                {["Sending", "Unknown"].includes(saved.sendStatus) && (
                  <p>
                    Check Brevo logs and communication history before sending
                    another offer.
                  </p>
                )}
                {saved.sendStatus !== "NotSent" && <Button type="button" variant="outline" disabled={isSaving} onClick={() => void reloadSavedOffer()}>Reload status</Button>}
              </div>
            )}
          </div>
          {sendUncertain && (
            <FeedbackMessage role="alert">
              The send outcome could not be checked. Reload the saved offer
              before continuing.
            </FeedbackMessage>
          )}
          {saved?.status === "Accepted" && <HireButton offer={saved} />}
          {saved?.responseDate && (
            <Card asChild className="gap-4 py-0 ring-0">
              <section className="mt-4 rounded-lg border bg-white p-4">
                <h2>Recorded outcome: {saved.status}</h2>
                <p>Response date: {saved.responseDate}</p>
                <p className="whitespace-pre-line">
                  {saved.responseNotes || "No notes provided."}
                </p>
                {saved.responseAudit && (
                  <p>
                    Recorded by {saved.responseAudit.recordedName} on{" "}
                    {new Date(saved.responseAudit.recordedAt).toLocaleString()}
                  </p>
                )}
              </section>
            </Card>
          )}
        </div>
        <OfferPreview
          fields={fields}
          saved={saved}
          name={name}
          email={email}
          dirty={dirty}
          isSaving={isSaving}
        />{" "}
      </div>
    </div>
  );
}
