"use client";

import type { Issue } from "@/lib/types";
import { formatChannel, historyLabels, shortStoreName } from "@/lib/views";
import { Sparkline } from "./Sparkline";
import { ActionableBadge } from "./ActionableBadge";
import { ArrowUpRight } from "./icons";
import { IssueLink } from "./IssueLink";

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
  const labels = historyLabels(issue.history, weekIndex);
  const delta = issue.count - issue.count_prev_week;
  const first = issue.quotes[0];

  return (
    <article className={`hero-card sev-${issue.severity}`}>
      <div className="hero-eyebrow">
        <span>Fix first</span>
        <span className="dot" />
        <span className={`sev ${issue.severity}`}>{issue.severity}</span>
        <ActionableBadge issue={issue} />
        <span className="dot" />
        <span>{issue.owner_function}</span>
      </div>

      <h2>
        <IssueLink issueTypeId={issue.issue_type_id} title={`Open feedback for ${issue.issue_type}`}>
          {issue.issue_type}
        </IssueLink>
      </h2>

      <div className="hero-facts">
        <div className="fact">
          <b>{issue.count}</b>
          <span>reports this week</span>
        </div>
        <div className="fact">
          <b>{(issue.share * 100).toFixed(1)}%</b>
          <span>of this region&apos;s feedback</span>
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
          type="button"
          className="hero-quote"
          onClick={(e) => {
            e.stopPropagation();
            onOpenQuote(first.feedback_id);
          }}
          title="Open the source record"
        >
          “{first.text}”
          <cite>
            {formatChannel(first.channel)}
            {first.store_name ? ` · ${first.store_name}` : ""}
          </cite>
        </button>
      )}

      <div className="hero-foot">
        <div className="storechips">
          {issue.affected_stores.slice(0, 3).map((s) => (
            <span className="storechip" key={s.store_id}>
              <b>{shortStoreName(s.store_name)}</b> · {s.count}
            </span>
          ))}
        </div>
        <button
          type="button"
          className="hero-more"
          onClick={() => onOpenDetail(issue)}
          title={`See the evidence for ${issue.issue_type}`}
        >
          See the evidence
          <ArrowUpRight />
        </button>
      </div>
    </article>
  );
}

