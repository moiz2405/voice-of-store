"use client";

import type { Severity } from "@/lib/types";

const ORDER: Severity[] = ["critical", "high", "medium", "low"];
const LABEL: Record<Severity, string> = { critical: "Critical", high: "High", medium: "Medium", low: "Low" };

export function SeverityPanel({ mix, total }: { mix: Record<Severity, number>; total: number }) {
  const sum = ORDER.reduce((s, k) => s + (mix[k] ?? 0), 0) || 1;
  return (
    <section className="card">
      <div className="card-head">
        <h3>How serious</h3>
        <span className="count">{total.toLocaleString()} records</span>
      </div>
      <p className="card-note">Policy floor and impact, whichever is higher.</p>

      <div className="mixbar" role="img" aria-label="Severity distribution">
        {ORDER.map((k) => (mix[k] ? <i key={k} className={k} style={{ width: `${(mix[k] / sum) * 100}%` }} /> : null))}
      </div>

      <div className="mixgrid">
        {ORDER.map((k) => (
          <div className="row" key={k}>
            <span className={`sw ${k}`} />
            <span className="name">{LABEL[k]}</span>
            <span className="val">{mix[k] ?? 0}</span>
            <span className="pct">{(((mix[k] ?? 0) / sum) * 100).toFixed(0)}%</span>
          </div>
        ))}
      </div>
    </section>
  );
}

