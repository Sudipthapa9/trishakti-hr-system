import { readData } from "./api-response";
import { workspaceFetch } from "@/auth/session";

// Shared authenticated requests for the remaining HR workspace modules.
export async function hrRequest(
  path: string,
  options: RequestInit = {},
  binary = false,
) {
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData))
    headers.set("Content-Type", "application/json");
  const response = await workspaceFetch(
    (import.meta.env.VITE_API_URL || "http://localhost:4000").replace(
      /\/$/,
      "",
    ) +
      "/api/" +
      path,
    { ...options, headers },
  );
  if (binary && response.ok) return response.blob();
  return readData(response);
}
