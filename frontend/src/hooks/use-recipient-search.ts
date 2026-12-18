import { useEffect, useState } from "react";
import { searchRecipients, type Recipient } from "@/data/recipients-api";
export function useRecipientSearch(purpose?: "offer" | "interview") {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [revision, retry] = useState(0);
  const [result, setResult] = useState<{
    applications: Recipient[];
    hasMore: boolean;
  } | null>(null);
  const [error, setError] = useState("");
  function reset() {
    setError("");
    setResult(null);
  }
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(
      () => {
        void searchRecipients(query.trim(), page, controller.signal, purpose)
          .then((data) => {
            if (!controller.signal.aborted) setResult(data);
          })
          .catch((e) => {
            if (!controller.signal.aborted)
              setError(
                e instanceof Error ? e.message : "Could not load applicants.",
              );
          });
      },
      query ? 250 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, page, revision, purpose]);
  return {
    query,
    page,
    result,
    error,
    search: (text: string) => {
      reset();
      setPage(1);
      setQuery(text);
    },
    goTo: (value: number) => {
      reset();
      setPage(value);
    },
    reload: () => {
      reset();
      retry((n) => n + 1);
    },
  };
}
