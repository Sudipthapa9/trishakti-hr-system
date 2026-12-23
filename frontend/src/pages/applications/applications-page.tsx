import { useSearchParams } from "react-router-dom";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  FileText,
  Inbox,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { PageHeader } from "@/components/Layout/page-header";
import { DataState } from "@/components/shared/feedback/data-state";
import { FeedbackMessage } from "@/components/shared/feedback/feedback-message";
import { PaginationControls } from "@/components/shared/navigation/pagination-controls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { usePrivateDownload } from "@/hooks/use-private-download";
import { usePrivatePreview } from "@/hooks/use-private-preview";
import { PrivateDocumentPreview } from "@/components/shared/data-display/private-document-preview";
import { useWorkspace } from "@/data/workspace-context";
import { applicationStages } from "@/data/application-stages";
import {
  requestApplications,
  downloadApplicationResume,
  type ApplicationRecord,
} from "@/data/applications-api";
import { hrRequest } from "@/data/hr-api";
import { ApplicationsTable } from "./applications-table";
import { AddCandidateForm } from "./add-candidate-form";
import "./applications-page.css";

export function ApplicationsPage() {
  const { jobs, jobsLoading, jobsError } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState({
    page: 1,
    jobId: params.get("job") ?? "",
    stage: "",
    q: "",
    applicationId: params.get("application") ?? "",
    revision: 0,
  });
  const [search, setSearch] = useState("");
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [screeningStatus, setScreeningStatus] = useState("");
  const [screeningError, setScreeningError] = useState("");
  const autoScreenBusy = useRef(false);
  const autoScreenAttempted = useRef(new Set<string>());
  const {
    downloadId,
    error: downloadError,
    download: downloadFile,
    clearError: clearDownloadError,
  } = usePrivateDownload();
  const [selected, setSelected] = useState<ApplicationRecord | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [addJobId, setAddJobId] = useState("");
  const [adding, setAdding] = useState(false);
  const [addNotice, setAddNotice] = useState("");
  const [eligibilityTime, setEligibilityTime] = useState(Date.now);
  const documentPreview = usePrivatePreview();
  const filtered = Boolean(query.jobId || query.stage || query.q || query.applicationId);
  const openJobs = jobs.filter((job) => job.status === "Open" &&
    (!job.closingDate || Date.parse(job.closingDate + "T23:59:59.999+05:45") >= eligibilityTime));
  const addJob = openJobs.find((job) => job.id === addJobId);
  useEffect(() => () => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
  }, []);
  useEffect(() => {
    const timer = window.setInterval(() => setEligibilityTime(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const screenMissing = useCallback(async (records: ApplicationRecord[]) => {
    if (autoScreenBusy.current) return;
    const jobIds = [...new Set(records
      .filter((record) => !record.screenedAt || record.screeningStale)
      .map((record) => record.jobId))]
      .filter((id) => !autoScreenAttempted.current.has(id));
    if (!jobIds.length) return;
    autoScreenBusy.current = true;
    jobIds.forEach((id) => autoScreenAttempted.current.add(id));
    setScreeningError("");
    let failure = "";
    for (const [index, id] of jobIds.entries()) {
      setScreeningStatus(`Screening CVs for job ${index + 1} of ${jobIds.length}…`);
      try {
        await hrRequest("screening/" + encodeURIComponent(id), { method: "POST" });
      } catch (cause) {
        failure = cause instanceof Error ? cause.message : "Could not screen CVs.";
      }
    }
    autoScreenBusy.current = false;
    setScreeningStatus("");
    if (failure) setScreeningError(failure);
    setQuery((current) => ({ ...current, revision: current.revision + 1 }));
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    requestApplications(query, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setApplications(result.applications);
        setHasMore(result.hasMore);
        void screenMissing(result.applications);
        if (query.applicationId)
          setSelected(result.applications.find((row) => row.id === query.applicationId) ?? null);
        setError(null);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setError(
            error instanceof Error
              ? error.message
              : "Could not load applications.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [query, screenMissing]);
  function updateQuery(changes: Partial<typeof query>) {
    setIsLoading(true);
    setError(null);
    setSelected(null);
    clearDownloadError();
    if (changes.jobId !== undefined)
      setParams(changes.jobId ? { job: changes.jobId } : {}, { replace: true });
    setQuery((current) => ({
      ...current,
      ...changes,
      applicationId: changes.applicationId ??
        (changes.jobId !== undefined || changes.stage !== undefined || changes.q !== undefined
          ? "" : current.applicationId),
    }));
  }
  function clearFilters() {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    setSearch("");
    updateQuery({ page: 1, jobId: "", stage: "", q: "", applicationId: "" });
  }
  async function download(application: ApplicationRecord) {
    if (!application.hasResume) return;
    await downloadFile(application.id, async (signal) => ({
      blob: await downloadApplicationResume(application.id, signal),
      name: application.resumeName || "resume",
    }));
  }
  function preview(application: ApplicationRecord) {
    if (!application.hasResume) return;
    void documentPreview.open(application.resumeName || "resume.pdf", async (signal, text) => {
      if (text) {
        const result = await hrRequest("applications/" + encodeURIComponent(application.id) + "/resume?preview=text", { signal });
        return result.text as string;
      }
      return downloadApplicationResume(application.id, signal);
    });
  }
  function view(application: ApplicationRecord) {
    clearDownloadError();
    if (selected?.id === application.id) {
      setSelected(null);
      if (query.applicationId) {
        setParams(query.jobId ? { job: query.jobId } : {}, { replace: true });
        updateQuery({ applicationId: "", page: 1 });
      }
    } else {
      setSelected(application);
    }
  }
  return (
      <div className="page-applications page-stack">
        <PageHeader
          className="applications-heading"
          eyebrow="Recruitment workspace"
          title="Applicants"
          description="Review applications, CV text match scores, and submitted documents in one place."
          action={
            <>
              <Button
                variant="outline"
                size="sm"
                disabled={isLoading}
                onClick={() => updateQuery({ revision: query.revision + 1 })}
              >
                <RotateCcw aria-hidden="true" />
                Reload
              </Button>
              <Button size="sm" disabled={jobsLoading || Boolean(jobsError) || !openJobs.length || adding}
                aria-expanded={showAddForm} aria-controls="add-candidate-panel"
                onClick={() => {
                  setAddJobId(openJobs.some((job) => job.id === query.jobId) ? query.jobId : openJobs[0].id);
                  setShowAddForm((current) => !current);
                  setAddNotice("");
                }}>
                <Plus aria-hidden="true" /> Add candidate
              </Button>
            </>
          }
        />
        {addNotice && <FeedbackMessage role="status">{addNotice}</FeedbackMessage>}
        {showAddForm && <div className="application-add-candidate">
          <Label htmlFor="add-candidate-job">Job</Label>
          <NativeSelect id="add-candidate-job" value={addJobId} disabled={adding}
            onChange={(event) => setAddJobId(event.target.value)}>
            {openJobs.map((job) => <option key={job.id} value={job.id}>{job.title}</option>)}
          </NativeSelect>
          {addJob && <AddCandidateForm key={addJob.id} jobId={addJob.id} jobTitle={addJob.title}
            onBusyChange={setAdding} onCancel={() => setShowAddForm(false)}
            onCreated={(notification) => {
              setShowAddForm(false);
              setAddNotice(notification === "Accepted"
                ? "Candidate added. Acknowledgement email submitted to Brevo."
                : notification === "Skipped"
                  ? "Candidate added. Demo address: email skipped."
                  : "Candidate added. Check acknowledgement delivery in Communication History.");
              if (searchTimer.current) clearTimeout(searchTimer.current);
              setSearch("");
              updateQuery({ jobId: addJob.id, stage: "", q: "", page: 1, revision: query.revision + 1 });
            }} />}
        </div>}
        <div className="applications-filters">
          <div className="applications-search">
            <Label className="sr-only" htmlFor="applications-search">
              Search applicants or positions
            </Label>
            <Search aria-hidden="true" />
            <Input
              id="applications-search"
              value={search}
              onChange={(event) => {
                const value = event.target.value;
                setSearch(value);
                if (searchTimer.current) clearTimeout(searchTimer.current);
                searchTimer.current = setTimeout(() => {
                  updateQuery({ q: value.trim(), page: 1 });
                }, 300);
              }}
              placeholder="Search name, email or position..."
              maxLength={200}
            />
          </div>
          <div className="applications-filter-field">
            <Label htmlFor="applications-job">Job</Label>
            <NativeSelect
              id="applications-job"
              value={query.jobId}
              disabled={jobsLoading || Boolean(jobsError)}
              onChange={(event) =>
                updateQuery({ jobId: event.target.value, page: 1 })
              }
            >
              <option value="">All jobs</option>
              {jobs.map((job) => (
                <option key={job.id} value={job.id}>
                  {job.title}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="applications-filter-field">
            <Label htmlFor="applications-stage">Stage</Label>
            <NativeSelect
              id="applications-stage"
              value={query.stage}
              onChange={(event) =>
                updateQuery({ stage: event.target.value, page: 1 })
              }
            >
              <option value="">All stages</option>
              {applicationStages.filter((stage) => stage !== "Hired").map((stage) => (
                <option key={stage} value={stage}>
                  {stage === "Review" ? "Applied" : stage}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
        {jobsError && (
          <FeedbackMessage role="alert">
            Job filter unavailable: {jobsError}
          </FeedbackMessage>
        )}
        {downloadError && (
          <FeedbackMessage role="alert">{downloadError}</FeedbackMessage>
        )}
        {screeningStatus && <FeedbackMessage role="status">{screeningStatus}</FeedbackMessage>}
        {screeningError && (
          <div className="flex items-center gap-3">
            <FeedbackMessage role="alert">Automatic screening paused: {screeningError}</FeedbackMessage>
            <Button variant="outline" size="sm" onClick={() => {
              autoScreenAttempted.current.clear();
              void screenMissing(applications);
            }}>Retry screening</Button>
          </div>
        )}
        {downloadId && (
          <FeedbackMessage role="status">Downloading CV...</FeedbackMessage>
        )}
        <section className="applications-panel" aria-busy={isLoading}>
          <header>
            <div className="applications-panel-title">
              <span className="applications-panel-icon">
                <FileText aria-hidden="true" />
              </span>
              <div>
                <h2>Submitted Applications</h2>
                <p>Newest submissions first</p>
              </div>
            </div>
            <span className="applications-result-label">
              <SlidersHorizontal aria-hidden="true" />
              {isLoading
                ? "Loading..."
                : error
                  ? "Unavailable"
                  : `${applications.length} on this page`}
            </span>
          </header>
          {isLoading ? (
            <div className="applications-state">
              <DataState kind="loading">Loading applications...</DataState>
            </div>
          ) : error ? (
            <div className="applications-state">
              <DataState
                kind="error"
                onRetry={() => updateQuery({ revision: query.revision + 1 })}
              >
                {error}
              </DataState>
            </div>
          ) : !applications.length ? (
            <div className="applications-empty">
              <Inbox aria-hidden="true" />
              <h3>
                {filtered
                  ? "No matching applications"
                  : "No applications received yet"}
              </h3>
              <p>
                {filtered
                  ? "Try a different search, job or stage."
                  : "Applications will appear here when candidates apply to your open jobs."}
              </p>
              {filtered ? (
                <Button variant="outline" onClick={clearFilters}>
                  Clear Filters
                </Button>
              ) : (
                <Button asChild variant="outline">
                  <Link to="/jobs">View Jobs</Link>
                </Button>
              )}
            </div>
          ) : (
            <ApplicationsTable
              applications={applications}
              downloadId={downloadId}
              onDownload={(application) => void download(application)}
              onPreview={preview}
              onView={view}
              selectedId={selected?.id ?? null}
              onStageSaved={(application, stage) => {
                setApplications((rows) => rows.map((row) => row.id === application.id ? { ...row, stage } : row));
                setSelected((current) => current?.id === application.id ? { ...current, stage } : current);
              }}
            />
          )}
          <footer>
            <p>
              {!isLoading && !error && applications.length
                ? `Showing ${(query.page - 1) * 20 + 1} to ${(query.page - 1) * 20 + applications.length}`
                : "Application records"}
            </p>
            <PaginationControls
              label="Application pages"
              previousDisabled={isLoading || query.page === 1}
              nextDisabled={isLoading || Boolean(error) || !hasMore}
              onPrevious={() => updateQuery({ page: query.page - 1 })}
              onNext={() => updateQuery({ page: query.page + 1 })}
            >
              <span>Page {query.page}</span>
            </PaginationControls>
          </footer>
        </section>
        <p className="applications-privacy-note">
          CVs are private. Open an application to review its details and choose the next step.
        </p>
        <PrivateDocumentPreview {...documentPreview} onClose={documentPreview.close} />
      </div>
  );
}
