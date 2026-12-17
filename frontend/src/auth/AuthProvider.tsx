import { readData } from "@/data/api-response";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AuthContext } from "./auth-context";
import { hasWorkspaceAccess } from "./workspace-access";
import { authRequest } from "./session";

type Identity = { username: string; roles: string[] };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Identity | null>();
  const [error, setError] = useState<string | null>(null);
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++sequence.current;
    const response = await authRequest("session");
    if (!response.ok && response.status !== 401) throw new Error("Session unavailable");
    const identity = response.ok ? await readData(response) : null;
    if (request === sequence.current) {
      setUser(identity);
      setError(null);
    }
  }, []);
  useEffect(() => {
    function expired() {
      sequence.current++;
      setUser(null);
      setError("Your session ended. Please sign in again.");
    }
    function check() {
      void refresh().catch(() => {
        setUser(null);
        setError("Could not connect to the HR service. Try again.");
      });
    }
    check();
    const timer = window.setInterval(check, 60000);
    window.addEventListener("tshr-expired", expired);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("tshr-expired", expired);
    };
  }, [refresh]);

  async function logout() {
    try {
      const response = await authRequest("logout", {});
      if (!response.ok) throw new Error();
      sequence.current++;
      setUser(null);
      window.location.replace("/");
    } catch {
      window.alert("Sign-out failed. Check your connection and try again.");
    }
  }
  const roles = user?.roles ?? [];
  return (
    <AuthContext.Provider value={{
      authState: user === undefined ? "loading" : user ? "signed-in" : "signed-out",
      username: user?.username ?? "User", roles,
      roleLabel: roles.join(", ") || "Access pending",
      canAccessWorkspace: hasWorkspaceAccess(roles),
      authError: error, refreshAccess: refresh, logout,
    }}>
      {children}
    </AuthContext.Provider>
  );
}
