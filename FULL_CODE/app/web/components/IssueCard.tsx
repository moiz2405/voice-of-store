"use client";

import type { Issue } from "@/lib/types";

const TREND_GLYPH = { up: "▲", down: "▼", flat: "▬" } as const;

export function IssueCard({
  issue,
  rank,
  onOpenQuote,
}: {
  issue: Issue;
  rank: number;
  onOpenQuote: (feedbackId: string) => void;
}) {
  return (
    <article className="card">
      <div className="card-head">
        <h3>
          {rank}. {issue.issue_type}
        </h3>
        <span className={`sev ${issue.severity}`}>{issue.severity}</span>
      </div>

      <div className="issue-meta">
        <span className="mono">{issue.issue_type_id}</span>
        <span>·</span>
        <span>{issue.owner_function}</span>
        <span>·</span>
        <span>
          {issue.count} report{issue.count === 1 ? "" : "s"}
          {issue.distinct_texts && issue.distinct_texts < issue.count
            ? ` (${issue.distinct_texts} distinct texts)`
            : ""}{" "}
          this week
        </span>
        <span>·</span>
        <span className={`trend ${issue.trend}`}>
          {TREND_GLYPH[issue.trend]} {issue.trend_ratio.toFixed(2)}× vs last week
        </span>
        {issue.severity !== issue.policy_floor ? null : (
          <>
            <span>·</span>
            <span title="severity floor from the policy taxonomy">policy floor</span>
          </>
        )}
      </div>

      {issue.quotes.map((q) => (
        <button key={q.feedback_id} className="quote" onClick={() => onOpenQuote(q.feedback_id)}>
          “{q.text}”
          <span className="src">
            {q.channel.replace(/_/g, " ")} · {q.store_name || q.store_id || "store not named"} ·{" "}
            <span className="mono">{q.feedback_id}</span>
          </span>
        </button>
      ))}

      {issue.affected_stores.length > 0 && (
        <div className="stores">
          {issue.affected_stores.map((s) => (
            <span key={s.store_id} className="store-pill">
              <b>{s.store_name}</b> · {s.format.replace("Saffron ", "")} · {s.count}
            </span>
          ))}
        </div>
      )}
    </article>
  );
}
