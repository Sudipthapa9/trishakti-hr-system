import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/shared/feedback/confirm-action";
export type Interview = {
  id: string;
  applicationId: string;
  candidateName: string;
  email: string;
  jobTitle: string;
  startsAt: string;
  endsAt: string;
  interviewer: string;
  meetingUrl: string;
  location: string;
  notes: string;
  status: string;
  decision: "Passed" | "Rejected" | "Another interview" | null;
  version: number;
};
export function InterviewActions({
  record,
  saving,
  onEdit,
  action,
}: {
  record: Interview;
  saving: boolean;
  onEdit: () => void;
  action: (record: Interview, status: string) => Promise<void>;
}) {
  return (
    <div className="interview-detail-content">
      <div className="interview-detail-info">
        <p><strong>Candidate:</strong> {record.candidateName}</p>
        <p><strong>Email:</strong> {record.email}</p>
        <p><strong>Position:</strong> {record.jobTitle}</p>
        <p><strong>Interviewer:</strong> {record.interviewer}</p>
        {record.meetingUrl && (
          <a
            className="underline"
            href={record.meetingUrl}
            target="_blank"
            rel="noreferrer"
          >
            Open meeting link
          </a>
        )}

        {record.location && <p>{record.location}</p>}

        {record.notes && <p className="whitespace-pre-line"><strong>Internal notes:</strong> {record.notes}</p>}
      </div>
      <div className="interview-detail-actions">

        {record.status === "Scheduled" && (
          <>
            <p className="interview-action-help">After the interview ends, mark it complete. Then record whether the candidate passed or was rejected.</p>
            <Button disabled={saving} variant="outline" onClick={onEdit}>
              Edit schedule
            </Button>
            <ConfirmAction
              title="Complete this interview?"
              description={"Mark the interview with " + record.candidateName + " as completed?"}
              action="Complete"
              onConfirm={() => void action(record, "Completed")}
            >
              <Button disabled={saving || new Date(record.endsAt) > new Date()} variant="outline">Complete interview</Button>
            </ConfirmAction>
            <ConfirmAction
              title="Cancel this interview?"
              description={
                "Cancel the scheduled interview with " +
                record.candidateName +
                "? A cancellation email will be submitted automatically."
              }
              action="Cancel interview"
              onConfirm={() => void action(record, "Cancelled")}
            >
              <Button disabled={saving} variant="outline">
                Cancel interview
              </Button>
            </ConfirmAction>
          </>
        )}

        {record.status === "Completed" && !record.decision && (
          <div className="interview-decision-actions">
            <p className="interview-action-help">Interview complete. Record the candidate decision:</p>
            <ConfirmAction title="Pass this candidate?" description="This makes the candidate eligible for an offer and emails them that HR will follow up with the formal offer." action="Pass interview" onConfirm={() => void action(record, "Passed")}>
              <Button disabled={saving}>Pass interview</Button>
            </ConfirmAction>
            <ConfirmAction title="Reject this candidate?" description="This closes the application after the interview and emails them the result." action="Reject candidate" onConfirm={() => void action(record, "Rejected")}>
              <Button disabled={saving} variant="outline">Reject candidate</Button>
            </ConfirmAction>
            <ConfirmAction title="Schedule another interview?" description="This returns the application to the scheduling list." action="Continue" onConfirm={() => void action(record, "Another interview")}>
              <Button disabled={saving} variant="outline">Another interview</Button>
            </ConfirmAction>
          </div>
        )}
        {record.decision && <p className="text-sm font-medium">Decision: {record.decision}</p>}
        {record.decision === "Passed" && (
          <Button asChild><Link to="/offers">View ready offers</Link></Button>
        )}
        {record.status === "Cancelled" && <p className="interview-action-help">Cancelled. Schedule again from Recruitment if needed.</p>}
      </div>
    </div>
  );
}
