"use client";

import type { Routing } from "@/lib/types";

export function RoutingPanel({ routing }: { routing: Routing[] }) {
  const total = routing.reduce((s, r) => s + r.count, 0) || 1;
  const max = Math.max(...routing.map((r) => r.count), 1);

  return (
    <section className="card">
      <div className="card-head">
        <h3>Workload by team</h3>
        <span className="count">{total.toLocaleString()} records</span>
      </div>
      <p className="card-note">Where this week&apos;s feedback routes.</p>
      <div className="bars">
        {routing.map((r) => (
          <div className="bar-row" key={r.owner_function}>
            <span className="who">{r.owner_function}</span>
            <span className="track">
              <i style={{ width: `${(r.count / max) * 100}%` }} />
            </span>
            <span className="n">{r.count}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

