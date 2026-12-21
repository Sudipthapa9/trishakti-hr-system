import { useState, useEffect } from "react";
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
export default function OffersPage() {
  const [status, setStatus] = useState("All"),
    [page, setPage] = useState(1),
    [attempt, retry] = useState(0);
  const [data, setData] = useState<{
    offers: OfferRecord[];
    hasMore: boolean;
  } | null>(null);
  const [error, setError] = useState("");
  function change(n: number, filter = status) {
    setData(null);
    setError("");
    setPage(n);
    setStatus(filter);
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
                <TableRow key={o.id}>
                  <TableCell>{o.candidateName}</TableCell>
                  <TableCell>{o.position}</TableCell>
                  <TableCell>{o.status === "Draft" ? "Saved" : o.status}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="outline" asChild>
                        <Link to={"/offers/" + o.id}>
                          {o.status === "Sent"
                            ? "Record response"
                            : o.status === "Draft"
                              ? "Edit offer"
                              : "View offer"}
                        </Link>
                      </Button>
                      {o.status === "Accepted" && <HireButton offer={o} />}
                    </div>
                  </TableCell>
                </TableRow>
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
