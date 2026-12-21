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
    <details className="mt-2">
      <summary className="cursor-pointer">View details</summary>

      <div className="mt-3 grid justify-items-start gap-2">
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

        {record.notes && <p className="whitespace-pre-line">{record.notes}</p>}

        {record.status === "Scheduled" && (
          <>
            <Button disabled={saving} variant="outline" onClick={onEdit}>
              Edit
            </Button>
            <ConfirmAction
              title="Complete this interview?"
              description={"Mark the interview with " + record.candidateName + " as completed?"}
              action="Complete"
              onConfirm={() => void action(record, "Completed")}
            >
              <Button disabled={saving} variant="outline">Complete</Button>
            </ConfirmAction>
            <ConfirmAction
              title="Cancel this interview?"
              description={
                "Cancel the scheduled interview with " +
                record.candidateName +
                "? You can send a cancellation email afterward."
              }
              action="Cancel interview"
              onConfirm={() => void action(record, "Cancelled")}
            >
              <Button disabled={saving} variant="outline">
                Cancel
              </Button>
            </ConfirmAction>
          </>
        )}

        {record.status === "Completed" && (
          <Button asChild>
            <Link to="/offers/new">Generate offer</Link>
          </Button>
        )}
        {record.status !== "Completed" && (
          <ConfirmAction
            title="Send interview notification?"
            description={<>Send the current {record.status.toLowerCase()} interview details to <strong>{record.email}</strong>?</>}
            action="Send"
            onConfirm={() => void action(record, "notification")}
          >
            <Button disabled={saving || /\.invalid$/i.test(record.email)}>Send notification</Button>
          </ConfirmAction>
        )}
      </div>
    </details>
  );
}
