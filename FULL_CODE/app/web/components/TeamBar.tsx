"use client";

import type { Routing } from "@/lib/types";

const RAMP = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];

/** One bar, four labels. Where this week's work lands. */
export function TeamBar({ routing }: { routing: Routing[] }) {
  const total = routing.reduce((s, r) => s + r.count, 0) || 1;
  const top = routing.slice(0, 3);
  const rest = routing.slice(3);
  const restTotal = rest.reduce((s, r) => s + r.count, 0);

  return (
    <section className="side-card">
      <div className="side-head">
        <h3>Where it lands</h3>
        <span className="side-count">{total.toLocaleString()} routed</span>
      </div>

      <div className="stack" role="img" aria-label="Share of records by owning team">
        {top.map((r, i) => (
          <i key={r.owner_function} style={{ width: `${(r.count / total) * 100}%`, background: RAMP[i] }} />
        ))}
        {restTotal > 0 && <i style={{ width: `${(restTotal / total) * 100}%`, background: RAMP[4] }} />}
      </div>

      <ul className="stack-legend">
        {top.map((r, i) => (
          <li key={r.owner_function}>
            <span className="sw" style={{ background: RAMP[i] }} />
            {r.owner_function}
            <b>{r.count}</b>
          </li>
        ))}
        {restTotal > 0 && (
          <li>
            <span className="sw" style={{ background: RAMP[4] }} />
            {rest.map((r) => r.owner_function).join(", ")}
            <b>{restTotal}</b>
          </li>
        )}
      </ul>
    </section>
  );
}

