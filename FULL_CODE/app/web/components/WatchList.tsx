"use client";

import type { Emerging } from "@/lib/types";
import { flagContextParts } from "@/lib/format";
import { Check } from "./icons";
import { IssueLink } from "./IssueLink";

export function WatchList({
  emerging,
  onOpenQuote,
  title = "Emerging Issue Detection",
}: {
  emerging: Emerging[];
  onOpenQuote: (id: string) => void;
  title?: string;
}) {
  return (
    <section className="side-card">
      <div className="side-head">
        <h3>{title}</h3>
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
        emerging.map((e) => {
          const context = flagContextParts(e);
          return (
            <div className="watch-item" key={`${e.store_id}-${e.issue_type_id}`}>
              <div className="watch-top">
                <h4>
                  <IssueLink issueTypeId={e.issue_type_id} title={`Open feedback for ${e.issue_type}`}>
                    {e.issue_type}
                  </IssueLink>
                </h4>
                <span className="watch-flag-meta">
                  <span className="flag-pill">Flag</span>
                  <span className="conf">{(e.confidence * 100).toFixed(0)}%</span>
                </span>
              </div>
              <p className="watch-where">
                {e.store_name}
                {e.store_format ? ` · ${e.store_format}` : ""} · {e.owner_function}
              </p>
              {context.length > 0 && (
                <p className="watch-context">
                  {context.map((part) => (
                    <span key={part}>{part}</span>
                  ))}
                </p>
              )}
              <div className="meter" aria-hidden="true">
                <i style={{ width: `${Math.max(4, e.confidence * 100)}%` }} />
              </div>
              <details className="flag-ev">
                <summary>
                  Evidence · {e.evidence_feedback_ids.length} record{e.evidence_feedback_ids.length === 1 ? "" : "s"} ·
                  same store, week &amp; issue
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
          );
        })
      )}
    </section>
  );
}
