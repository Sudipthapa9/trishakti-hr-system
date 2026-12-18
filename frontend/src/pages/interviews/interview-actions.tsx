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

      <div className="mt-3 grid gap-2">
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
              Edit / reschedule
            </Button>
            <Button
              disabled={saving}
              variant="outline"
              onClick={() => void action(record, "Completed")}
            >
              Mark completed
            </Button>
            <ConfirmAction
              title="Cancel this interview?"
              description={
                "Cancel the scheduled interview with " +
                record.candidateName +
                "? You can prepare an email separately."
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

        {record.status === "Completed" && (
          <Button asChild>
            <Link to="/offers/new">Generate offer</Link>
          </Button>
        )}
        {record.status !== "Completed" && (
          <Button
            disabled={saving}
            onClick={() => void action(record, "notification")}
          >
            Prepare{" "}
            {record.status === "Cancelled" ? "cancellation" : "schedule"} email
          </Button>
        )}
      </div>
    </details>
  );
}
