export function PawIcon({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <circle cx="16" cy="16" r="16" fill="#7EC8A0" />
      <g fill="#1B3A4B">
        <ellipse cx="16" cy="20.5" rx="6" ry="5" />
        <ellipse cx="9.5" cy="13.5" rx="2.4" ry="3" />
        <ellipse cx="13.5" cy="9.5" rx="2.4" ry="3" />
        <ellipse cx="18.5" cy="9.5" rx="2.4" ry="3" />
        <ellipse cx="22.5" cy="13.5" rx="2.4" ry="3" />
      </g>
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-navy">
      <PawIcon />
      Fluffcy
    </span>
  );
}
