import { readData, ApiError } from "./api-response";
import { workspaceFetch } from "@/auth/session";
import type { ApplicationStage } from "./application-stages";

type CandidateRecord = {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  createdAt: string;
  applicationCount: number;
};

type CandidateApplication = {
  id: string;
  jobId: string;
  jobTitle: string;
  jobStatus: string;
  stage: ApplicationStage;
  fullName: string;
  email: string;
  phone: string;
  coverLetter: string;
  createdAt: string;
  hasResume: boolean;
  screeningScore: number | null;
  screenedAt: string | null;
  screeningStale: boolean;
};

export type CandidateDetail = Omit<CandidateRecord, "applicationCount"> & {
  applications: CandidateApplication[];
};

export async function requestCandidate(
  id: string,
  signal: AbortSignal,
): Promise<{ candidate: CandidateDetail }> {
  return candidateRequest("/" + encodeURIComponent(id), signal);
}

async function candidateRequest(path: string, signal: AbortSignal) {
  const base = import.meta.env.VITE_API_URL || "http://localhost:4000";
  const response = await workspaceFetch(
    base.replace(/\/$/, "") + "/api/candidates" + path,
    { signal },
  );
  return readData(response);
}

export type CandidateProfile = Pick<
  CandidateRecord,
  "id" | "fullName" | "email" | "phone"
>;

export class ProfileConflictError extends Error {
  candidate: CandidateProfile;
  constructor(message: string, candidate: CandidateProfile) {
    super(message);
    this.candidate = candidate;
  }
}

export async function saveCandidateProfile(
  candidate: CandidateProfile,
  fullName: string,
  phone: string,
): Promise<{ candidate: CandidateProfile }> {
  const base = import.meta.env.VITE_API_URL || "http://localhost:4000";
  const response = await workspaceFetch(
    base.replace(/\/$/, "") +
      "/api/candidates/" +
      encodeURIComponent(candidate.id),
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        fullName,
        phone,
        expectedFullName: candidate.fullName,
        expectedPhone: candidate.phone,
      }),
    },
  );
  try {
    return await readData(response);
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      const saved = await candidateRequest("/" + encodeURIComponent(candidate.id), new AbortController().signal);
      throw new ProfileConflictError(error.message, saved.candidate);
    }
    throw error;
  }
}
