import { Skeleton } from "@/components/ui/skeleton";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

export function DataState({
  kind,
  children,
  onRetry,
}: {
  kind: "loading" | "empty" | "error";
  children: ReactNode;
  onRetry?: () => void;
}) {
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className="grid gap-3 rounded-lg border border-dashed p-6 text-sm text-muted-foreground"
    >
      <p>{children}</p>
      {kind === "loading" && (
        <div aria-hidden="true" className="grid gap-2">
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-2/3" />
        </div>
      )}
      {onRetry && (
        <Button
          type="button"
          variant="outline"
          className="w-fit"
          onClick={onRetry}
        >
          Try again
        </Button>
      )}
    </div>
  );
}
