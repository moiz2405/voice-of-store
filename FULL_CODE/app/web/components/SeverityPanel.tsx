"use client";

import type { Severity } from "@/lib/types";

const ORDER: Severity[] = ["critical", "high", "medium", "low"];
const LABEL: Record<Severity, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};

export function SeverityPanel({ mix, total }: { mix: Record<Severity, number>; total: number }) {
  const sum = ORDER.reduce((s, k) => s + (mix[k] ?? 0), 0) || 1;
  return (
    <section className="rail-block">
      <div className="rail-head">
        <h2>Severity this week</h2>
        <span className="num">{total.toLocaleString()} records</span>
      </div>
      <p className="rail-note">Scored against each issue type&apos;s policy floor, then the higher of floor and impact.</p>

      <div className="snapbar" role="img" aria-label="Severity distribution">
        {ORDER.map((k) =>
          mix[k] ? <i key={k} className={k} style={{ width: `${(mix[k] / sum) * 100}%` }} /> : null
        )}
      </div>

      <div className="snaplegend">
        {ORDER.map((k) => (
          <div key={k} className="item">
            <span className={`sw ${k}`} />
            <span className="k">{LABEL[k]}</span>
            <span className="n num">{mix[k] ?? 0}</span>
            <span className="p num">{(((mix[k] ?? 0) / sum) * 100).toFixed(0)}%</span>
          </div>
        ))}
      </div>
    </section>
  );
}

