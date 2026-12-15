"use client";

type Props = {
  data: number[];
  labels?: string[];
  width?: number;
  height?: number;
  tone?: "ink" | "up" | "down" | "muted";
  unit?: string;
  /** Render labelled x/y axes, gridlines and tick values (for larger charts). */
  showAxes?: boolean;
  yAxisLabel?: string;
};

const COLORS: Record<NonNullable<Props["tone"]>, string> = {
  ink: "var(--ink)",
  up: "var(--up)",
  down: "var(--down)",
  muted: "var(--muted)",
};

function niceStep(rough: number): number {
  if (!Number.isFinite(rough) || rough <= 0) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(rough)));
  const norm = rough / pow;
  let nice: number;
  if (norm <= 1) nice = 1;
  else if (norm <= 2) nice = 2;
  else if (norm <= 5) nice = 5;
  else nice = 10;
  // Counts are whole numbers; never produce fractional ticks.
  return Math.max(1, nice * pow);
}

/** Round the data range out to readable integer tick values. */
function niceScale(rawMin: number, rawMax: number, maxIntervals: number) {
  let min = Math.min(rawMin, rawMax);
  let max = Math.max(rawMin, rawMax);
  if (max - min < 1e-9) {
    if (max === 0) {
      min = 0;
      max = 1;
    } else {
      const pad = Math.max(1, Math.abs(max) * 0.2);
      min = Math.max(0, min - pad);
      max = max + pad;
    }
  }
  const step = niceStep((max - min) / Math.max(1, maxIntervals));
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step * 1e-6; v += step) ticks.push(Math.round(v));
  return { lo, hi, ticks };
}

function formatTick(value: number): string {
  return value.toLocaleString("en-US");
}

/**
 * Inline sparkline: no chart library, no layout jitter, prints cleanly.
 * The vertical scale is tight around the series (not zero-based) — these are
 * weekly *movements*, not proportions. Set `showAxes` on larger charts to
 * label both axes with readable values.
 */
export function Sparkline({
  data,
  labels,
  width = 88,
  height = 26,
  tone = "ink",
  unit = "",
  showAxes = false,
  yAxisLabel,
}: Props) {
  if (!data || data.length === 0) return <svg width={width} height={height} aria-hidden="true" />;

  const color = COLORS[tone];
  const n = data.length;
  const rawMax = Math.max(...data);
  const rawMin = Math.min(...data);
  const rangeText = `${formatTick(rawMin)}–${formatTick(rawMax)}${unit}`;
  const a11y = labels?.length
    ? `Weekly trend from ${labels[0]} to ${labels[labels.length - 1]}: range ${rangeText}, latest ${formatTick(data[n - 1])}${unit}.`
    : `Weekly trend: range ${rangeText}, latest ${formatTick(data[n - 1])}${unit}.`;

  if (!showAxes) {
    const pad = Math.max(3, Math.round(height * 0.14));
    const w = width - pad * 2;
    const h = height - pad * 2;

    const spread = rawMax - rawMin;
    const margin = spread > 0 ? spread * 0.18 : Math.max(1, Math.abs(rawMax) * 0.2);
    const hi = rawMax + margin;
    const lo = Math.max(0, rawMin - margin);
    const span = hi - lo || 1;
    const step = n > 1 ? w / (n - 1) : 0;

    const pts = data.map((v, i) => {
      const x = pad + i * step;
      const y = pad + h - ((v - lo) / span) * h;
      return [x, y] as const;
    });

    const line = pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
    const [lx, ly] = pts[pts.length - 1];

    return (
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={a11y}
      >
        <line
          x1={pad}
          y1={pad + h}
          x2={pad + w}
          y2={pad + h}
          stroke="var(--line)"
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

  const axisTitle = (yAxisLabel ?? unit).trim() || "Value";
  const topPad = 24;
  const bottomPad = 24;
  const rightPad = 12;
  const plotHeight = Math.max(16, height - topPad - bottomPad);
  const maxIntervals = Math.max(2, Math.min(4, Math.floor(plotHeight / 28)));
  const scale = niceScale(rawMin, rawMax, maxIntervals);
  const scaleSpan = scale.hi - scale.lo || 1;
  const tickLabels = scale.ticks.map(formatTick);
  const maxLabelChars = Math.max(...tickLabels.map((t) => t.length));
  const leftPad = Math.max(30, Math.ceil(maxLabelChars * 6.4) + 10);
  const plotWidth = Math.max(10, width - leftPad - rightPad);
  const baseY = height - bottomPad;

  const step = n > 1 ? plotWidth / (n - 1) : 0;
  const pts = data.map((v, i) => {
    const x = n > 1 ? leftPad + i * step : leftPad + plotWidth / 2;
    const y = baseY - ((v - scale.lo) / scaleSpan) * plotHeight;
    return [x, y] as const;
  });

  const line = pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area =
    n > 1
      ? `${line} L${pts[n - 1][0].toFixed(1)},${baseY.toFixed(1)} L${pts[0][0].toFixed(1)},${baseY.toFixed(1)} Z`
      : "";

  // Thin out x-axis labels when the chart is narrow so they never collide.
  const xTickIndices: number[] = [];
  if (n === 1) {
    xTickIndices.push(0);
  } else {
    const maxXLabels = Math.floor(plotWidth / 44) + 1;
    if (maxXLabels >= n) {
      for (let i = 0; i < n; i++) xTickIndices.push(i);
    } else {
      const count = Math.max(2, maxXLabels);
      const lastIdx = n - 1;
      const seen = new Set<number>();
      for (let k = 0; k < count; k++) {
        const idx = Math.round((k * lastIdx) / (count - 1));
        if (!seen.has(idx)) {
          seen.add(idx);
          xTickIndices.push(idx);
        }
      }
    }
  }

  const hitRadius = Math.max(7, Math.min(11, step / 2 || 8));

  return (
    <svg
      className="spark-axes"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={a11y}
    >
      <text className="spark-axis-title" x={0} y={10}>
        {axisTitle.toUpperCase()}
      </text>

      {area && <path d={area} fill={color} fillOpacity={0.07} />}

      {scale.ticks.map((tick) => {
        const y = baseY - ((tick - scale.lo) / scaleSpan) * plotHeight;
        return (
          <g key={`y-${tick}`}>
            <line className="spark-grid" x1={leftPad} y1={y} x2={leftPad + plotWidth} y2={y} />
            <line className="spark-tick" x1={leftPad - 4} y1={y} x2={leftPad} y2={y} />
            <text className="spark-axis-label" x={leftPad - 8} y={y + 3.5} textAnchor="end">
              {formatTick(tick)}
            </text>
          </g>
        );
      })}

      <line className="spark-axis-line" x1={leftPad} y1={baseY} x2={leftPad + plotWidth} y2={baseY} />

      {xTickIndices.map((idx) => {
        const [x] = pts[idx];
        const label = labels?.[idx] ?? `W${idx + 1}`;
        return (
          <g key={`x-${idx}`}>
            <line className="spark-tick" x1={x} y1={baseY} x2={x} y2={baseY + 4} />
            <text className="spark-axis-label" x={x} y={baseY + 16} textAnchor="middle">
              {label}
            </text>
          </g>
        );
      })}

      <path d={line} fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />

      {pts.map(([x, y], i) => (
        <circle
          key={`pt-${i}`}
          cx={x}
          cy={y}
          r={i === n - 1 ? 3 : 2.1}
          fill={i === n - 1 ? color : "var(--surface)"}
          stroke={color}
          strokeWidth={1.5}
        />
      ))}

      {pts.map(([x, y], i) => (
        <circle key={`hit-${i}`} cx={x} cy={y} r={hitRadius} fill="transparent">
          <title>{`${labels?.[i] ?? `week ${i + 1}`}: ${data[i]}${unit}`}</title>
        </circle>
      ))}
    </svg>
  );
}
