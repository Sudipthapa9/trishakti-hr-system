import { readData, ApiError } from "./api-response";
import { hrRequest } from "./hr-api";
import { workspaceFetch } from "@/auth/session";

export type OfferFields = {
  position: string;
  currency: string;
  annualSalary: string;
  signOnBonus: string;
  joiningDate: string;
  expiryDate: string;
  benefits: string;
};
export type OfferRecord = OfferFields & {
  id: string;
  applicationId: string;
  status: string;
  version: number;
  candidateName?: string;
  candidateEmail?: string;
  jobTitle?: string;
  createdAt: string;
  updatedAt: string;
  sendStatus: "NotSent" | "Sending" | "Accepted" | "Failed" | "Unknown";
  delivery: {
    id: string;
    status: string;
    lastError: string | null;
    providerMessageId: string | null;
  } | null;
  responseDate: string | null;
  responseNotes: string;
  responseAudit: {
    recordedBy: string;
    recordedName: string;
    recordedAt: string;
  } | null;
};
export type OfferRecipient = {
  id: string;
  fullName: string;
  email: string;
  jobTitle: string;
};

export class OfferRequestError extends Error {
  offer?: OfferRecord;
  constructor(message: string, offer?: OfferRecord) {
    super(message);
    this.offer = offer;
  }
}

async function request(path: string, options: RequestInit = {}) {
  const base = import.meta.env.VITE_API_URL || "http://localhost:4000";
  const response = await workspaceFetch(base.replace(/\/$/, "") + "/api/" + path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
    },
  });
  try {
    return await readData(response);
  } catch (error) {
    if (error instanceof ApiError && [409, 502].includes(error.status) && path.endsWith("/send")) {
      const saved = await hrRequest(path.slice(0, -5)).catch(() => null);
      throw new OfferRequestError(error.message, saved?.offer);
    }
    throw error;
  }
}

export async function sendOffer(
  id: string,
  expectedVersion: number,
): Promise<{ offer: OfferRecord }> {
  return request("offers/" + encodeURIComponent(id) + "/send", {
    method: "POST",
    body: JSON.stringify({ expectedVersion }),
  });
}

export type OfferOutcome = "Accepted" | "Declined" | "Withdrawn";

export async function recordOfferResponse(
  id: string,
  expectedVersion: number,
  outcome: OfferOutcome,
  responseDate: string,
  notes: string,
): Promise<{ offer: OfferRecord }> {
  return request("offers/" + encodeURIComponent(id) + "/response", {
    method: "POST",
    body: JSON.stringify({ expectedVersion, outcome, responseDate, notes }),
  });
}

export async function getOffer(
  id: string,
  signal: AbortSignal,
): Promise<{ offer: OfferRecord }> {
  return request("offers/" + encodeURIComponent(id), { signal });
}
export async function offerRecipients(
  page: number,
  signal: AbortSignal,
): Promise<{ applications: OfferRecipient[]; hasMore: boolean }> {
  return request("applications?page=" + page, { signal });
}
export async function saveOffer(
  fields: OfferFields,
  id: string,
  applicationId: string,
  version?: number,
): Promise<{ offer: OfferRecord }> {
  return version === undefined
    ? request("offers", {
        method: "POST",
        body: JSON.stringify({ ...fields, id, applicationId }),
      })
    : request("offers/" + encodeURIComponent(id), {
        method: "PATCH",
        body: JSON.stringify({ ...fields, expectedVersion: version }),
      });
}
