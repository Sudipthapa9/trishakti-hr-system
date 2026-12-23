import { Link } from "react-router-dom";
import { ConfirmAction } from "@/components/shared/feedback/confirm-action";
import { FeedbackMessage } from "@/components/shared/feedback/feedback-message";
import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type ApplicationStage } from "@/data/application-stages";
import {
  saveApplicationStage,
  StageConflictError,
} from "@/data/application-stage-api";

export function ApplicationStageControl({
  id,
  stage,
  onSaved,
}: {
  id: string;
  stage: ApplicationStage;
  onSaved: (stage: ApplicationStage) => void;
}) {
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [notice, setNotice] = useState("");
  const busy = useRef(false);
  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(false), 3000);
    return () => window.clearTimeout(timer);
  }, [saved]);

  async function save(selected: ApplicationStage) {
    if (busy.current || selected === stage) return;
    busy.current = true;
    setIsSaving(true);
    setError(null);
    setSaved(false);
    setNotice("");
    try {
      const result = await saveApplicationStage(id, selected, stage);
      onSaved(result.application.stage);
      setSaved(true);
      if (["Shortlisted", "Rejected"].includes(selected)) {
        setNotice(result.notification === "Accepted"
          ? "Email submitted to Brevo."
          : result.notification === "Skipped"
            ? "Demo address: email skipped."
            : result.notification === "Already recorded"
              ? "Decision was already saved. Check message history."
              : "Decision saved, but email delivery needs review in Communication History.");
      }
    } catch (error) {
      if (error instanceof StageConflictError) onSaved(error.currentStage);
      setError(
        error instanceof Error ? error.message : "Could not save this stage.",
      );
    } finally {
      busy.current = false;
      setIsSaving(false);
    }
  }

  return (
    <div className="my-1">
      <div className="flex flex-wrap items-center gap-2">
        {["Review", "Screening"].includes(stage) && (
          <Button disabled={isSaving} onClick={() => void save("Shortlisted")}>
            Shortlist
          </Button>
        )}
        {stage === "Shortlisted" && (
          <Button asChild>
            <Link to={"/interviews?application=" + id}>Schedule</Link>
          </Button>
        )}
        {stage === "Interview" && (
          <Button asChild variant="outline">
            <Link to="/interviews">View interviews</Link>
          </Button>
        )}
        {stage === "Offer" && (
          <Button asChild>
            <Link to="/offers">View offers</Link>
          </Button>
        )}
        {stage === "Hired" && (
          <Button asChild>
            <Link to="/employees">View employees</Link>
          </Button>
        )}
        {["Review", "Screening", "Shortlisted", "Interview"].includes(
          stage,
        ) && (
          <>
            <ConfirmAction
              title="Reject this application?"
              description="This closes the application for this job."
              action="Reject"
              onConfirm={() => void save("Rejected")}
            >
              <Button variant="outline" disabled={isSaving}>
                Reject
              </Button>
            </ConfirmAction>
            <ConfirmAction
              title="Record withdrawal?"
              description="This closes the application for this job."
              action="Confirm"
              onConfirm={() => void save("Withdrawn")}
            >
              <Button variant="outline" disabled={isSaving}>
                Withdraw
              </Button>
            </ConfirmAction>
          </>
        )}
        {saved && <span role="status" className="inline-flex items-center gap-1 text-xs font-medium text-primary"><Check className="size-3.5" aria-hidden="true" /> Saved</span>}
      </div>
      {error && <FeedbackMessage role="alert">{error}</FeedbackMessage>}
      {notice && <FeedbackMessage role="status">{notice}</FeedbackMessage>}
    </div>
  );
}
