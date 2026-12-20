import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { readData, ApiError } from "@/data/api-response";
import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { useAuth } from "@/auth/auth-context";
import { authRequest } from "@/auth/session";
import { Button } from "@/components/ui/button";
import { BrandMark } from "./brand-mark";

const screens = {
  login: ["Sign in", "Sign in"],
  signup: ["Create account", "Create account"],
  forgot: ["Forgot password?", "Send reset link"],
  reset: ["Choose a new password", "Save password"],
};
type Mode = keyof typeof screens;
const field = "h-11 rounded-lg bg-white font-normal md:text-base";
const link =
  "font-semibold text-accent-foreground hover:underline focus-visible:underline";

function PasswordField({
  name,
  login,
}: {
  name: "password" | "confirm";
  login?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const label = name === "confirm" ? "Confirm password" : "Password";
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label htmlFor={name}>{label}</Label>
        {login && (
          <Link className={link} to="/forgot-password">
            Forgot password?
          </Link>
        )}
      </div>
      <div className="relative">
        <Input
          id={name}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={login ? "current-password" : "new-password"}
          minLength={login ? undefined : 8}
          maxLength={256}
          required
          className={field + " pr-12"}
        />
        <Button
          variant="ghost"
          size="icon"
          type="button"
          className="absolute inset-y-0 right-0 grid size-11 place-items-center rounded-lg text-slate-500 hover:text-teal-800"
          aria-label={(visible ? "Hide " : "Show ") + label.toLowerCase()}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </Button>
      </div>
      {!login && name === "password" && (
        <p className="text-xs font-normal text-slate-600">
          Use at least 8 characters.
        </p>
      )}
    </div>
  );
}

export function AuthLanding({ mode = "login" }: { mode?: Mode }) {
  const { authState, authError, refreshAccess } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [code] = useState(() =>
    mode === "reset" ? location.hash.slice(1) : "",
  );
  const [invalid, setInvalid] = useState(
    mode === "reset" && !/^[a-f0-9]{48}$/.test(code),
  );
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const login = mode === "login";
  const signup = mode === "signup";
  const forgot = mode === "forgot";
  const [title, action] = screens[mode];
  const returnTo = typeof location.state?.returnTo === "string" &&
    /^\/account-requests\/[a-f0-9-]{36}$/i.test(location.state.returnTo)
    ? location.state.returnTo : "/";

  useEffect(() => {
    if (mode === "reset" && location.hash)
      navigate(location.pathname, { replace: true });
  }, [location.hash, location.pathname, mode, navigate]);

  if (mode !== "reset" && authState === "signed-in")
    return <Navigate to={login ? returnTo : "/"} replace />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const password = data.get("password");
    if ((signup || mode === "reset") && password !== data.get("confirm"))
      return setError("Passwords do not match.");
    const username = String(data.get("username") ?? "").trim();
    const displayName = String(data.get("displayName") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    if (signup && (displayName.length < 2 || displayName.length > 100 ||
      !/^[\p{L}\p{M}]+(?: [\p{L}\p{M}]+)*$/u.test(displayName)))
      return setError("Enter a name with letters and spaces only (2-100 characters).");
    const payload = {
      login: { username, password },
      signup: { displayName, email, password },
      forgot: { email },
      reset: { code, password },
    };
    setBusy(true);
    setError("");
    try {
      const response = await authRequest(mode, payload[mode]);
      await readData(response);
      if (forgot) return setSent(true);
      if (login) return await refreshAccess();
      if (mode === "reset") await refreshAccess();
      navigate("/", {
        replace: true,
        state: { notice: signup ? "created" : "saved" },
      });
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.details.code === "trishakti.auth.invalid_reset_link")
          return setInvalid(true);
        return setError(error.message);
      }
      setError("Could not reach Trishakti HR. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-background px-4 py-8">
      <section className="w-full max-w-[420px] rounded-2xl border border-border bg-white px-6 py-8 text-sm shadow-[0_6px_30px_rgb(19_51_76/0.05)] sm:p-10">
        <div className="mb-7 flex items-center gap-3 text-lg font-bold tracking-tight">
          <BrandMark />
          Trishakti HR
        </div>
        <h1 className="mb-6 text-2xl font-bold tracking-tight">
          {invalid
            ? "Reset link unavailable"
            : sent
              ? "Check your email"
              : title}
        </h1>
        {invalid ? (
          <p role="alert">
            This link is invalid or expired.{" "}
            <Link className={link} to="/forgot-password">
              Request a new link
            </Link>
          </p>
        ) : sent ? (
          <p role="status" className="leading-6 text-slate-600">
            If the address matches an account, you’ll receive a reset link valid
            for 20 minutes. Check your spam folder too.
          </p>
        ) : (
          <form className="space-y-5 font-medium" onSubmit={submit}>
            {login && location.state?.notice === "created" && (
              <p role="status">
                Account request sent. You can sign in while approval is pending.
              </p>
            )}
            {login && location.state?.notice === "saved" && (
              <p role="status">
                Password updated. Sign in with your new password.
              </p>
            )}
            {forgot && (
              <p className="font-normal text-slate-600">
                Enter your account email to receive a password reset link.
              </p>
            )}
            {signup && (
              <p className="font-normal text-slate-600">
                Your HR account will need approval before workspace access.
              </p>
            )}
            {signup && (
              <Label className="block">
                Full name
                <Input
                  name="displayName"
                  autoComplete="name"
                  className={field + " mt-2"}
                  required
                  minLength={2}
                  maxLength={100}
                />
                <span className="mt-1 block text-xs font-normal text-slate-600">Letters and spaces only.</span>
              </Label>
            )}
            {login && (
              <Label className="block">
                Email or username
                <Input
                  name="username"
                  autoComplete="username"
                  className={field + " mt-2"}
                  required
                  minLength={1}
                  maxLength={320}
                />
              </Label>
            )}
            {(signup || forgot) && (
              <Label className="block">
                Email address
                <Input
                  type="email"
                  name="email"
                  autoComplete="email"
                  className={field + " mt-2"}
                  required
                  maxLength={254}
                />
              </Label>
            )}
            {!forgot && <PasswordField name="password" login={login} />}
            {(signup || mode === "reset") && <PasswordField name="confirm" />}
            {(error || authError) && (
              <p role="alert" className="text-red-700">
                {error || authError}
              </p>
            )}
            <Button
              type="submit"
              disabled={busy}
              className="h-11 w-full rounded-lg font-semibold"
            >
              {busy ? "Please wait…" : action}
            </Button>
          </form>
        )}
        <p className="mt-6 text-center text-slate-600">
          {login ? (
            <>
              New here?{" "}
              <Link to="/sign-up" className={link}>
                Create account
              </Link>
            </>
          ) : (
            <Link to="/" className={link}>
              Back to sign in
            </Link>
          )}
        </p>
      </section>
    </main>
  );
}
