import type { ReactNode } from "react";
import { FileText } from "lucide-react";

// File access and preview state stay in the caller.
export function DocumentRow({
  name,
  metadata,
  action,
  onOpen,
}: {
  name: string;
  metadata?: ReactNode;
  action: ReactNode;
  onOpen?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b py-3">
      <div className="flex min-w-0 items-center gap-3">
        <FileText
          aria-hidden="true"
          className="size-5 shrink-0 text-muted-foreground"
        />
        <div className="min-w-0">
          {onOpen ? <button type="button" className="break-words text-left text-sm font-medium text-primary underline underline-offset-2" onClick={onOpen}>{name}</button>
            : <p className="break-words text-sm font-medium">{name}</p>}
          {metadata && (
            <p className="text-xs text-muted-foreground">{metadata}</p>
          )}
        </div>
      </div>
      {action}
    </div>
  );
}
