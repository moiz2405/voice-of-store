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

export function Alert({ size = 14 }: P) {
  return (
    <svg {...base(size)}>
      <path d="M8 2.8 14 13H2L8 2.8Z" />
      <path d="M8 6.5v3M8 11.4v.1" />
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
