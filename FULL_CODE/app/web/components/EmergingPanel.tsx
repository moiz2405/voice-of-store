"use client";

import type { Emerging } from "@/lib/types";

export function EmergingPanel({
  emerging,
  onOpenQuote,
}: {
  emerging: Emerging[];
  onOpenQuote: (feedbackId: string) => void;
}) {
  return (
    <div className="card">
      <div className="card-head">
        <h3>Emerging this week</h3>
        <span className="chip">{emerging.length}</span>
      </div>
      <p className="empty" style={{ marginTop: 6 }}>
        Small in absolute volume, rising fast at one store. Each flag carries at least two records from that
        store and week.
      </p>
      {emerging.length === 0 && <p className="empty">Nothing met the escalation bar in this region.</p>}
      {emerging.map((e) => (
        <div className="flag" key={`${e.store_id}-${e.issue_type_id}`}>
          <div className="card-head">
            <h3 style={{ fontSize: 14 }}>{e.issue_type}</h3>
            <span className="chip">{(e.confidence * 100).toFixed(0)}%</span>
          </div>
          <div className="issue-meta">
            <span>{e.store_name}</span>
            <span>·</span>
            <span>{e.owner_function}</span>
          </div>
          <div className="bar">
            <i style={{ width: `${Math.max(4, e.confidence * 100)}%` }} />
          </div>
          <div className="evidence">
            {e.evidence_feedback_ids.map((id) => (
              <button key={id} onClick={() => onOpenQuote(id)}>
                {id}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
