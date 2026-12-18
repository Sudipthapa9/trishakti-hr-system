import { useRecipientSearch } from "@/hooks/use-recipient-search";
import { useState } from "react";
import { Command } from "cmdk";
import { Popover } from "radix-ui";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataState } from "@/components/shared/feedback/data-state";
import { PaginationControls } from "@/components/shared/navigation/pagination-controls";
import type { Recipient } from "@/data/recipients-api";

type Props = {
  id: string;
  value?: Recipient | null;
  disabled?: boolean;
  purpose?: "offer" | "interview";
  onSelect: (recipient: Recipient) => void;
};

export function RecipientPicker({
  id,
  value,
  disabled,
  purpose,
  onSelect,
}: Props) {
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button
          type="button"
          variant="outline"
          id={id}
          disabled={disabled}
          className="w-full min-w-0 justify-between font-normal"
        >
          <span className="truncate">
            {value
              ? [value.fullName, value.jobTitle, value.email]
                  .filter(Boolean)
                  .join(" · ")
              : "Select an application"}
          </span>
          <ChevronsUpDown aria-hidden />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          aria-label="Choose an application"
          align="start"
          sideOffset={5}
          collisionPadding={12}
          className="z-50 w-[max(21rem,var(--radix-popover-trigger-width))] max-w-[calc(100vw-24px)] max-h-[var(--radix-popover-content-available-height)] overflow-auto rounded-xl border bg-white text-sm text-foreground shadow-lg"
        >
          <RecipientResults
            purpose={purpose}
            selectedId={value?.id}
            choose={(item) => {
              onSelect(item);
              setOpen(false);
            }}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function RecipientResults({
  selectedId,
  choose,
  purpose,
}: {
  purpose?: "offer" | "interview";
  selectedId?: string;
  choose: Props["onSelect"];
}) {
  const { query, page, result, error, search, goTo, reload } =
    useRecipientSearch(purpose);
  return (
    <>
      <Command shouldFilter={false} label="Applications">
        <div className="flex items-center gap-2 border-b px-3">
          <Search size={16} aria-hidden />
          <Command.Input
            className="h-11 min-w-0 flex-1 outline-none"
            maxLength={200}
            placeholder="Search name, email or job"
            value={query}
            onValueChange={search}
          />
        </div>
        <Command.List className="max-h-60 overflow-auto p-1">
          {result?.applications.map((item) => (
            <Command.Item
              key={item.id}
              value={item.id}
              onSelect={() => choose(item)}
              className="flex cursor-pointer items-center justify-between gap-2 rounded-md px-3 py-2 data-[selected=true]:bg-emerald-50"
            >
              <div className="min-w-0 break-words">
                <strong>{item.fullName}</strong> · {item.jobTitle}
                <div className="text-xs text-muted-foreground">
                  {item.email}
                </div>
              </div>
              {item.id === selectedId && <Check size={16} aria-hidden />}
            </Command.Item>
          ))}
        </Command.List>
      </Command>
      {error ? (
        <DataState kind="error" onRetry={reload}>
          {error}
        </DataState>
      ) : !result ? (
        <DataState kind="loading">Finding applicants…</DataState>
      ) : !result.applications.length ? (
        <DataState kind="empty">
          {result.hasMore
            ? "No eligible applications here. Try the next page."
            : purpose === "offer"
              ? "No eligible applications. Complete an interview first."
              : purpose === "interview"
                ? "No shortlisted applicants match."
                : "No matching applications."}
        </DataState>
      ) : null}
      {result && (page > 1 || result.hasMore) && (
        <PaginationControls
          className="justify-between border-t p-2"
          label="Applicant pages"
          previousDisabled={page === 1}
          nextDisabled={!result.hasMore}
          onNext={() => goTo(page + 1)}
          onPrevious={() => goTo(page - 1)}
        >
          Page {page}
        </PaginationControls>
      )}
    </>
  );
}
