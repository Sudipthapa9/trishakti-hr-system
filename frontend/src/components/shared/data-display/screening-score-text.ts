export function screeningScoreText(score: number | null, screenedAt: string | null, stale: boolean) {
  if (!screenedAt) return "Not screened";
  if (score === null) return stale ? "Manual review · outdated" : "Manual review";
  return `${(score * 100).toFixed(1)}% CV text match${stale ? " · outdated" : ""}`;
}
