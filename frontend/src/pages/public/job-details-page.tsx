import { readData } from "@/data/api-response";
import { FormField } from "@/components/shared/forms/form-field";
import { FileUploadField } from "@/components/shared/forms/file-upload-field";
import { FeedbackMessage } from "@/components/shared/feedback/feedback-message";
/**
 * Shows a published job, validates the selected CV file, and submits the application and CV to the backend.
 */
import { JobSummary, PublicShell } from "@/components/Layout/public-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FileUp, Send } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { usePublicJobs } from "./use-public-jobs";
import "./job-details-page.css";
// Shows a published job, validates the selected CV file, and submits the application and CV to the backend.
export function JobDetailsPage() {
  const { jobId } = useParams();
  const result = usePublicJobs();
  const job =
    result.status === "success"
      ? result.jobs.find((j) => j.id === jobId)
      : undefined;
  const navigate = useNavigate();
  // Keep fileName in component state; updates trigger a render.
  const [fileName, setFileName] = useState("");
  // Keep error in component state; updates trigger a render.
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const busy = useRef(false);
  const requestId = useRef<string | null>(null);
  // Preserve the request identifier on a network retry to prevent duplicate submissions.
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy.current || !jobId) return;
    const data = new FormData(e.currentTarget);
    const file = data.get("resume");
    if (
      !(file instanceof File) ||
      !file.size ||
      file.size > 10 * 1024 * 1024 ||
      !/[.](pdf|docx)$/i.test(file.name)
    ) {
      setError("Choose a PDF or DOCX file up to 10MB.");
      return;
    }
    busy.current = true;
    setIsSubmitting(true);
    setError("");
    requestId.current ??= crypto.randomUUID();
    data.set("jobId", jobId);
    data.set("requestId", requestId.current);
    try {
      const base = import.meta.env.VITE_API_URL || "http://localhost:4000";
      const response = await fetch(
        base.replace(/\/$/, "") + "/api/applications",
        {
          method: "POST",
          body: data,
        },
      );
      const body = await readData(response);
      navigate("/careers/" + jobId + "/application/confirmation", {
        state: { ...body.application, notification: body.notification },
      });
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Could not submit your application. Please try again.",
      );
    } finally {
      busy.current = false;
      setIsSubmitting(false);
    }
  }
  return (
    <div className="page-public-job-details-page">
      <PublicShell>
        {result.status === "loading" ? (
          <main className="public-job-unavailable" role="status">
            Loading job…
          </main>
        ) : result.status === "error" ? (
          <main className="public-job-unavailable" role="alert">
            Could not load this job.
          </main>
        ) : !job ? (
          <main className="public-job-unavailable">
            <h1>Position unavailable</h1>
            <p>This position is closed or no longer available.</p>
            <Button asChild>
              <Link to="/careers">Return to Job Board</Link>
            </Button>
          </main>
        ) : (
          <main className="public-job-layout">
            <div>
              {/* Page or panel heading and contextual actions. */}
              <header className="public-job-intro">
                <JobSummary job={job} />
                <h1>{job.title}</h1>
                <p>{job.department}</p>
                <p>{job.description ?? "No description provided."}</p>
                {job.closingDate && <p>Closing date: {job.closingDate}</p>}
                {job.responsibilities && (
                  <section className="public-job-section">
                    <h2>Responsibilities</h2>
                    <p className="whitespace-pre-line">
                      {job.responsibilities}
                    </p>
                  </section>
                )}
              </header>
            </div>
            {/* Supporting profile, navigation, or filter content beside the main panel. */}
            <aside className="public-application">
              <h2>Apply Now</h2>
              <p>Submit your application for the {job.title} position.</p>
              {/* Collect inputs; the submit handler controls validation and the resulting local action. */}
              <form
                onSubmit={submit}
                aria-busy={isSubmitting}
                onChange={() => {
                  requestId.current = null;
                }}
              >
                <fieldset disabled={isSubmitting} className="contents">
                  <FormField
                    htmlFor="fullName"
                    label={
                      <>
                        Full Name <span>*</span>
                      </>
                    }
                  >
                    <Input
                      name="fullName"
                      minLength={2}
                      maxLength={200}
                      pattern={"[\\p{L}\\p{M}][\\p{L}\\p{M} .'-]*"}
                      title="Use letters, spaces, apostrophes, periods or hyphens."
                      id="fullName"
                      autoComplete="name"
                      required
                    />
                  </FormField>
                  <FormField
                    htmlFor="email"
                    label={
                      <>
                        Email Address <span>*</span>
                      </>
                    }
                  >
                    <Input
                      type="email"
                      name="email"
                      maxLength={254}
                      id="email"
                      autoComplete="email"
                      required
                    />
                  </FormField>
                  <FormField
                    htmlFor="phone"
                    label={
                      <>
                        Phone Number <span>*</span>
                      </>
                    }
                  >
                    <Input
                      type="tel"
                      name="phone"
                      inputMode="numeric"
                      minLength={10}
                      maxLength={10}
                      pattern="[0-9]{10}"
                      title="Enter exactly 10 digits."
                      id="phone"
                      autoComplete="tel"
                      required
                    />
                    <small>Enter exactly 10 digits, without spaces or a country code.</small>
                  </FormField>
                  <FormField
                    htmlFor="resume"
                    label={
                      <>
                        Resume / CV <span>*</span>
                      </>
                    }
                  >
                    <Label className="public-resume-upload">
                      <FileUp size={24} />
                      <strong>{fileName || "Upload a file"}</strong>
                      <small>PDF or DOCX up to 10MB</small>
                      <FileUploadField
                        name="resume"
                        id="resume"
                        accept=".pdf,.docx"
                        required
                        aria-invalid={Boolean(error)}
                        aria-describedby={error ? "resume-error" : undefined}
                        onChange={(e) => {
                          setFileName(e.target.files?.[0]?.name ?? "");
                          setError("");
                        }}
                      />
                    </Label>
                  </FormField>
                  <FormField
                    htmlFor="cover-letter"
                    label={<>Cover Letter (Optional)</>}
                  >
                    <Textarea
                      name="coverLetter"
                      id="cover-letter"
                      maxLength={10000}
                    />
                  </FormField>
                  {error ? (
                    <FeedbackMessage id="resume-error" role="alert">
                      {error}
                    </FeedbackMessage>
                  ) : null}
                  <Button type="submit">
                    {isSubmitting ? "Submitting…" : "Submit Application"}
                    <Send size={14} />
                  </Button>
                </fieldset>
              </form>
            </aside>
          </main>
        )}
      </PublicShell>
    </div>
  );
}
