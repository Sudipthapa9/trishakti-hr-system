import { readData, ApiError } from "./api-response";
import { hrRequest } from "./hr-api";
import { workspaceFetch } from "@/auth/session";

export type MessageRecord = {
  id: string; applicationId: string; recipientEmail: string; recipientName: string;
  offerId?: string | null;
  interviewId?: string | null;
  deliveryEvent: string | null; deliveryEventAt: string | null; deliveryCheckedAt: string | null;
  subject: string; body: string;
  status: "Draft" | "Sending" | "Accepted" | "Failed" | "Unknown";
  version: number; providerMessageId: string | null; lastError: string | null;
  createdAt: string; updatedAt: string;
};

export class CommunicationError extends Error {
  record?: MessageRecord;
  constructor(message: string, record?: MessageRecord) {
    super(message);
    this.record = record;
  }
}

export async function communicationRequest(path: string, options: RequestInit = {}) {
  const base = import.meta.env.VITE_API_URL || "http://localhost:4000";
  const response = await workspaceFetch(base.replace(/\/$/, "") + "/api/" + path, {
    ...options,
    headers: { "Content-Type": "application/json" },
  });
  try {
    return await readData(response);
  } catch (error) {
    if (error instanceof ApiError && [409, 502].includes(error.status) && path.endsWith("/send")) {
      const saved = await hrRequest(path.slice(0, -5)).catch(() => null);
      const record = saved?.message as MessageRecord | undefined;
      const message = record?.status === "Failed" && record.lastError
        ? record.lastError
        : error.message;
      throw new CommunicationError(message, record);
    }
    throw error;
  }
}
