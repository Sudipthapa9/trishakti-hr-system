import { ApplicationStageControl } from "../candidates/application-stage-control";
import { useSearchParams } from "react-router-dom";
import { FormField } from "@/components/shared/forms/form-field";
import { NativeSelect } from "@/components/ui/native-select";
import { FilterToolbar } from "@/components/shared/forms/filter-toolbar";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ScanSearch } from "lucide-react";
import { PageHeader } from "@/components/Layout/page-header";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/data/workspace-context";
import { hrRequest } from "@/data/hr-api";
import {
  downloadApplicationResume,
  type ApplicationRecord,
} from "@/data/applications-api";
import { usePrivateDownload } from "@/hooks/use-private-download";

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
  const files = usePrivateDownload();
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
    files.clearError();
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
                files.clearError();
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
      {(error || jobsError || files.error) && (
        <p role="alert" className="text-destructive">
          {error || jobsError || files.error}
        </p>
      )}
      {loadingSaved && <p role="status">Loading saved screening results…</p>}
      {results && !loadingSaved && (
        <section className="rounded-xl border bg-card p-5">
          <h2 role="status" className="mb-3 text-lg font-semibold">
            {results.totalApplications === 0
              ? "No applications for this job"
              : results.ranked.length +
                " scored · " +
                results.manual.length +
                " need manual review · " +
                results.notScored.length + " not screened"}
          </h2>
          <p className="mb-3 text-sm text-muted-foreground">
            {selectedJob?.title || "Selected job"} · {results.totalApplications} applications for this job.
            Scores are saved per application and appear in Applications and Pipeline.
          </p>
          {[...results.ranked, ...results.manual, ...results.notScored].map((row) => (
            <article
              key={row.id}
              className="flex flex-wrap items-center gap-4 border-t py-4"
            >
              <Link
                className="min-w-36 flex-1 font-semibold text-primary hover:underline"
                to={`/recruitment?job=${encodeURIComponent(jobId)}&application=${encodeURIComponent(row.id)}`}
              >
                {row.fullName}
              </Link>
              {"score" in row && typeof row.score === "number" ? (
                <div className="flex items-center gap-3">
                  <progress
                    aria-label="CV text similarity to this job"
                    className="w-24 accent-primary"
                    value={row.score}
                    max={1}
                  />
                  <span className="tabular-nums">
                    {(row.score * 100).toFixed(1)}% CV text match
                    {row.screeningStale && <small className="block text-muted-foreground">Outdated · run again</small>}
                  </span>
                </div>
              ) : (
                <span className="text-sm text-muted-foreground">
                  {"reason" in row ? row.reason : "Review CV manually"}
                </span>
              )}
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
                  variant="outline"
                  disabled={!!files.downloadId}
                  onClick={() =>
                    files.download(row.id, async (signal) => ({
                      blob: await downloadApplicationResume(row.id, signal),
                      name: row.resumeName || "resume",
                    }))
                  }
                >
                  Download CV
                </Button>
              )}
            </article>
          ))}
          <Link
            className="mt-3 inline-block text-primary underline"
            to={"/recruitment?" + params}
          >
            Review applications
          </Link>
        </section>
      )}
    </div>
  );
}
