"use client";

import type { Issue } from "@/lib/types";
import { Sparkline } from "./Sparkline";
import { ActionableBadge } from "./ActionableBadge";
import { ArrowUpRight } from "./icons";

const TREND_WORD = { up: "rising", down: "easing", flat: "steady" } as const;

/** The single most important thing this week: one card, three facts, one quote. */
export function PriorityHero({
  issue,
  weekIndex,
  onOpenDetail,
  onOpenQuote,
}: {
  issue: Issue;
  weekIndex: number;
  onOpenDetail: (issue: Issue) => void;
  onOpenQuote: (id: string) => void;
}) {
  const labels = issue.history.map((_, i) => `W${weekIndex - (issue.history.length - 1 - i)}`);
  const delta = issue.count - issue.count_prev_week;
  const first = issue.quotes[0];

  return (
    <article
      className={`hero-card sev-${issue.severity}`}
      role="button"
      tabIndex={0}
      onClick={() => onOpenDetail(issue)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpenDetail(issue);
        }
      }}
    >
      <div className="hero-eyebrow">
        <span>Fix first</span>
        <span className="dot" />
        <span className={`sev ${issue.severity}`}>{issue.severity}</span>
        <ActionableBadge issue={issue} />
        <span className="dot" />
        <span>{issue.owner_function}</span>
      </div>

      <h2>{issue.issue_type}</h2>

      <div className="hero-facts">
        <div className="fact">
          <b>{issue.count}</b>
          <span>reports this week</span>
        </div>
        <div className="fact">
          <b>{(issue.share * 100).toFixed(1)}%</b>
          <span>of {`this region's`} feedback</span>
        </div>
        <div className="fact">
          <b>{issue.actionable_count ?? 0}</b>
          <span>actionable reports</span>
        </div>
        <div className="fact">
          <b className={delta > 0 ? "up" : delta < 0 ? "down" : ""}>
            {delta === 0 ? "—" : `${delta > 0 ? "+" : "−"}${Math.abs(delta)}`}
          </b>
          <span>{TREND_WORD[issue.trend]} vs last week</span>
        </div>
        <div className="hero-spark">
          <Sparkline
            data={issue.history}
            labels={labels}
            width={240}
            height={96}
            unit=" reports"
            showAxes
          />
          <span className="cap">Last {issue.history.length} weeks</span>
        </div>
      </div>

      {first && (
        <button
          className="hero-quote"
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

      <div className="hero-foot">
        <div className="storechips">
          {issue.affected_stores.slice(0, 3).map((s) => (
            <span className="storechip" key={s.store_id}>
              <b>{s.store_name.replace("Saffron ", "")}</b> · {s.count}
            </span>
          ))}
        </div>
        <span className="hero-more">
          See the evidence
          <ArrowUpRight />
        </span>
      </div>
    </article>
  );
}

