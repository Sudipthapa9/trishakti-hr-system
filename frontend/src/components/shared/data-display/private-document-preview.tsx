import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

export function PrivateDocumentPreview({
  preview,
  loading,
  error,
  onClose,
}: {
  preview: { name: string; url?: string; text?: string } | null;
  loading: boolean;
  error: string;
  onClose: () => void;
}) {
  return (
    <Sheet open={preview !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent className="gap-0" style={{ width: "min(92vw, 1000px)", maxWidth: "none" }}>
        <SheetHeader className="border-b pr-12">
          <SheetTitle className="break-words">{preview?.name || "Document"}</SheetTitle>
          <SheetDescription className="sr-only">Private document preview</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-auto p-4">
          {loading && <p role="status">Opening document…</p>}
          {error && <p role="alert" className="text-destructive">{error}</p>}
          {preview?.url && <iframe title={preview.name} src={preview.url} className="h-full min-h-[70vh] w-full rounded border" />}
          {preview?.text !== undefined && <pre className="whitespace-pre-wrap break-words rounded border bg-white p-5 font-sans text-sm leading-6">{preview.text || "No readable text found in this document."}</pre>}
        </div>
      </SheetContent>
    </Sheet>
  );
}
