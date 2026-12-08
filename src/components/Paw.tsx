/** A paw print (decorative). Colour comes from `currentColor`. */
export function Paw({ className = "", rotate = 0 }: { className?: string; rotate?: number }) {
  return (
    <svg viewBox="-14 -16 28 30" className={className} aria-hidden="true" style={{ transform: `rotate(${rotate}deg)` }} fill="currentColor">
      <ellipse cx="0" cy="7" rx="9" ry="7.5" />
      <circle cx="-9.5" cy="-4" r="3.8" />
      <circle cx="-3.4" cy="-10" r="3.8" />
      <circle cx="3.4" cy="-10" r="3.8" />
      <circle cx="9.5" cy="-4" r="3.8" />
    </svg>
  );
}

/** A little trail of paw prints walking across a section. */
export function PawTrail({ className = "" }: { className?: string }) {
  const steps = [
    { x: 0, y: 70, r: 60 },
    { x: 34, y: 40, r: 70 },
    { x: 78, y: 56, r: 60 },
    { x: 112, y: 22, r: 70 },
    { x: 156, y: 36, r: 60 },
  ];
  return (
    <div className={`pointer-events-none relative h-24 w-48 ${className}`} aria-hidden="true">
      {steps.map((s, i) => (
        <span key={i} className="absolute" style={{ left: s.x, top: s.y, opacity: 0.35 + i * 0.13 }}>
          <Paw className="h-6 w-6" rotate={s.r} />
        </span>
      ))}
    </div>
  );
}
