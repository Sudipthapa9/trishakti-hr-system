import { hrRequest } from "./hr-api";

export type Recipient = {
  id: string;
  stage?: string;
  fullName: string;
  email: string;
  jobTitle: string;
};

export function searchRecipients(
  query: string,
  page: number,
  signal: AbortSignal,
  purpose?: "offer" | "interview",
): Promise<{ applications: Recipient[]; hasMore: boolean }> {
  const params = new URLSearchParams({ page: String(page) });
  if (purpose) params.set("purpose", purpose);
  if (query) params.set("q", query);
  return hrRequest("applications?" + params, { signal });
}
