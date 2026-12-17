import { readData } from "@/data/api-response";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AuthContext } from "./auth-context";
import { hasWorkspaceAccess } from "./workspace-access";
import { authRequest } from "./session";

type Identity = { username: string; roles: string[]; expiresAt: string };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Identity | null>();
  const [error, setError] = useState<string | null>(null);
  const sequence = useRef(0);
  const initialCheck = useRef<Promise<void> | null>(null);
  const lastCheck = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++sequence.current;
    const response = await authRequest("session");
    if (!response.ok && response.status !== 401)
      throw new Error("Session unavailable");
    const identity = response.ok ? await readData(response) : null;
    if (request === sequence.current) {
      lastCheck.current = Date.now();
      setUser(identity);
      setError(null);
    }
  }, []);
  const expired = useCallback(() => {
    sequence.current++;
    setUser(null);
    setError("Your session ended. Please sign in again.");
  }, []);

  useEffect(() => {
    let active = true;
    // Strict Mode can replay the mount effect. Share the first request within this provider.
    initialCheck.current ??= refresh();
    void initialCheck.current.catch(() => {
      if (!active) return;
      setUser(null);
      setError("Could not connect to the HR service. Try again.");
    });
    window.addEventListener("tshr-expired", expired);
    return () => {
      active = false;
      window.removeEventListener("tshr-expired", expired);
    };
  }, [refresh, expired]);

  useEffect(() => {
    if (!user) return;
    const deadline = Date.parse(user.expiresAt);
    const timer = Number.isFinite(deadline)
      ? window.setTimeout(expired, Math.max(0, deadline - Date.now()))
      : undefined;
    function recheck() {
      if (document.hidden || Date.now() - lastCheck.current < 60000) return;
      lastCheck.current = Date.now();
      void refresh().catch(() => {
        setUser(null);
        setError("Could not verify your session. Please sign in again.");
      });
    }
    document.addEventListener("visibilitychange", recheck);
    window.addEventListener("focus", recheck);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", recheck);
      window.removeEventListener("focus", recheck);
    };
  }, [user, expired, refresh]);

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
    <AuthContext.Provider
      value={{
        authState:
          user === undefined ? "loading" : user ? "signed-in" : "signed-out",
        username: user?.username ?? "User",
        roles,
        roleLabel: roles.join(", ") || "Access pending",
        canAccessWorkspace: hasWorkspaceAccess(roles),
        authError: error,
        refreshAccess: refresh,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
