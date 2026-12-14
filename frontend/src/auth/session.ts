const base = (import.meta.env.VITE_API_URL || "http://localhost:4000").replace(/\/$/, "");

export function authRequest(action: string, data?: object) {
  return fetch(base + "/api/auth/" + action, {
    method: data ? "POST" : "GET",
    credentials: "include",
    headers: {
      "X-TSHR": "1",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });
}

export async function workspaceFetch(url: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers);
  headers.set("X-TSHR", "1");
  const response = await fetch(url, {
    ...options, headers, credentials: "include",
  });
  if (response.status === 401)
    window.dispatchEvent(new Event("tshr-expired"));
  return response;
}
