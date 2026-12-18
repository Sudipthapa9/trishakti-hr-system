import { OfferDetailsForm } from "./offer-details-form";
import { DataState } from "@/components/shared/feedback/data-state";
import { ConfirmAction } from "@/components/shared/feedback/confirm-action";
import type { Recipient } from "@/data/recipients-api";
import { OfferPreview } from "./offer-preview";
import { PageHeader } from "@/components/Layout/page-header";
import { Card } from "@/components/ui/card";
import { FeedbackMessage } from "@/components/shared/feedback/feedback-message";
import "./offer-generation-page.css";
import { OfferResponseForm } from "./offer-response-form";
import { HireButton } from "./hire-button";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";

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
              setSavedNotice(notice ?? "Offer draft saved.");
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
  const [step, setStep] = useState<"details" | "preview" | "send">(
    saved &&
      (saved.status !== "Draft" ||
        !["NotSent", "Failed"].includes(saved.sendStatus))
      ? "send"
      : "details",
  );
  const [applicant, setApplicant] = useState<Recipient | null>(null);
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
    if (fields.expiryDate > fields.joiningDate) {
      setError("Expiry must be on or before joining date.");
      return;
    }
    setError(null);
    setStep("preview");
  }
  async function acceptPreview() {
    if (lock.current || step !== "preview" || !editable) return;
    lock.current = true;
    setIsSaving(true);
    setError(null);
    setNotice("");
    try {
      const response = await saveOffer(
        fields,
        id.current,
        applicationId,
        saved?.version,
      );
      setFields(
        (current) =>
          Object.fromEntries(
            Object.keys(current).map((name) => [
              name,
              response.offer[name as keyof OfferFields],
            ]),
          ) as OfferFields,
      );
      onSaved(response.offer, "Preview confirmed. Ready to send.");
      setStep("send");
      setNotice("Review the recipient, then send the offer.");
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Could not save offer.",
      );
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
  async function sendSavedOffer() {
    if (!saved || dirty || !editable || lock.current || step !== "send") return;
    lock.current = true;
    setIsSaving(true);
    setError(null);
    try {
      const result = await sendOffer(saved.id, saved.version);
      onSaved(
        result.offer,
        "Offer accepted by Brevo. Delivery confirmation is pending.",
      );
    } catch (error) {
      if (error instanceof OfferRequestError && error.offer) {
        onSaved(error.offer, "Review the saved send status before continuing.");
      } else {
        try {
          const refreshed = await getOffer(
            saved.id,
            new AbortController().signal,
          );
          onSaved(
            refreshed.offer,
            "Review the current offer and communication history before sending again.",
          );
        } catch {
          setSendUncertain(true);
        }
      }
      setError(
        error instanceof Error
          ? error.message
          : "Could not confirm the send outcome.",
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
      <nav className="offer-steps" aria-label="Offer preparation">
        <button
          type="button"
          disabled={isSaving || !editable}
          onClick={() => setStep("details")}
          aria-current={step === "details" ? "step" : undefined}
        >
          <span>1</span>Details
        </button>
        <button
          type="button"
          disabled={isSaving || !editable || step === "details"}
          onClick={() => setStep("preview")}
          aria-current={step === "preview" ? "step" : undefined}
        >
          <span>2</span>Preview
        </button>
        <span
          className="offer-step-label"
          aria-current={step === "send" ? "step" : undefined}
        >
          <span>3</span>Send
        </span>
      </nav>
      <div className={"offer-layout offer-step-" + step}>
        <div>
          {error && <FeedbackMessage role="alert">{error}</FeedbackMessage>}
          {notice && <FeedbackMessage role="status">{notice}</FeedbackMessage>}
          <OfferDetailsForm
            {...{ saved, applicant, setApplicant, fields, change, submit }}
            hidden={step !== "details"}
            disabled={isSaving || !editable}
          />
          <div id="offer-delivery" hidden={step !== "send"}>
            <h2 className="offer-send-heading">Send Offer</h2>
            <p className="offer-save-hint">
              Review the recipient and send status below.
            </p>
            {saved && (
              <div className="offer-delivery-controls">
                <p>Send status: {saved.sendStatus}</p>
                <p>
                  Recipient: {saved.candidateName} · {saved.candidateEmail}
                </p>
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
                <ConfirmAction
                  title="Send this offer?"
                  description={
                    "Send the saved offer to " +
                    (saved.candidateEmail ?? name) +
                    "?"
                  }
                  action="Send offer"
                  onConfirm={() => void sendSavedOffer()}
                >
                  <Button
                    type="button"
                    disabled={isSaving || dirty || !editable}
                  >
                    {isSaving
                      ? "Working…"
                      : saved.sendStatus === "Failed"
                        ? "Retry sending saved offer"
                        : "Send Offer to Candidate"}
                  </Button>
                </ConfirmAction>{" "}
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSaving}
                  onClick={() => void reloadSavedOffer()}
                >
                  Reload saved offer
                </Button>
              </div>
            )}
          </div>
          {sendUncertain && (
            <FeedbackMessage role="alert">
              The send outcome could not be checked. Reload the saved offer
              before continuing.
            </FeedbackMessage>
          )}
          {saved?.status === "Sent" && saved.sendStatus === "Accepted" && (
            <OfferResponseForm
              offer={saved}
              onBusy={setIsSaving}
              onRecorded={(record) =>
                onSaved(record, "Offer response recorded.")
              }
            />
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
          step={step}
          editable={editable}
          isSaving={isSaving}
          onEdit={() => setStep("details")}
          acceptPreview={acceptPreview}
        />{" "}
      </div>
    </div>
  );
}
