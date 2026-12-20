import { useCallback, useState, type ReactNode } from "react";
import { AlertCircle, X } from "lucide-react";
import { ErrorLogContext } from "./error-log-context";
import "./error-log.css";

type ErrorEntry = { id: number; message: string; time: string };
export function ErrorLogProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<ErrorEntry[]>([]);
  const [open, setOpen] = useState(false);
  const addError = useCallback((message: string) => {
    setEntries((current) => {
      if (current[0]?.message === message) return current;
      return [{ id: Date.now() + Math.random(), message, time: new Date().toLocaleTimeString() }, ...current].slice(0, 20);
    });
  }, []);

  return (
    <ErrorLogContext.Provider value={addError}>
      {children}
      {entries.length > 0 && (
        <div className="error-log-widget">
          {open && (
            <section className="error-log-popover" aria-label="Error log">
              <header>
                <strong>Error log</strong>
                <button type="button" aria-label="Close error log" onClick={() => setOpen(false)}><X size={16} /></button>
              </header>
              <div className="error-log-list">
                {entries.map((entry) => (
                  <p key={entry.id}><small>{entry.time}</small>{entry.message}</p>
                ))}
              </div>
              <button type="button" className="error-log-clear" onClick={() => { setEntries([]); setOpen(false); }}>Clear log</button>
            </section>
          )}
          <button type="button" className="error-log-trigger" aria-label={`Error log, ${entries.length} error${entries.length === 1 ? "" : "s"}`} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            <AlertCircle size={17} /> Error log <span>{entries.length}</span>
          </button>
        </div>
      )}
    </ErrorLogContext.Provider>
  );
}
