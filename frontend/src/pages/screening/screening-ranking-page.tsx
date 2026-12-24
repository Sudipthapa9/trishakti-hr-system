import { ApplicationStageControl } from "../applications/application-stage-control";
import { useSearchParams } from "react-router-dom";
import { FormField } from "@/components/shared/forms/form-field";
import { NativeSelect } from "@/components/ui/native-select";
import { FilterToolbar } from "@/components/shared/forms/filter-toolbar";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, FileText, ScanSearch } from "lucide-react";
import { PageHeader } from "@/components/Layout/page-header";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/data/workspace-context";
import { hrRequest } from "@/data/hr-api";
import {
  downloadApplicationResume,
  type ApplicationRecord,
} from "@/data/applications-api";
import { usePrivatePreview } from "@/hooks/use-private-preview";
import { PrivateDocumentPreview } from "@/components/shared/data-display/private-document-preview";

type Entry = Pick<
  ApplicationRecord,
  "stage" | "id" | "fullName" | "candidateId" | "resumeName" | "hasResume"
> & { screeningStale?: boolean };
type Results = {
  ranked: (Entry & { score: number })[];
  manual: (Entry & { reason: string })[];
  notScored: (Entry & { reason: string })[];
  totalApplications: number;
};

export function ScreeningRankingPage() {
  const { jobs, jobsLoading, jobsError } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const jobId = params.get("job") ?? "";
  const [results, setResults] = useState<Results | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadedJob, setLoadedJob] = useState("");
  const autoAttempted = useRef(new Set<string>());
  const current = useRef<AbortController | null>(null);
  const preview = usePrivatePreview();
  const selectedJob = jobs.find((job) => job.id === jobId);
  const loadingSaved = Boolean(jobId && loadedJob !== jobId);
  useEffect(() => () => current.current?.abort(), []);
  useEffect(() => {
    if (!jobId) return;
    const controller = new AbortController();
    void hrRequest("screening/" + encodeURIComponent(jobId), { signal: controller.signal })
      .then((data: Results) => {
        if (controller.signal.aborted) return;
        setResults(data);
        const needsScreening = data.notScored.length > 0 ||
          [...data.ranked, ...data.manual].some((row) => row.screeningStale);
        if (needsScreening && !autoAttempted.current.has(jobId)) {
          autoAttempted.current.add(jobId);
          setBusy(true);
          void hrRequest("screening/" + encodeURIComponent(jobId), { method: "POST" })
            .then((updated: Results) => { if (!controller.signal.aborted) setResults(updated); })
            .catch((cause: unknown) => {
              if (!controller.signal.aborted)
                setError(cause instanceof Error ? cause.message : "Automatic screening failed.");
            })
            .finally(() => { if (!controller.signal.aborted) setBusy(false); });
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : "Could not load saved scores.");
      })
      .finally(() => { if (!controller.signal.aborted) setLoadedJob(jobId); });
    return () => controller.abort();
  }, [jobId]);

  async function screen() {
    if (!jobId || busy || loadingSaved) return;
    const controller = new AbortController();
    current.current = controller;
    setBusy(true);
    setError("");
    try {
      const data = await hrRequest("screening/" + encodeURIComponent(jobId), {
        method: "POST",
        signal: controller.signal,
      });
      if (!controller.signal.aborted) setResults(data);
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(
          cause instanceof Error ? cause.message : "Could not screen CVs.",
        );
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        title="CV Screening"
        description="Compare CVs with one vacancy. Scores belong to each job application and help review; HR makes the decision."
      />
      <section className="rounded-xl border bg-card p-5">
        <FilterToolbar className="items-end gap-4">
          <FormField
            className="min-w-0 flex-1 basis-64"
            label="Vacancy"
            htmlFor="screening-job"
          >
            <NativeSelect
              id="screening-job"
              value={jobId}
              disabled={busy || jobsLoading}
              className="h-11 w-full"
              onChange={(event) => {
                setParams(
                  event.target.value ? { job: event.target.value } : {},
                  { replace: true },
                );
                setResults(null);
                setError("");
              }}
            >
              <option value="">
                {jobsLoading
                  ? "Loading jobs…"
                  : jobs.length
                    ? "Choose a job"
                    : "No jobs available"}
              </option>
              {jobs.map((job) => (
                <option key={job.id} value={job.id}>
                  {job.title} · {job.location} ({job.applicants})
                </option>
              ))}
            </NativeSelect>
          </FormField>
          <Button className="h-11" disabled={busy || loadingSaved || !jobId} onClick={screen}>
            <ScanSearch aria-hidden="true" />
            {busy ? "Processing CVs…" : loadingSaved ? "Loading scores…" : "Rescreen CVs"}
          </Button>
        </FilterToolbar>
        <p className="mt-4 text-sm text-muted-foreground">
          {selectedJob ? `${selectedJob.applicants} applications for this job. ` : ""}
          Screening starts automatically for missing or outdated scores. Only new Applied records
          move to Screening; later decisions stay as they are. Review each CV before acting.
        </p>
      </section>
      {(error || jobsError) && (
        <p role="alert" className="text-destructive">
          {error || jobsError}
        </p>
      )}
      {loadingSaved && <p role="status">Loading saved screening results…</p>}
      {results && !loadingSaved && (
        <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
          <div className="border-b bg-emerald-50/40 px-6 py-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-foreground">{selectedJob?.title || "Screening results"}</h2>
                <p role="status" className="mt-1 text-sm text-muted-foreground">
                  {results.ranked.length} scored · {results.manual.length} need review · {results.notScored.length} not screened
                </p>
              </div>
              <Link className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline" to={"/recruitment?" + params}>
                View applicants <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
          <div className="space-y-3 p-4 sm:p-5">
          {results.totalApplications === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No applications for this job yet.</p>}
          {[...results.ranked, ...results.manual, ...results.notScored].map((row, index) => (
            <article key={row.id} className="grid gap-4 rounded-xl border bg-white p-4 shadow-sm transition-colors hover:border-emerald-200 hover:bg-emerald-50/20 lg:grid-cols-[minmax(160px,1fr)_minmax(180px,240px)_minmax(250px,auto)] lg:items-center">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-xs font-bold tabular-nums text-primary">{String(index + 1).padStart(2, "0")}</span>
                <div className="min-w-0">
                  <Link className="block truncate font-semibold text-foreground hover:text-primary hover:underline" to={`/recruitment?job=${encodeURIComponent(jobId)}&application=${encodeURIComponent(row.id)}`}>
                    {row.fullName}
                  </Link>
                  <span className="text-xs text-muted-foreground">{row.stage === "Review" ? "Applied" : row.stage}</span>
                </div>
              </div>
              {"score" in row && typeof row.score === "number" ? (
                <div className="min-w-0">
                  <div className="mb-2 flex items-baseline justify-between gap-2">
                    <span className="text-xs font-medium text-muted-foreground">CV text match</span>
                    <strong className="text-lg font-semibold tabular-nums text-foreground">{(row.score * 100).toFixed(1)}%</strong>
                  </div>
                  <div role="progressbar" aria-label={`CV text match for ${row.fullName}`} aria-valuenow={Math.round(row.score * 100)} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-emerald-100">
                    <div className="h-full rounded-full bg-emerald-600" style={{ width: `${row.score * 100}%` }} />
                  </div>
                  {row.screeningStale && <small className="mt-1 block text-xs font-medium text-amber-700">Outdated score · rescreen recommended</small>}
                </div>
              ) : (
                <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  {"reason" in row ? row.reason : "Review CV manually"}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2 lg:justify-end">
              <ApplicationStageControl
                id={row.id}
                stage={row.stage}
                onSaved={(stage) =>
                  setResults(
                    (data) =>
                      data && {
                        ...data,
                        ranked: data.ranked.map((item) =>
                          item.id === row.id ? { ...item, stage } : item,
                        ),
                        manual: data.manual.map((item) =>
                          item.id === row.id ? { ...item, stage } : item,
                        ),
                        notScored: data.notScored.map((item) =>
                          item.id === row.id ? { ...item, stage } : item,
                        ),
                      },
                  )
                }
              />
              {row.hasResume && (
                <Button
                  variant="outline" size="sm"
                  onClick={() =>
                    void preview.open(row.resumeName || "resume.pdf", async (signal, text) => {
                      if (text) {
                        const result = await hrRequest("applications/" + encodeURIComponent(row.id) + "/resume?preview=text", { signal });
                        return result.text as string;
                      }
                      return downloadApplicationResume(row.id, signal);
                    })
                  }
                >
                  <FileText className="size-4" aria-hidden="true" /> View CV
                </Button>
              )}
              </div>
            </article>
          ))}
          </div>
        </section>
      )}
      <PrivateDocumentPreview {...preview} onClose={preview.close} />
    </div>
  );
}
