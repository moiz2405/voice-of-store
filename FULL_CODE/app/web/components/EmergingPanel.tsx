"use client";

import type { Emerging } from "@/lib/types";

export function EmergingPanel({
  emerging,
  onOpenQuote,
}: {
  emerging: Emerging[];
  onOpenQuote: (id: string) => void;
}) {
  return (
    <section className="rail-block">
      <div className="rail-head">
        <h2>Emerging this week</h2>
        <span className="num">{emerging.length}</span>
      </div>
      <p className="rail-note">
        Small in absolute volume, rising fast at one store. Each flag cites at least two records from that store
        and week.
      </p>

      {emerging.length === 0 && <p className="empty">Nothing crossed the escalation bar in this region.</p>}

      {emerging.map((e) => (
        <div className="flag" key={`${e.store_id}-${e.issue_type_id}`}>
          <div className="flag-top">
            <h3>{e.issue_type}</h3>
            <span className="conf">{(e.confidence * 100).toFixed(0)}%</span>
          </div>
          <div className="where">
            {e.store_name} · {e.owner_function}
          </div>
          <div className="meter" aria-hidden="true">
            <i style={{ width: `${Math.max(3, e.confidence * 100)}%` }} />
          </div>
          <div className="evidence">
            {e.evidence_feedback_ids.map((id) => (
              <button key={id} onClick={() => onOpenQuote(id)} title="Open the source record">
                {id}
              </button>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
