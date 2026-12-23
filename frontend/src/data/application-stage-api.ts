import { readData, ApiError } from "./api-response";
import { workspaceFetch } from "@/auth/session";
import type { ApplicationStage } from "./application-stages";

export class StageConflictError extends Error {
  currentStage: ApplicationStage;

  constructor(message: string, currentStage: ApplicationStage) {
    super(message);
    this.currentStage = currentStage;
  }
}

export async function saveApplicationStage(
  id: string,
  stage: ApplicationStage,
  expectedStage: ApplicationStage,
): Promise<{ application: { id: string; stage: ApplicationStage; updatedAt: string }; notification?: string }> {
  const base = import.meta.env.VITE_API_URL || "http://localhost:4000";
  const response = await workspaceFetch(base.replace(/\/$/, "") + "/api/applications/" + encodeURIComponent(id) + "/stage", {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ stage, expectedStage }),
  });
  try {
    return await readData(response);
  } catch (error) {
    if (error instanceof ApiError && error.status === 409 && error.details.currentStage)
      throw new StageConflictError(error.message, error.details.currentStage);
    throw error;
  }
}
