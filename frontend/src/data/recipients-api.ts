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
): Promise<{ applications: Recipient[]; hasMore: boolean }> {
  const params = new URLSearchParams({ page: String(page) });
  if (query) params.set("q", query);
  return hrRequest("applications?" + params, { signal });
}
