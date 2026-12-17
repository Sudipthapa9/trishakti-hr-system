import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
export function DetailHeader({
  to,
  label,
  className,
  children,
}: {
  to: string;
  label: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <>
      <Link
        to={to}
        className="inline-flex items-center gap-1.5 justify-self-start text-xs text-[var(--color-text-secondary)] hover:underline"
      >
        <ArrowLeft size={14} aria-hidden />
        {label}
      </Link>
      <header
        className={
          "flex flex-wrap items-center justify-between gap-4 " + className
        }
      >
        {children}
      </header>
    </>
  );
}
