import { DataState } from "@/components/shared/feedback/data-state";
import { PaginationControls } from "@/components/shared/navigation/pagination-controls";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RotateCcw } from "lucide-react";
import type { MessageRecord } from "@/data/communications-api";
function relativeTime(value: string) {
  const minutes = Math.max(
    0,
    Math.floor((Date.now() - new Date(value).getTime()) / 60000),
  );
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / 1440)}d ago`;
}

export function MessageHistory({
  loading,
  loadError,
  messages,
  current,
  isSaving,
  open,
  historyPage,
  moreHistory,
  onPage,
  refresh,
  checkDelivery,
}: {
  loading: boolean;
  loadError: string | null;
  messages: MessageRecord[];
  current: MessageRecord | null;
  isSaving: boolean;
  open: (record: MessageRecord) => void;
  historyPage: number;
  moreHistory: boolean;
  onPage: (page: number) => void;
  refresh: () => void;
  checkDelivery: (record: MessageRecord) => void;
}) {
  return (
    <Card asChild className="gap-0 py-0 ring-0">
      <section className="communication-history rounded-lg border bg-white">
        <header className="communication-history-heading">
          <h2>Recent History</h2>
          <Button type="button" size="sm" variant="ghost" className="communication-history-refresh" aria-label="Refresh recent history" title="Refresh recent history" disabled={isSaving || loading} onClick={refresh}>
            <RotateCcw aria-hidden="true" /> Refresh
          </Button>
        </header>
        <div className="communication-history-content">
        {loading ? (
          <DataState kind="loading">Loading messages…</DataState>
        ) : loadError ? null : !messages.length ? (
          <DataState kind="empty">No messages saved yet.</DataState>
        ) : (
          messages.map((record) => (
            <article key={record.id} className="communication-history-item">
              <button
                type="button"
                className="communication-history-entry"
                disabled={isSaving}
                aria-pressed={current?.id === record.id}
                onClick={() => open(record)}
                title={record.subject + " / " + record.recipientEmail}
              >
                <span className="communication-history-top">
                  <strong>{record.recipientName}</strong>
                  <time
                    dateTime={record.updatedAt}
                    title={new Date(record.updatedAt).toLocaleString()}
                  >
                    {relativeTime(record.updatedAt)}
                  </time>
                </span>
                <span className="communication-history-subject">
                  {record.subject}
                </span>
                <span
                  className="communication-history-status"
                  data-status={record.deliveryEvent?.toLowerCase().includes("bounce") ? "Bounced" : record.status}
                >
                  {record.deliveryEvent ||
                    (record.status === "Accepted"
                      ? record.deliveryCheckedAt ? "No delivery event" : "Submitted"
                      : record.status === "Draft" ? "Saved" : record.status)}
                </span>
              </button>
              {record.status === "Accepted" && record.providerMessageId && (
                <Button type="button" size="sm" variant="ghost" className="communication-delivery-check" disabled={isSaving} onClick={() => checkDelivery(record)}>
                  <RotateCcw aria-hidden="true" /> Check delivery
                </Button>
              )}
            </article>
          ))
        )}
        <div className="communication-history-pagination">
          <PaginationControls
            label="Message history pages"
            previousLabel="Previous"
            nextLabel="Next"
            previousDisabled={loading || isSaving || historyPage === 1}
            nextDisabled={loading || isSaving || !!loadError || !moreHistory}
            onPrevious={() => onPage(historyPage - 1)}
            onNext={() => onPage(historyPage + 1)}
          >
            <span>Page {historyPage}</span>
          </PaginationControls>

        </div>
        </div>
      </section>
    </Card>
  );
}
