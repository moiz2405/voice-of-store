"use client";

import type { Emerging } from "@/lib/types";
import { Check } from "./icons";

export function EmergingPanel({
  emerging,
  onOpenQuote,
}: {
  emerging: Emerging[];
  onOpenQuote: (id: string) => void;
}) {
  return (
    <section className={`card ${emerging.length ? "watch" : ""}`}>
      <div className="card-head">
        <h3>Watchlist</h3>
        <span className="count">{emerging.length}</span>
      </div>
      <p className="card-note">
        Small problems rising fast at one store.
      </p>

      {emerging.length === 0 && (
        <div style={{ display: "flex", gap: 10, alignItems: "center", color: "var(--muted)", fontSize: 13 }}>
          <span className="ico" style={{ width: 26, height: 26, borderRadius: "50%", border: "1px solid var(--line-2)", display: "inline-flex", alignItems: "center", justifyContent: "center", color: "var(--down)" }}>
            <Check />
          </span>
          Nothing in this region is rising unusually this week.
        </div>
      )}

      {emerging.map((e) => (
        <div className="flag" key={`${e.store_id}-${e.issue_type_id}`}>
          <div className="flag-top">
            <h4>{e.issue_type}</h4>
            <span className="pct">{(e.confidence * 100).toFixed(0)}%</span>
          </div>
          <div className="where">
            {e.store_name} · {e.owner_function}
          </div>
          <div className="meter" aria-hidden="true">
            <i style={{ width: `${Math.max(4, e.confidence * 100)}%` }} />
          </div>
          <div className="chips">
            {e.evidence_feedback_ids.map((id) => (
              <button key={id} className="chip" onClick={() => onOpenQuote(id)} title="Open the source record">
                {id}
              </button>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}

