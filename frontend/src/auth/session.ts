import keycloak from "@/keycloak";

export const legacy = import.meta.env.VITE_AUTH_MODE !== "local";
const base = (import.meta.env.VITE_API_URL || "http://localhost:4000").replace(/\/$/, "");

export function authRequest(action: string, data?: object, token?: string) {
  return fetch(base + "/api/auth/" + action, {
    method: data ? "POST" : "GET",
    credentials: "include",
    headers: {
      "X-TSHR": "1",
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(data),
  });
}

export async function workspaceFetch(url: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers);
  if (legacy) {
    if (!keycloak.authenticated) throw new Error("Please sign in again.");
    await keycloak.updateToken(30);
    headers.set("Authorization", "Bearer " + keycloak.token);
  } else {
    headers.set("X-TSHR", "1");
  }
  const response = await fetch(url, {
    ...options, headers, credentials: legacy ? "omit" : "include",
  });
  if (!legacy && response.status === 401)
    window.dispatchEvent(new Event("tshr-expired"));
  return response;
}
