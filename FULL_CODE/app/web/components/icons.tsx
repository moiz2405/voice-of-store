"use client";

type P = { size?: number; className?: string };

const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: "0 0 16 16",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.4,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
});

export function ChevronDown({ size = 14 }: P) {
  return (
    <svg {...base(size)}>
      <path d="M3.5 6 8 10.5 12.5 6" />
    </svg>
  );
}

export function ChevronLeft({ size = 14 }: P) {
  return (
    <svg {...base(size)}>
      <path d="M9.5 3.5 5 8l4.5 4.5" />
    </svg>
  );
}

export function ChevronRight({ size = 14 }: P) {
  return (
    <svg {...base(size)}>
      <path d="M6.5 3.5 11 8l-4.5 4.5" />
    </svg>
  );
}

export function Printer({ size = 14 }: P) {
  return (
    <svg {...base(size)}>
      <path d="M4.5 6V2.5h7V6M4.5 12.5H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v4.5a1 1 0 0 1-1 1h-1.5" />
      <path d="M4.5 9.5h7v4h-7z" />
    </svg>
  );
}

export function LinkIcon({ size = 14 }: P) {
  return (
    <svg {...base(size)}>
      <path d="M6.5 9.5a2.5 2.5 0 0 0 3.5 0l1.8-1.8a2.5 2.5 0 0 0-3.5-3.5l-.7.7" />
      <path d="M9.5 6.5a2.5 2.5 0 0 0-3.5 0L4.2 8.3a2.5 2.5 0 0 0 3.5 3.5l.7-.7" />
    </svg>
  );
}

export function Close({ size = 14 }: P) {
  return (
    <svg {...base(size)}>
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
  );
}

export function Check({ size = 14 }: P) {
  return (
    <svg {...base(size)}>
      <path d="M3 8.5 6.2 12 13 4.5" />
    </svg>
  );
}

export function Info({ size = 14 }: P) {
  return (
    <svg {...base(size)}>
      <circle cx="8" cy="8" r="5.8" />
      <path d="M8 7.2v3.4M8 5.2v.1" />
    </svg>
  );
}

export function ArrowUpRight({ size = 12 }: P) {
  return (
    <svg {...base(size)}>
      <path d="M5 11 11 5M6.2 5H11v4.8" />
    </svg>
  );
}

export function OverviewIcon({ size = 16 }: P) {
  return (
    <svg {...base(size)}>
      <rect x="2.2" y="2.2" width="4.8" height="4.8" rx="1.2" />
      <rect x="9" y="2.2" width="4.8" height="4.8" rx="1.2" />
      <rect x="2.2" y="9" width="4.8" height="4.8" rx="1.2" />
      <rect x="9" y="9" width="4.8" height="4.8" rx="1.2" />
    </svg>
  );
}

export function IssuesIcon({ size = 16 }: P) {
  return (
    <svg {...base(size)}>
      <path d="M5.6 3.8h8.2M5.6 8h8.2M5.6 12.2h5.2" />
      <circle cx="2.6" cy="3.8" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="2.6" cy="8" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="2.6" cy="12.2" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function FeedbackIcon({ size = 16 }: P) {
  return (
    <svg {...base(size)}>
      <path d="M2.4 3.4h11.2v7.2H7.3l-3 2.4v-2.4H2.4z" />
      <path d="M5 6.1h6M5 8.2h4" />
    </svg>
  );
}

export function DepartmentsIcon({ size = 16 }: P) {
  return (
    <svg {...base(size)}>
      <circle cx="6" cy="5.4" r="2.1" />
      <path d="M2.4 13.1c.3-2.2 1.7-3.4 3.6-3.4s3.3 1.2 3.6 3.4" />
      <circle cx="11.2" cy="6" r="1.5" />
      <path d="M10.3 9.8c1.6.1 2.8 1.1 3.2 3" />
    </svg>
  );
}

export function StoresIcon({ size = 16 }: P) {
  return (
    <svg {...base(size)}>
      <path d="M2.4 6.4 3.5 3h9l1.1 3.4" />
      <path d="M2.4 6.4a1.8 1.8 0 0 0 3.6 0 1.8 1.8 0 0 0 3.6 0 1.8 1.8 0 0 0 3.6 0" />
      <path d="M3.4 8.7V13h9.2V8.7" />
      <path d="M6.4 13V9.8h3.2V13" />
    </svg>
  );
}

export function WatchlistIcon({ size = 16 }: P) {
  return (
    <svg {...base(size)}>
      <path d="M1.8 8s2.3-4 6.2-4 6.2 4 6.2 4-2.3 4-6.2 4S1.8 8 1.8 8Z" />
      <circle cx="8" cy="8" r="1.8" />
    </svg>
  );
}

export function ActionIcon({ size = 16 }: P) {
  return (
    <svg {...base(size)}>
      <rect x="2.2" y="2.2" width="11.6" height="11.6" rx="2.6" />
      <path d="m5.2 8.2 1.9 1.9 3.7-3.9" />
    </svg>
  );
}

export function MapPinIcon({ size = 16 }: P) {
  return (
    <svg {...base(size)}>
      <path d="M8 14s4.2-3.4 4.2-7A4.2 4.2 0 0 0 3.8 7c0 3.6 4.2 7 4.2 7Z" />
      <circle cx="8" cy="7" r="1.5" />
    </svg>
  );
}

export function MenuIcon({ size = 16 }: P) {
  return (
    <svg {...base(size)}>
      <path d="M2.5 4.2h11M2.5 8h11M2.5 11.8h11" />
    </svg>
  );
}

export function StoreSearchIcon({ size = 16 }: P) {
  return (
    <svg {...base(size)}>
      <circle cx="7" cy="7" r="4" />
      <path d="M10 10l3.5 3.5" />
    </svg>
  );
}
