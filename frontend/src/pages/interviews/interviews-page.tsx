import { useSearchParams } from "react-router-dom";
import { DataState } from "@/components/shared/feedback/data-state";
import { RecipientPicker } from "@/components/shared/forms/recipient-picker";
import type { Recipient } from "@/data/recipients-api";
import { InterviewActions, type Interview } from "./interview-actions";
import { PageHeader } from "@/components/Layout/page-header";
import { StatusBadge } from "@/components/shared/data-display/status-badge";
import { FeedbackMessage } from "@/components/shared/feedback/feedback-message";
import { Label } from "@/components/ui/label";
import { PaginationControls } from "@/components/shared/navigation/pagination-controls";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { hrRequest } from "@/data/hr-api";
import "./interviews-page.css";
import { InterviewCalendar } from "./interview-calendar";
import { Plus, RotateCcw } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { Person } from "@/components/shared/data-display/person";
const localTime = (value: string) =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kathmandu",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(new Date(value))
    .replace(" ", "T");
const displayTime = (value: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kathmandu",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));

export function InterviewsPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const requested = params.get("application");
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [applicant, setApplicant] = useState<Recipient | null>(null);
  useEffect(() => {
    if (!requested) return;
    const controller = new AbortController();
    void hrRequest(
      "applications?purpose=interview&applicationId=" +
        encodeURIComponent(requested),
      { signal: controller.signal },
    )
      .then((result) => {
        if (
          !controller.signal.aborted &&
          result.applications[0]?.id === requested
        )
          setApplicant(result.applications[0]);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Select a shortlisted application.");
      });
    return () => controller.abort();
  }, [requested]);
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [date, setDate] = useState("");
  const [statuses, setStatuses] = useState([
    "Scheduled",
    "Completed",
    "Cancelled",
  ]);
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState<Interview | null>(null);
  const [showForm, setShowForm] = useState(!!requested);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const busy = useRef(false);
  const createId = useRef(crypto.randomUUID());
  useEffect(() => {
    const controller = new AbortController();
    void hrRequest(
      `interviews?page=${page}${date ? "&date=" + date : ""}&status=${statuses.join(",")}`,
      {
        signal: controller.signal,
      },
    )
      .then((schedule) => {
        if (!controller.signal.aborted) {
          setInterviews(schedule.interviews);
          setMore(schedule.hasMore);
          setLoadError("");
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) setLoadError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [page, date, revision, statuses]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    if (!editing && !applicant) {
      setError("Choose an application first.");
      return;
    }
    const data = new FormData(event.currentTarget);
    const fields = {
      startsAt: new Date(data.get("startsAt") + ":00+05:45").toISOString(),
      endsAt: new Date(data.get("endsAt") + ":00+05:45").toISOString(),
      interviewer: data.get("interviewer"),
      meetingUrl: data.get("meetingUrl"),
      location: data.get("location"),
      notes: data.get("notes"),
    };
    busy.current = true;
    setSaving(true);
    setError("");
    try {
      await hrRequest("interviews" + (editing ? "/" + editing.id : ""), {
        method: editing ? "PATCH" : "POST",
        body: JSON.stringify(
          editing
            ? { ...fields, expectedVersion: editing.version }
            : {
                ...fields,
                id: createId.current,
                applicationId: applicant?.id,
              },
        ),
      });
      createId.current = crypto.randomUUID();
      setShowForm(false);
      setEditing(null);
      setLoading(true);
      setRevision((v) => v + 1);
      setNotice(
        "Interview saved. Prepare a notification to inform the candidate.",
      );
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Could not save interview.",
      );
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }
  async function action(record: Interview, action: string) {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError("");
    try {
      const result = await hrRequest(
        `interviews/${record.id}/${action === "notification" ? action : "status"}`,
        {
          method: "POST",
          body: JSON.stringify({
            expectedVersion: record.version,
            ...(action === "notification" ? {} : { status: action }),
          }),
        },
      );
      if (action === "notification")
        navigate("/communication?message=" + result.messageId);
      else {
        setLoading(true);
        setRevision((v) => v + 1);
        setNotice(
          "Status saved. Cancellation notifications must be prepared and sent separately.",
        );
      }
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Could not update interview.",
      );
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }
  return (
    <div className="page-interviews-interviews-page">
      <div className="page-stack">
        <PageHeader
          className="page-heading"
          title={<>Interview Management</>}
          description={
            <>Manage and track candidate interviews across all positions.</>
          }
          action={
            <>
              <Button
                disabled={saving}
                onClick={() => {
                  setEditing(null);
                  setApplicant(null);
                  setShowForm(true);
                  createId.current = crypto.randomUUID();
                }}
              >
                <Plus aria-hidden="true" /> Schedule
              </Button>
            </>
          }
        />
        {error && <FeedbackMessage role="alert">{error}</FeedbackMessage>}
        {notice && <FeedbackMessage role="status">{notice}</FeedbackMessage>}
        {showForm && (
          <form
            key={editing?.id || "new"}
            className="interview-schedule"
            onSubmit={save}
          >
            <fieldset disabled={saving} className="grid gap-3">
              <h2>
                {editing ? "Edit / reschedule interview" : "New interview"}
              </h2>
              {!editing && (
                <>
                  <Label htmlFor="interview-application">Application</Label>
                  <RecipientPicker
                    id="interview-application"
                    purpose="interview"
                    value={applicant}
                    onSelect={setApplicant}
                  />
                </>
              )}
              {(
                [
                  [
                    "startsAt",
                    "Start (Nepal time)",
                    "datetime-local",
                    editing ? localTime(editing.startsAt) : "",
                  ],
                  [
                    "endsAt",
                    "End (Nepal time)",
                    "datetime-local",
                    editing ? localTime(editing.endsAt) : "",
                  ],
                  [
                    "interviewer",
                    "Interviewer",
                    "text",
                    editing?.interviewer || "",
                  ],
                  [
                    "meetingUrl",
                    "HTTPS meeting link",
                    "url",
                    editing?.meetingUrl || "",
                  ],
                  [
                    "location",
                    "Physical location",
                    "text",
                    editing?.location || "",
                  ],
                ] as const
              ).map(([name, label, type, value]) => (
                <Label key={name}>
                  {label}
                  <Input
                    name={name}
                    type={type}
                    defaultValue={value}
                    required={["startsAt", "endsAt", "interviewer"].includes(
                      name,
                    )}
                    maxLength={name === "meetingUrl" ? 2000 : 500}
                  />
                </Label>
              ))}
              <Label>
                Internal notes (not included in candidate notifications)
                <Textarea
                  name="notes"
                  defaultValue={editing?.notes}
                  maxLength={5000}
                />
              </Label>
              <div className="flex flex-wrap gap-3">
                <Button type="submit">
                  {saving ? "Saving…" : "Save schedule"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowForm(false)}
                >
                  Close
                </Button>
              </div>
            </fieldset>
          </form>
        )}
        <div className="interview-layout">
          <aside aria-label="Interview filters">
            <InterviewCalendar
              value={date}
              disabled={saving}
              onChange={(value) => {
                if (value === date && page === 1) return;
                setDate(value);
                setLoading(true);
                setPage(1);
              }}
            />
            <section className="interview-filters">
              <h2>Quick Filters</h2>
              {["Scheduled", "Completed", "Cancelled"].map((status) => (
                <label key={status}>
                  <input
                    type="checkbox"
                    checked={statuses.includes(status)}
                    disabled={saving}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setStatuses((current) =>
                        checked
                          ? [...current, status]
                          : current.filter((item) => item !== status),
                      );
                      setLoading(true);
                      setPage(1);
                    }}
                  />
                  {status}
                </label>
              ))}
            </section>
          </aside>
          <div className="interview-results">
            <div className="interview-results-toolbar">
              <h2>{date ? `Interviews / ${date}` : "All Interviews"}</h2>
              <Button
                variant="outline"
                size="sm"
                disabled={loading || saving}
                onClick={() => {
                  setLoading(true);
                  setRevision((value) => value + 1);
                }}
              >
                <RotateCcw aria-hidden="true" /> Reload
              </Button>
            </div>
            {loading ? (
              <DataState kind="loading">Loading interviews…</DataState>
            ) : loadError ? (
              <FeedbackMessage role="alert">
                Could not load interviews. Try Reload.
              </FeedbackMessage>
            ) : !interviews.length ? (
              <DataState kind="empty">
                {statuses.length
                  ? "No interviews match the selected filters."
                  : "Select a status to show interviews."}
              </DataState>
            ) : (
              <section className="interview-table">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Candidate</TableHead>
                      <TableHead>Position</TableHead>
                      <TableHead>Time</TableHead>
                      <TableHead>Interviewer</TableHead>
                      <TableHead>Status / Actions</TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody>
                    {interviews.map((record) => (
                      <TableRow key={record.id}>
                        <TableCell>
                          <Person
                            name={record.candidateName}
                            detail={record.email}
                          />
                        </TableCell>

                        <TableCell>{record.jobTitle}</TableCell>

                        <TableCell>
                          <p>{displayTime(record.startsAt)}</p>
                          <small>Until {displayTime(record.endsAt)}</small>
                        </TableCell>

                        <TableCell>{record.interviewer}</TableCell>

                        <TableCell>
                          <StatusBadge
                            domain="interview"
                            status={record.status}
                          />

                          <InterviewActions
                            record={record}
                            saving={saving}
                            action={action}
                            onEdit={() => {
                              setEditing(record);
                              setShowForm(true);
                            }}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </section>
            )}
            <div className="flex gap-3">
              <PaginationControls
                previousDisabled={loading || saving || page === 1}
                nextDisabled={loading || saving || Boolean(loadError) || !more}
                onPrevious={() => {
                  setLoading(true);
                  setPage((p) => p - 1);
                }}
                onNext={() => {
                  setLoading(true);
                  setPage((p) => p + 1);
                }}
              >
                <span>Page {page}</span>
              </PaginationControls>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
