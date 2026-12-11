"use client";

import type { Issue } from "@/lib/types";
import { Sparkline } from "./Sparkline";
import { ArrowUpRight } from "./icons";

function pct(x: number) {
  return `${(x * 100).toFixed(1)}%`;
}

export function IssueCard({
  issue,
  rank,
  weekIndex,
  onOpenDetail,
  onOpenQuote,
}: {
  issue: Issue;
  rank: number;
  weekIndex: number;
  onOpenDetail: (issue: Issue) => void;
  onOpenQuote: (id: string) => void;
}) {
  const delta = issue.count - issue.count_prev_week;
  const labels = issue.history.map((_, i) => `W${weekIndex - (issue.history.length - 1 - i)}`);
  const first = issue.quotes[0];

  return (
    <article
      className={`issue sev-${issue.severity}`}
      role="button"
      tabIndex={0}
      aria-label={`${issue.issue_type}, ${issue.count} reports, ${issue.severity} severity. Open details.`}
      onClick={() => onOpenDetail(issue)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpenDetail(issue);
        }
      }}
    >
      <div className="issue-head">
        <div className="rank">{String(rank).padStart(2, "0")}</div>
        <div className="issue-title">
          <h4>{issue.issue_type}</h4>
          <p className="issue-explain">
            <b>{issue.count} reports</b>
            <span className="sep">·</span>
            <span>{pct(issue.share)} of the region</span>
          </p>
        </div>
        <span className={`sev ${issue.severity}`}>{issue.severity}</span>
      </div>

      <div className="issue-mid">
        <div className="issue-chart">
          <span className="chart-cap">12 weeks</span>
          <Sparkline data={issue.history} labels={labels} width={150} height={38} unit=" reports" />
        </div>
        <div className="issue-count">
          <b className="num">{issue.count}</b>
          <span className={delta > 0 ? "up" : delta < 0 ? "down" : ""}>
            {delta === 0 ? "no change" : `${delta > 0 ? "+" : "−"}${Math.abs(delta)} vs last week`}
          </span>
        </div>
      </div>

      {first && (
        <button
          className="quote"
          onClick={(e) => {
            e.stopPropagation();
            onOpenQuote(first.feedback_id);
          }}
          title="Open the source record"
        >
          “{first.text}”
          <cite>
            {first.channel.replace(/_/g, " ")}
            {first.store_name ? ` · ${first.store_name}` : ""}
          </cite>
        </button>
      )}

      <div className="issue-foot">
        <div className="storechips">
          {issue.affected_stores.map((s) => (
            <span className="storechip" key={s.store_id}>
              <b>{s.store_name.replace("Saffron ", "")}</b> · {s.format.replace("Saffron ", "")} · {s.count}
            </span>
          ))}
        </div>
        <div className="spacer" />
        <button
          className="morebtn"
          onClick={(e) => {
            e.stopPropagation();
            onOpenDetail(issue);
          }}
        >
          {issue.quotes.length > 1 ? `${issue.quotes.length} quotes & evidence` : "Evidence"}
          <ArrowUpRight />
        </button>
      </div>
    </article>
  );
}


