import { hrRequest } from "@/data/hr-api";
import type { ApplicationStage } from "@/data/application-stages";
export type ApplicationRecord = {
  id: string;
  candidateId: string;
  jobId: string;
  fullName: string;
  email: string;
  phone: string;
  jobTitle: string;
  stage: ApplicationStage;
  coverLetter: string;
  createdAt: string;
  hasResume: boolean;
  resumeName: string | null;
  screeningScore: number | null;
  screenedAt: string | null;
  screeningStale: boolean;
};
export function requestApplications(
  filters: { page: number; jobId: string; stage: string; q: string; applicationId?: string },
  signal?: AbortSignal,
): Promise<{ applications: ApplicationRecord[]; hasMore: boolean }> {
  const query = new URLSearchParams({ page: String(filters.page) });
  for (const key of ["jobId", "stage", "q"] as const)
    if (filters[key]) query.set(key, filters[key]);
  if (filters.applicationId) query.set("applicationId", filters.applicationId);
  return hrRequest("applications?" + query.toString(), { signal });
}
export async function downloadApplicationResume(
  id: string,
  signal?: AbortSignal,
): Promise<Blob> {
  return hrRequest(
    "applications/" + encodeURIComponent(id) + "/resume",
    { signal },
    true,
  );
}
export function addInternalApplication(data: FormData): Promise<{
  application: { reference: string; candidateName: string; jobId: string };
  notification?: string;
}> {
  return hrRequest("applications/internal", { method: "POST", body: data });
}
