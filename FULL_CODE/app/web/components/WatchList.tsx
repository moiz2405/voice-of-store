"use client";

import type { Emerging } from "@/lib/types";
import { Check } from "./icons";

export function WatchList({
  emerging,
  onOpenQuote,
}: {
  emerging: Emerging[];
  onOpenQuote: (id: string) => void;
}) {
  return (
    <section className="side-card">
      <div className="side-head">
        <h3>Watchlist</h3>
        <span className="side-count">{emerging.length}</span>
      </div>

      {emerging.length === 0 ? (
        <p className="side-empty">
          <span className="ok">
            <Check />
          </span>
          Nothing at a single store is rising unusually this week.
        </p>
      ) : (
        emerging.map((e) => (
          <div className="watch-item" key={`${e.store_id}-${e.issue_type_id}`}>
            <div className="watch-top">
              <h4>{e.issue_type}</h4>
              <span className="conf">{(e.confidence * 100).toFixed(0)}%</span>
            </div>
            <p className="watch-where">
              {e.store_name} · {e.owner_function}
            </p>
            <div className="meter" aria-hidden="true">
              <i style={{ width: `${Math.max(4, e.confidence * 100)}%` }} />
            </div>
            <details className="flag-ev">
              <summary>
                Evidence · {e.evidence_feedback_ids.length} record{e.evidence_feedback_ids.length === 1 ? "" : "s"}
              </summary>
              <div className="chips">
                {e.evidence_feedback_ids.map((id) => (
                  <button key={id} className="chip" onClick={() => onOpenQuote(id)} title="Open the source record">
                    {id}
                  </button>
                ))}
              </div>
            </details>
          </div>
        ))
      )}
    </section>
  );
}
