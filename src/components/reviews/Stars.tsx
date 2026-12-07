/** Read-only star rating, e.g. ★★★★☆ 4.2 (12) */
export function Stars({ rating, count, size = "sm" }: { rating: number; count?: number; size?: "sm" | "lg" }) {
  const full = Math.round(rating);
  return (
    <span className={`inline-flex items-center gap-1 ${size === "lg" ? "text-lg" : "text-sm"}`} aria-label={`${rating} out of 5`}>
      <span className="tracking-tight text-amber-500" aria-hidden="true">
        {"★★★★★".slice(0, full)}
        <span className="text-cream-200">{"★★★★★".slice(full)}</span>
      </span>
      <span className="font-bold text-navy">{Number(rating).toFixed(1)}</span>
      {count != null && <span className="text-muted">({count})</span>}
    </span>
  );
}
