export function ScreeningScore({ score, screenedAt, stale }: {
  score: number | null;
  screenedAt: string | null;
  stale: boolean;
}) {
  return (
    <span title="Text similarity to this job, not a hiring decision. Review the CV before acting."
      className="inline-flex flex-col text-xs leading-5">
      <strong className="font-semibold text-foreground">
        {screenedAt && score !== null ? `${(score * 100).toFixed(1)}%` : screenedAt ? "Manual" : "—"}
      </strong>
      <span className="text-muted-foreground">
        {stale ? "Outdated" : screenedAt && score !== null ? "CV text match" : screenedAt ? "Review CV" : "Not screened"}
      </span>
    </span>
  );
}
