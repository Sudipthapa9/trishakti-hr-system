import { useEffect, useRef, useState } from "react";

type Preview = { name: string; url?: string; text?: string };

export function usePrivatePreview() {
  const controller = useRef<AbortController | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => () => {
    controller.current?.abort();
    setPreview((current) => {
      if (current?.url) URL.revokeObjectURL(current.url);
      return null;
    });
  }, []);

  function close() {
    controller.current?.abort();
    controller.current = null;
    setPreview((current) => {
      if (current?.url) URL.revokeObjectURL(current.url);
      return null;
    });
    setLoading(false);
    setError("");
  }

  async function open(name: string, request: (signal: AbortSignal, text: boolean) => Promise<Blob | string>) {
    close();
    const current = new AbortController();
    controller.current = current;
    setPreview({ name });
    setLoading(true);
    try {
      const isDocx = /\.docx$/i.test(name);
      const result = await request(current.signal, isDocx);
      if (current.signal.aborted) return;
      setPreview(isDocx
        ? { name, text: String(result) }
        : { name, url: URL.createObjectURL(new Blob([result as Blob], { type: "application/pdf" })) });
    } catch (cause) {
      if (!current.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not preview the document.");
    } finally {
      if (!current.signal.aborted) setLoading(false);
    }
  }

  return { preview, loading, error, open, close };
}
