import { Fragment, useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/Layout/page-header";
import { DataState } from "@/components/shared/feedback/data-state";
import { PaginationControls } from "@/components/shared/navigation/pagination-controls";
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "@/components/ui/table";
import { hrRequest } from "@/data/hr-api";
import type { OfferRecord } from "@/data/offers-api";
import { HireButton } from "./hire-button";
import { OfferResponseForm } from "./offer-response-form";
export default function OffersPage() {
  const [status, setStatus] = useState("All"),
    [page, setPage] = useState(1),
    [attempt, retry] = useState(0);
  const [data, setData] = useState<{
    offers: OfferRecord[];
    hasMore: boolean;
  } | null>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState<{ applicationId: string; candidateName: string; jobTitle: string; decidedAt: string }[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  function change(n: number, filter = status) {
    setData(null);
    setError("");
    setPage(n);
    setStatus(filter);
    setExpanded(null);
    retry((x) => x + 1);
  }
  useEffect(() => {
    const c = new AbortController();
    void hrRequest(
      "offers?page=" + page + (status === "All" ? "" : "&status=" + status),
      { signal: c.signal },
    )
      .then((result) => {
        if (!c.signal.aborted) setData(result);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      });
    return () => c.abort();
  }, [page, status, attempt]);
  useEffect(() => {
    const controller = new AbortController();
    void hrRequest("offers/ready", { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setReady(result.ready); })
      .catch((cause) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not load candidates ready for offers."); });
    return () => controller.abort();
  }, [attempt]);
  return (
    <div className="page-stack min-w-0">
      <PageHeader
        title="Offers"
        description="Review saved offers, record candidate responses and confirm hires."
        action={
          <Button asChild>
            <Link to="/offers/new">Generate offer</Link>
          </Button>
        }
      />
      <section className="rounded-xl border bg-white p-5">
        <h2 className="text-lg font-semibold">Ready for offer</h2>
        <p className="mt-1 text-sm text-muted-foreground">Candidates marked Passed after a completed interview.</p>
        {ready.length ? <div className="mt-4 grid gap-2">
          {ready.map((person) => <div key={person.applicationId} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
            <div><strong>{person.candidateName}</strong><p className="text-sm text-muted-foreground">{person.jobTitle}</p></div>
            <Button size="sm" asChild><Link to={`/offers/new?application=${encodeURIComponent(person.applicationId)}`}>Generate offer</Link></Button>
          </div>)}
        </div> : <p className="mt-3 text-sm text-muted-foreground">No candidates are waiting for an offer.</p>}
      </section>
      <div className="flex flex-wrap gap-2">
        {["All", "Draft", "Sent", "Accepted", "Declined", "Withdrawn"].map(
          (item) => (
            <Button
              key={item}
              size="sm"
              aria-pressed={item === status}
              variant={item === status ? "default" : "outline"}
              onClick={() => change(1, item)}
            >
              {item === "Draft" ? "Saved" : item}
            </Button>
          ),
        )}
      </div>
      {error ? (
        <DataState kind="error" onRetry={() => change(page)}>
          {error}
        </DataState>
      ) : !data ? (
        <DataState kind="loading">Loading offers…</DataState>
      ) : !data.offers.length ? (
        <DataState kind="empty">No offers in this view.</DataState>
      ) : (
        <div className="min-w-0 rounded-xl border bg-white p-3">
          <Table>
            <TableHeader>
              <TableRow>
                {["Candidate", "Position", "Status", "Actions"].map((h) => (
                  <TableHead key={h}>{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.offers.map((o) => (
                <Fragment key={o.id}>
                <TableRow>
                  <TableCell>{o.candidateName}</TableCell>
                  <TableCell>{o.position}</TableCell>
                  <TableCell>{o.status === "Draft" ? "Saved" : o.status}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="outline" asChild>
                        <Link to={"/offers/" + o.id}>
                          {o.status === "Draft"
                              ? "Edit offer"
                              : "View offer"}
                        </Link>
                      </Button>
                      {o.status === "Sent" && o.sendStatus === "Accepted" && <Button disabled={recording} aria-expanded={expanded === o.id} onClick={() => setExpanded(expanded === o.id ? null : o.id)}>
                        {expanded === o.id ? "Close" : "Record response"}
                      </Button>}
                      {o.status === "Accepted" && <HireButton offer={o} />}
                    </div>
                  </TableCell>
                </TableRow>
                {expanded === o.id && o.status === "Sent" && o.sendStatus === "Accepted" && <TableRow className="bg-muted/30">
                  <TableCell colSpan={4} className="p-5">
                    <OfferResponseForm
                      offer={o}
                      onBusy={setRecording}
                      onRecorded={(record) => {
                        setData((current) => current && { ...current, offers: current.offers
                          .map((item) => item.id === record.id ? record : item)
                          .filter((item) => status === "All" || item.status === status) });
                        setExpanded(null);
                      }}
                    />
                  </TableCell>
                </TableRow>}
                </Fragment>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <PaginationControls
        previousDisabled={!data || page === 1}
        nextDisabled={!data?.hasMore}
        onPrevious={() => change(page - 1)}
        onNext={() => change(page + 1)}
      >
        Page {page}
      </PaginationControls>
    </div>
  );
}
