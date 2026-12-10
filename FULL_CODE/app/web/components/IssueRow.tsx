"use client";

import type { Issue } from "@/lib/types";
import { Sparkline } from "./Sparkline";

const ORDER: Array<Issue["severity"]> = ["low", "medium", "high", "critical"];

const TREND: Record<Issue["trend"], string> = { up: "▲", down: "▼", flat: "–" };

function fmtPct(x: number) {
  return `${(x * 100).toFixed(1)}%`;
}

export function IssueRow({
  issue,
  rank,
  weekIndex,
  onOpenQuote,
}: {
  issue: Issue;
  rank: number;
  weekIndex: number;
  onOpenQuote: (id: string) => void;
}) {
  const mixTotal = ORDER.reduce((s, k) => s + (issue.severity_mix?.[k] ?? 0), 0);
  const prev = issue.count_prev_week;
  const delta = issue.count - prev;
  const labels = issue.history.map((_, i) => `W${weekIndex - (issue.history.length - 1 - i)}`);
  const [first, ...rest] = issue.quotes;

  const quote = (q: Issue["quotes"][number]) => (
    <button key={q.feedback_id} className="quote" onClick={() => onOpenQuote(q.feedback_id)}>
      “{q.text}”
      <span className="src">
        {q.channel.replace(/_/g, " ")}
        {q.store_name ? ` · ${q.store_name}` : ""} · <span className="mono">{q.feedback_id}</span>
      </span>
    </button>
  );

  return (
    <article className="issue">
      <div className="issue-top">
        <div className="rank">{String(rank).padStart(2, "0")}</div>

        <div className="issue-title">
          <h3>{issue.issue_type}</h3>
          <div className="issue-sub">
            <span className={`sev ${issue.severity}`}>{issue.severity}</span>
            <span className="dotsep">·</span>
            <span>{issue.owner_function}</span>
            <span className="dotsep">·</span>
            <span className="mono">{issue.issue_type_id}</span>
            <span className="dotsep">·</span>
            <span className="share" title={`${fmtPct(issue.share)} of regional volume`}>
              <span className="track">
                <i style={{ width: `${Math.min(100, issue.share * 500)}%` }} />
              </span>
              <span className="num">{fmtPct(issue.share)}</span>
            </span>
            <span className="dotsep">·</span>
            <span className={`trend ${issue.trend}`}>
              {TREND[issue.trend]} {issue.trend_ratio.toFixed(2)}×
            </span>
          </div>
        </div>

        <div className="issue-spark">
          <Sparkline data={issue.history} labels={labels} width={88} height={26} />
        </div>

        <div className="issue-count">
          <b className="num">{issue.count}</b>
          <span title={`${prev} last week`}>
            {delta === 0 ? "no change" : `${delta > 0 ? "+" : "−"}${Math.abs(delta)} vs last wk`}
          </span>
        </div>
      </div>

      <div className="issue-body">
        <div className="quotes">
          {first ? quote(first) : null}
          {rest.length > 0 && rest.length <= 1 && quote(rest[0])}
          {rest.length > 1 && (
            <details className="more-quotes">
              <summary>
                {rest.length} more quote{rest.length > 1 ? "s" : ""}
              </summary>
              {rest.map(quote)}
            </details>
          )}
        </div>

        <div className="issue-foot">
          <div className="stores">
            {issue.affected_stores.map((s) => (
              <span className="store" key={s.store_id}>
                <b>{s.store_name.replace("Saffron ", "")}</b> · {s.format.replace("Saffron ", "")} · {s.count}
              </span>
            ))}
          </div>

          {mixTotal > 0 && (
            <div className="mix" title="Severity mix of this week's records">
              <small>severity</small>
              <span className="bar-track">
                {ORDER.map((k) =>
                  issue.severity_mix[k] ? (
                    <i key={k} className={k} style={{ width: `${(issue.severity_mix[k] / mixTotal) * 100}%` }} />
                  ) : null
                )}
              </span>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
