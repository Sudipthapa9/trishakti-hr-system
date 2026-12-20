import { useState, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/shared/feedback/confirm-action";
import { hrRequest } from "@/data/hr-api";
import type { OfferRecord } from "@/data/offers-api";
export function HireButton({ offer }: { offer: OfferRecord }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const lock = useRef(false);
  const navigate = useNavigate();
  if (offer.employeeId)
    return (
      <Button asChild>
        <Link to={"/employees/" + offer.employeeId}>View employee</Link>
      </Button>
    );
  async function hire() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await hrRequest("offers/" + offer.id + "/hire", {
        method: "POST",
        body: JSON.stringify({ expectedVersion: offer.version }),
      });
      navigate("/employees/" + result.employeeId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not confirm hire.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="grid gap-2">
      <ConfirmAction
        title="Confirm hire?"
        description={
          "Create an employee record for " +
          offer.candidateName +
          " as " +
          offer.position +
          " and mark this application Hired?"
        }
        action="Confirm hire"
        onConfirm={() => void hire()}
      >
        <Button type="button" disabled={busy}>
          Confirm hire
        </Button>
      </ConfirmAction>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
