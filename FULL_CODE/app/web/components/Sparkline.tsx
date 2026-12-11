"use client";

type Props = {
  data: number[];
  labels?: string[];
  width?: number;
  height?: number;
  tone?: "ink" | "up" | "down" | "muted";
  unit?: string;
};

const COLORS: Record<NonNullable<Props["tone"]>, string> = {
  ink: "#16150f",
  up: "#b3261e",
  down: "#1f7a4d",
  muted: "#9a958c",
};

/**
 * Inline sparkline: no chart library, no layout jitter, prints cleanly.
 * The vertical scale is tight around the series (not zero-based) — these are
 * twelve-week *movements*, not proportions.
 */
export function Sparkline({ data, labels, width = 88, height = 26, tone = "ink", unit = "" }: Props) {
  if (!data || data.length === 0) return <svg width={width} height={height} aria-hidden="true" />;

  const pad = Math.max(3, Math.round(height * 0.14));
  const w = width - pad * 2;
  const h = height - pad * 2;

  const rawMax = Math.max(...data);
  const rawMin = Math.min(...data);
  const spread = rawMax - rawMin;
  const margin = spread > 0 ? spread * 0.18 : Math.max(1, Math.abs(rawMax) * 0.2);
  const hi = rawMax + margin;
  const lo = Math.max(0, rawMin - margin);
  const span = hi - lo || 1;
  const step = data.length > 1 ? w / (data.length - 1) : 0;

  const pts = data.map((v, i) => {
    const x = pad + i * step;
    const y = pad + h - ((v - lo) / span) * h;
    return [x, y] as const;
  });

  const line = pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const color = COLORS[tone];
  const [lx, ly] = pts[pts.length - 1];

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Weekly trend">
      <line
        x1={pad}
        y1={pad + h}
        x2={pad + w}
        y2={pad + h}
        stroke="#e6e3dd"
        strokeWidth={1}
        strokeDasharray="2 3"
      />
      <path d={line} fill="none" stroke={color} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={lx} cy={ly} r={2.1} fill={color} />
      {pts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={5} fill="transparent">
          <title>{`${labels?.[i] ?? `week ${i + 1}`}: ${data[i]}${unit}`}</title>
        </circle>
      ))}
    </svg>
  );
}
