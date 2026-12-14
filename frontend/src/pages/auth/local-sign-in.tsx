import { useEffect, useState, type FormEvent } from "react";
import keycloak from "@/keycloak";
import { authRequest } from "@/auth/session";
import { useAuth } from "@/auth/auth-context";
import { Button } from "@/components/ui/button";

const activating = new URLSearchParams(location.search).has("activate");
let initialization: Promise<boolean> | undefined;
const field = "mt-2 block w-full rounded-lg border border-current/25 bg-transparent px-4 py-3 text-base focus:outline-2 focus:outline-[var(--color-action-primary)]";

export function LocalSignIn() {
  const { refreshAccess } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [account, setAccount] = useState("");
  const activated = new URLSearchParams(location.search).has("activated");
  useEffect(() => {
    if (!activating) return;
    initialization ??= keycloak.init({
      pkceMethod: "S256", checkLoginIframe: false,
      redirectUri: location.origin + "/?activate=1",
    });
    void initialization.then(async (signedIn) => {
      if (!signedIn) return keycloak.login({ prompt: "login", maxAge: 0 });
      setAccount(keycloak.tokenParsed?.preferred_username ?? "");
    })
      .catch(() => setError("Account verification failed. Return to sign-in and try again."));
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = form.get("password");
    setBusy(true);
    setError("");
    try {
      if (activating) {
        if (password !== form.get("confirm")) return setError("Passwords do not match.");
        const result = await authRequest("activate", { password }, keycloak.token);
        if (result.status === 409) return setError("This account is already registered. Sign in or contact HR.");
        if (!result.ok) return setError("Verification expired or failed. Sign out and verify your account again.");
        await keycloak.logout({ redirectUri: location.origin + "/?activated=1" });
      } else {
        const result = await authRequest("login", { username: form.get("username"), password });
        if (result.status === 429) return setError("Too many attempts. Try again in 15 minutes.");
        if (result.status === 401) return setError("Incorrect username or password.");
        if (!result.ok) throw new Error();
        await refreshAccess();
      }
    } catch {
      setError("Could not complete sign-in. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="space-y-5 text-sm" onSubmit={submit}>
      {activated && <p role="status">Your password is ready. Sign in with your existing username.</p>}
      {activating ? <p>{account ? "Set a password for " + account : "Verifying your account…"}</p> :
        <label className="block">Username
          <input className={field} name="username" autoComplete="username" required maxLength={320}/>
        </label>}
      <label className="block">{activating ? "New password (at least 12 characters)" : "Password"}
        <input className={field} name="password" type="password" required maxLength={256}
          minLength={activating ? 12 : undefined} autoComplete={activating ? "new-password" : "current-password"}/>
      </label>
      {activating && <label className="block">Confirm password
        <input className={field} name="confirm" type="password" required autoComplete="new-password"/>
      </label>}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <Button className="w-full" type="submit" disabled={busy || (activating && !account)}>
        {busy ? "Please wait…" : activating ? "Save password" : "Sign in"}
      </Button>
      {activating ? <a className="block text-center underline" href="/">Return to sign-in</a> :
        <>
          {import.meta.env.VITE_ALLOW_ACTIVATION !== "false" &&
            <a className="block text-center underline" href="/?activate=1">First time here? Verify your existing Keycloak account</a>}
          <p className="text-center text-xs">Contact HR for account access or password help.</p>
        </>}
    </form>
  );
}
