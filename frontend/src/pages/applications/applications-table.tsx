import { Fragment } from "react";
import { Pencil, Download, FileText } from "lucide-react";
import { Person } from "@/components/shared/data-display/person";
import { StatusBadge } from "@/components/shared/data-display/status-badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ApplicationRecord } from "@/data/applications-api";
import { ScreeningScore } from "@/components/shared/data-display/screening-score";
import type { ApplicationStage } from "@/data/application-stages";
import { ApplicationDetails } from "./application-details";
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kathmandu",
});
export function ApplicationsTable({
  applications,
  downloadId,
  onDownload,
  onPreview,
  onView,
  onStageSaved,
  selectedId,
}: {
  applications: ApplicationRecord[];
  downloadId: string | null;
  onDownload: (record: ApplicationRecord) => void;
  onPreview: (record: ApplicationRecord) => void;
  onView: (record: ApplicationRecord) => void;
  onStageSaved: (record: ApplicationRecord, stage: ApplicationStage) => void;
  selectedId: string | null;
}) {
  return (
    <Table aria-label="Submitted job applications">
      <TableHeader>
        <TableRow>
          <TableHead>Applicant</TableHead>
          <TableHead>Position</TableHead>
          <TableHead>Stage</TableHead>
          <TableHead>CV match</TableHead>
          <TableHead>Submitted</TableHead>
          <TableHead>Resume</TableHead>
          <TableHead className="text-right">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {applications.map((record) => (
          <Fragment key={record.id}>
          <TableRow>
            <TableCell>
              <button
                type="button"
                className="application-person-button"
                onClick={() => onView(record)}
                aria-label={"Review application from " + record.fullName}
              >
                <Person name={record.fullName} detail={record.email} />
              </button>
            </TableCell>
            <TableCell>
              <span className="application-job-title">{record.jobTitle}</span>
            </TableCell>
            <TableCell>
              <StatusBadge domain="application" status={record.stage}>
                {record.stage === "Review" ? "Applied" : record.stage}
              </StatusBadge>
            </TableCell>
            <TableCell>
              <ScreeningScore score={record.screeningScore} screenedAt={record.screenedAt} stale={record.screeningStale} />
            </TableCell>
            <TableCell>
              <time dateTime={record.createdAt}>
                {dateFormat.format(new Date(record.createdAt))}
              </time>
              <small className="application-timezone">Nepal time</small>
            </TableCell>
            <TableCell>
              <button
                type="button"
                disabled={!record.hasResume}
                onClick={() => onPreview(record)}
                className={
                  "application-resume-label " +
                  (record.hasResume ? "has-resume" : "")
                }
                title={record.resumeName || undefined}
              >
                <FileText aria-hidden="true" />
                {record.hasResume ? "View CV" : "Not provided"}
              </button>
            </TableCell>
            <TableCell>
              <div className="application-row-actions">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  disabled={!record.hasResume || downloadId !== null}
                  onClick={() => onDownload(record)}
                  aria-label={"Download CV for " + record.fullName}
                  title="Download CV"
                >
                  <Download aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => onView(record)}
                  aria-expanded={selectedId === record.id}
                  aria-label={"Open application details for " + record.fullName}
                  title="Application details"
                >
                  <Pencil aria-hidden="true" />
                </Button>
              </div>
            </TableCell>
          </TableRow>
          {selectedId === record.id && <TableRow className="application-expanded-row">
            <TableCell colSpan={7}>
              <ApplicationDetails application={record} onStageSaved={(stage) => onStageSaved(record, stage)} />
            </TableCell>
          </TableRow>}
          </Fragment>
        ))}
      </TableBody>
    </Table>
  );
}
