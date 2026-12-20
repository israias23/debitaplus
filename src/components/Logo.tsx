export function LogoMark({ size = 56, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" className={className} aria-hidden>
      <defs>
        <linearGradient id="lg-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FF9A2E" />
          <stop offset="0.55" stopColor="#FF6A00" />
          <stop offset="1" stopColor="#E8380C" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="116" fill="url(#lg-bg)" />
      <g transform="translate(-14 12)">
        <path d="M150 166V366H236a100 100 0 0 0 0-200Z" fill="none" stroke="#fff" strokeWidth="58" strokeLinejoin="round" />
        <path d="M402 104v84M360 146h84" stroke="#fff" strokeWidth="30" strokeLinecap="round" />
      </g>
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={className}>
      <span className="font-extrabold tracking-tight">Débita</span>
      <span className="font-extrabold text-brand">+</span>
    </span>
  );
}
