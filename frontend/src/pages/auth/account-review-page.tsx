import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/shared/feedback/confirm-action";
import { readData, ApiError } from "@/data/api-response";
import { authRequest } from "@/auth/session";
import { useAuth } from "@/auth/auth-context";

type Request = {
  subject: string;
  username: string;
  recovery_email: string;
  display_name: string;
  approval_status: "pending" | "approved" | "rejected";
};

export function AccountReviewPage() {
  const { id } = useParams();
  const { authState } = useAuth();
  const [request, setRequest] = useState<Request | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (authState !== "signed-in" || !id) return;
    let active = true;
    void authRequest(`account-requests/${id}`).then(readData).then((data) => {
      if (active) setRequest(data as Request);
    }).catch((cause) => {
      if (active) setError(cause instanceof ApiError ? cause.message : "Could not load this request.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [authState, id]);

  async function decide(decision: "approved" | "rejected") {
    if (!request || busy) return;
    setBusy(true);
    setError("");
    try {
      await readData(await authRequest(`account-requests/${id}/decision`, { decision }));
      setRequest({ ...request, approval_status: decision });
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Could not save this decision.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-background p-4">
      <section className="w-full max-w-lg space-y-5 rounded-2xl border bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-bold">Review account request</h1>
        {authState !== "signed-in" ? (
          <p>Sign in with the designated approver account to review this request.</p>
        ) : loading ? <p role="status">Loading request…</p> : request ? (
          <>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
              <dt>Name</dt><dd>{request.display_name}</dd>
              <dt>Username</dt><dd>{request.username}</dd>
              <dt>Email</dt><dd>{request.recovery_email}</dd>
              <dt>Account ID</dt><dd className="break-all">{request.subject}</dd>
              <dt>Status</dt><dd className="capitalize">{request.approval_status}</dd>
            </dl>
            {request.approval_status === "pending" && (
              <div className="flex gap-3">
                <ConfirmAction title="Approve HR account?" description={`Give ${request.display_name} HR workspace access and send an approval email.`} action="Approve" onConfirm={() => void decide("approved")}>
                  <Button disabled={busy}>Approve</Button>
                </ConfirmAction>
                <ConfirmAction title="Reject account request?" description={`Decline ${request.display_name}'s account request and send a rejection email.`} action="Reject" onConfirm={() => void decide("rejected")}>
                  <Button disabled={busy} variant="outline">Reject</Button>
                </ConfirmAction>
              </div>
            )}
          </>
        ) : null}
        {error && <p role="alert" className="text-red-700">{error}</p>}
        <Link className="underline" to="/" state={{ returnTo: `/account-requests/${id}` }}>
          {authState === "signed-in" ? "Back to workspace" : "Sign in to review"}
        </Link>
      </section>
    </main>
  );
}
