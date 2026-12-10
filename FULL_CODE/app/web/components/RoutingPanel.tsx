"use client";

import type { Routing } from "@/lib/types";

export function RoutingPanel({ routing }: { routing: Routing[] }) {
  const total = routing.reduce((s, r) => s + r.count, 0) || 1;
  const max = Math.max(...routing.map((r) => r.count), 1);

  return (
    <section className="rail-block">
      <div className="rail-head">
        <h2>Routed to functions</h2>
        <span className="num">{total.toLocaleString()}</span>
      </div>
      <p className="rail-note">Records with an owning function; praise, chatter and spam excluded.</p>
      <div className="routing">
        {routing.map((r) => (
          <div className="routing-row" key={r.owner_function}>
            <span className="who">{r.owner_function}</span>
            <span className="track">
              <i style={{ width: `${(r.count / max) * 100}%` }} />
            </span>
            <span className="routing-count num">{r.count}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

