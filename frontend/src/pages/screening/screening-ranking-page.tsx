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
>;
type Results = {
  ranked: (Entry & { score: number })[];
  manual: (Entry & { reason: string })[];
};

export function ScreeningRankingPage() {
  const { jobs, jobsLoading, jobsError } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const jobId = params.get("job") ?? "";
  const [results, setResults] = useState<Results | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const current = useRef<AbortController | null>(null);
  const files = usePrivateDownload();
  useEffect(() => () => current.current?.abort(), []);

  async function screen() {
    if (!jobId || busy) return;
    const controller = new AbortController();
    current.current = controller;
    setBusy(true);
    setError("");
    setResults(null);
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
        description="Compare CV text with one vacancy. Successful screening moves new applications to Screening. HR decides whom to shortlist."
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
          <Button className="h-11" disabled={busy || !jobId} onClick={screen}>
            <ScanSearch aria-hidden="true" />
            {busy ? "Processing CVs…" : "Run screening"}
          </Button>
        </FilterToolbar>
        <p className="mt-4 text-sm text-muted-foreground">
          Scores show word overlap using TF-IDF and cosine similarity. Review
          the original CVs before deciding who to interview.
        </p>
      </section>
      {(error || jobsError || files.error) && (
        <p role="alert" className="text-destructive">
          {error || jobsError || files.error}
        </p>
      )}
      {results && (
        <section className="rounded-xl border bg-card p-5">
          <h2 role="status" className="mb-3 text-lg font-semibold">
            {results.ranked.length + results.manual.length === 0
              ? "No applications awaiting review or screening"
              : results.ranked.length +
                " scored · " +
                results.manual.length +
                " need manual review"}
          </h2>
          {[...results.ranked, ...results.manual].map((row) => (
            <article
              key={row.id}
              className="flex flex-wrap items-center gap-4 border-t py-4"
            >
              <Link
                className="min-w-36 flex-1 font-semibold text-primary hover:underline"
                to={"/candidates/" + row.candidateId}
              >
                {row.fullName}
              </Link>
              {"score" in row ? (
                <div className="flex items-center gap-3">
                  <progress
                    aria-label="Text similarity"
                    className="w-24 accent-primary"
                    value={row.score}
                    max={1}
                  />
                  <span className="tabular-nums">
                    {(row.score * 100).toFixed(1)}% match
                  </span>
                </div>
              ) : (
                <span className="text-sm text-muted-foreground">
                  {row.reason}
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
