import { useEffect, useRef, type ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { useErrorLog } from "./error-log-context";

// Preserve each caller's live-region semantics and message text.
export function FeedbackMessage({
  role = "status",
  className,
  ...props
}: ComponentProps<"p">) {
  const addError = useErrorLog();
  const element = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const message = element.current?.textContent?.trim();
    if (role === "alert" && message && addError) addError(message);
  }, [role, props.children, addError]);
  return (
    <p
      ref={element}
      role={role}
      data-slot="feedback"
      className={cn(
        "rounded-md border px-3 py-2 text-sm",
        role === "alert" && addError
          ? "sr-only"
          : role === "alert"
            ? "border-destructive/20 bg-destructive/5 text-destructive"
            : "border-border bg-muted/30 text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}
