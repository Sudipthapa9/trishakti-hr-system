import type { ApplicationStage } from "./application-stages";

type Failure = {
  code: string;
  message: string;
  request_id: string;
  fields?: Record<string, string>;
  currentStage?: ApplicationStage;
};

export class ApiError extends Error {
  status: number;
  details: Failure;

  constructor(status: number, details: Failure) {
    const reference = status >= 500 ? " Reference " + details.request_id : "";
    super(details.message + reference);
    this.status = status;
    this.details = details;
  }
}

export async function readData(response: Response) {
  if (response.status === 204) return;
  const body = await response.json().catch(() => null);
  if (response.ok && body?.success === true) return body.data;
  if (!response.ok && body?.code?.startsWith?.("trishakti.") &&
      typeof body.message === "string" && /^srv-[a-f0-9]{32}$/.test(body.request_id))
    throw new ApiError(response.status, body);
  throw new Error("Could not complete the request. Please try again.");
}
