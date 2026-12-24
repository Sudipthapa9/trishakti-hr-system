import { useSearchParams } from "react-router-dom";
import { DataState } from "@/components/shared/feedback/data-state";
import { RecipientPicker } from "@/components/shared/forms/recipient-picker";
import type { Recipient } from "@/data/recipients-api";
import { InterviewActions, type Interview } from "./interview-actions";
import { PageHeader } from "@/components/Layout/page-header";
import { StatusBadge } from "@/components/shared/data-display/status-badge";
import { FeedbackMessage } from "@/components/shared/feedback/feedback-message";
import { ConfirmAction } from "@/components/shared/feedback/confirm-action";
import { Label } from "@/components/ui/label";
import { PaginationControls } from "@/components/shared/navigation/pagination-controls";
import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { hrRequest } from "@/data/hr-api";
import { communicationRequest } from "@/data/communications-api";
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
  const [locationType, setLocationType] = useState<"online" | "physical">("online");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(!!requested);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmSend, setConfirmSend] = useState(false);
  const [pendingFields, setPendingFields] = useState<Record<string, unknown> | null>(null);
  const [earliestTime, setEarliestTime] = useState(() => localTime(new Date(Date.now() + 60000).toISOString()));
  const [selectedStart, setSelectedStart] = useState("");
  const busy = useRef(false);
  const createId = useRef(crypto.randomUUID());
  useEffect(() => {
    if (!showForm) return;
    const update = () => setEarliestTime(localTime(new Date(Date.now() + 60000).toISOString()));
    update();
    const timer = window.setInterval(update, 30000);
    return () => window.clearInterval(timer);
  }, [showForm]);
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
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    if (!editing && !applicant) {
      setError("Choose an application first.");
      return;
    }
    if (/\.invalid$/i.test((editing?.email ?? applicant?.email) || "")) {
      setError("This demo address cannot receive email. Choose an application with a real email address.");
      return;
    }
    const data = new FormData(event.currentTarget);
    const startInput = String(data.get("startsAt") || "");
    const endInput = String(data.get("endsAt") || "");
    if (!startInput || !endInput || startInput <= localTime(new Date().toISOString())) {
      setError("Choose a future interview start time in Nepal time.");
      return;
    }
    if (endInput <= startInput) {
      setError("The interview end time must be after the start time.");
      return;
    }
    const fields = {
      startsAt: new Date(startInput + ":00+05:45").toISOString(),
      endsAt: new Date(endInput + ":00+05:45").toISOString(),
      interviewer: data.get("interviewer"),
      meetingUrl: locationType === "online" ? data.get("meetingUrl") : "",
      location: locationType === "physical" ? data.get("location") : "",
      notes: data.get("notes"),
    };
    setError("");
    setPendingFields(fields);
    setConfirmSend(true);
  }
  async function sendNotification(record: Interview) {
    const notification = await hrRequest(`interviews/${record.id}/notification`, {
      method: "POST",
      body: JSON.stringify({ expectedVersion: record.version }),
    });
    const saved = await communicationRequest(`communications/${notification.messageId}`);
    await communicationRequest(`communications/${notification.messageId}/send`, {
      method: "POST",
      body: JSON.stringify({ expectedVersion: saved.message.version }),
    });
  }
  async function confirmScheduleAndSend() {
    if (!pendingFields || busy.current) return;
    busy.current = true;
    setSaving(true);
    setError("");
    let scheduled = false;
    try {
      const result = await hrRequest("interviews" + (editing ? "/" + editing.id : ""), {
        method: editing ? "PATCH" : "POST",
        body: JSON.stringify(
          editing
            ? { ...pendingFields, expectedVersion: editing.version }
            : {
                ...pendingFields,
                id: createId.current,
                applicationId: applicant?.id,
              },
        ),
      });
      scheduled = true;
      createId.current = crypto.randomUUID();
      setShowForm(false);
      setEditing(null);
      setLoading(true);
      setRevision((v) => v + 1);
      await sendNotification(result.interview);
      setNotice(editing ? "Interview rescheduled. Updated email submitted to Brevo; check Recent History for delivery." : "Interview scheduled. Email submitted to Brevo; check Recent History for delivery.");
    } catch (error) {
      setError(scheduled
        ? "Interview saved, but email delivery could not be confirmed. Check Recent History before sending anything again."
        : error instanceof Error ? error.message : "Could not save interview.");
    } finally {
      busy.current = false;
      setSaving(false);
      setPendingFields(null);
    }
  }
  async function action(record: Interview, action: string) {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      if (["Passed", "Rejected", "Another interview"].includes(action)) {
        const result = await hrRequest(`interviews/${record.id}/decision`, {
          method: "POST",
          body: JSON.stringify({ expectedVersion: record.version, decision: action }),
        });
        setLoading(true);
        setRevision((v) => v + 1);
        if (action === "Another interview") {
          setNotice("Interview decision saved. You can schedule another interview.");
        } else if (result.notification === "Accepted") {
          setNotice("Interview decision saved. Result email submitted to Brevo; check Recent History for delivery.");
        } else if (result.notification === "Skipped") {
          setNotice("Interview decision saved. This demo address cannot receive a result email.");
        } else {
          setError("Interview decision saved, but the result email was not submitted. Check Recent History before retrying.");
        }
      } else {
        const result = await hrRequest(`interviews/${record.id}/status`, {
          method: "POST",
          body: JSON.stringify({ expectedVersion: record.version, status: action }),
        });
        setLoading(true);
        setRevision((v) => v + 1);
        if (action === "Cancelled") {
          if (/\.invalid$/i.test(record.email)) {
            setNotice("Interview cancelled. This demo address cannot receive a cancellation email.");
          } else {
            try {
              await sendNotification(result.interview);
              setNotice("Interview cancelled. Cancellation email submitted to Brevo; check Recent History for delivery.");
            } catch {
              setError("Interview cancelled, but email delivery could not be confirmed. Check Recent History before sending anything again.");
            }
          }
        } else {
          setNotice("Interview completed. Open Decide to record the candidate result.");
        }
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
                  setLocationType("online");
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
        <ConfirmAction
          open={confirmSend}
          onOpenChange={setConfirmSend}
          title={editing ? "Save and send the updated interview?" : "Schedule and send this interview?"}
          description={<>The schedule will be saved and an interview email submitted to <strong>{editing?.email ?? applicant?.email}</strong>. Check the date, time, and recipient before sending.</>}
          action="Send"
          onConfirm={() => void confirmScheduleAndSend()}
        />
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
                ] as const
              ).map(([name, label, type, value]) => (
                <Label key={name}>
                  {label}
                  <Input
                    name={name}
                    type={type}
                    defaultValue={value}
                    min={type === "datetime-local" ? (name === "endsAt" && selectedStart > earliestTime ? selectedStart : earliestTime) : undefined}
                    onChange={name === "startsAt" ? (event) => setSelectedStart(event.target.value) : undefined}
                    required={["startsAt", "endsAt", "interviewer"].includes(
                      name,
                    )}
                    maxLength={500}
                  />
                </Label>
              ))}
              <Label htmlFor="interview-location-type">Interview type</Label>
              <NativeSelect id="interview-location-type" value={locationType} onChange={(event) => setLocationType(event.target.value as "online" | "physical")}>
                <option value="online">Online</option>
                <option value="physical">In person</option>
              </NativeSelect>
              {locationType === "online" ? <Label>
                HTTPS meeting link
                <Input key={`${editing?.id ?? "new"}-online`} name="meetingUrl" type="url" required maxLength={2000} defaultValue={editing?.meetingUrl || ""} placeholder="https://" />
              </Label> : <Label>
                Physical location
                <Input key={`${editing?.id ?? "new"}-physical`} name="location" required maxLength={500} defaultValue={editing?.location || ""} placeholder="Office or venue" />
              </Label>}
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
                  {saving ? "Sending…" : "Send"}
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
                      <TableHead>Status</TableHead>
                      <TableHead>Details</TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody>
                    {interviews.map((record) => (
                      <Fragment key={record.id}>
                      <TableRow>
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
                          {record.decision && <small>Decision: {record.decision}</small>}
                          {record.status === "Completed" && !record.decision && <small>Decision needed</small>}
                        </TableCell>
                        <TableCell>
                          <Button size="sm" variant="outline" aria-expanded={expanded === record.id} onClick={() => setExpanded(expanded === record.id ? null : record.id)}>
                            {expanded === record.id ? "Close" : record.status === "Completed" && !record.decision ? "Decide" : "View details"}
                          </Button>
                        </TableCell>
                      </TableRow>
                      {expanded === record.id && <TableRow className="interview-expanded-row">
                        <TableCell colSpan={6}>
                          <h3>Interview details · {record.candidateName}</h3>
                          <InterviewActions
                            record={record}
                            saving={saving}
                            action={action}
                            onEdit={() => {
                              setEditing(record);
                              setLocationType(record.meetingUrl ? "online" : "physical");
                              setShowForm(true);
                            }}
                          />
                        </TableCell>
                      </TableRow>}
                      </Fragment>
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
