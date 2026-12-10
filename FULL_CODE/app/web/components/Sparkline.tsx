"use client";

type Props = {
  data: number[];
  labels?: string[];
  width?: number;
  height?: number;
  tone?: "ink" | "up" | "down" | "muted";
  fill?: boolean;
  unit?: string;
};

const COLORS: Record<NonNullable<Props["tone"]>, string> = {
  ink: "#111110",
  up: "#b91c1c",
  down: "#15803d",
  muted: "#a8a29e",
};

/** Inline sparkline: no chart library, no layout jitter, prints cleanly. */
export function Sparkline({ data, labels, width = 88, height = 26, tone = "ink", fill = true, unit = "" }: Props) {
  if (!data || data.length === 0) return <svg width={width} height={height} aria-hidden="true" />;
  const pad = 2;
  const w = width - pad * 2;
  const h = height - pad * 2;
  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const span = max - min || 1;
  const step = data.length > 1 ? w / (data.length - 1) : 0;

  const pts = data.map((v, i) => {
    const x = pad + i * step;
    const y = pad + h - ((v - min) / span) * h;
    return [x, y] as const;
  });

  const line = pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)},${(pad + h).toFixed(1)} L${pts[0][0].toFixed(1)},${(pad + h).toFixed(1)} Z`;
  const color = COLORS[tone];
  const [lx, ly] = pts[pts.length - 1];

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Weekly trend">
      {fill && <path d={area} fill={color} opacity={0.06} />}
      <path d={line} fill="none" stroke={color} strokeWidth={1.25} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={lx} cy={ly} r={2} fill={color} />
      {pts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={5} fill="transparent">
          <title>{`${labels?.[i] ?? `week ${i + 1}`}: ${data[i]}${unit}`}</title>
        </circle>
      ))}
    </svg>
  );
}
