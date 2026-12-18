"use client";

import type { Issue } from "@/lib/types";
import { Sparkline } from "./Sparkline";
import { ActionableBadge } from "./ActionableBadge";
import { ArrowUpRight, Info } from "./icons";
import { IssueLink } from "./IssueLink";
import { historyLabels, shortStoreName } from "@/lib/views";

const TREND_WORD = { up: "rising", down: "easing", flat: "steady" } as const;

type Props = {
  issues: Issue[];
  weekIndex: number;
  onOpenDetail: (issue: Issue) => void;
  region?: string;
  week?: string;
};

/** The top five issues, laid out as an overlapping hand of cards. */
export function IssueFan({ issues, weekIndex, onOpenDetail, region, week }: Props) {
  if (issues.length === 0) {
    return (
      <div className="empty-state">
        <span className="ico">
          <Info />
        </span>
        <p>No routable issues in this region this week.</p>
      </div>
    );
  }

  return (
    <div className="fan-stage">
      {issues.map((issue, i) => {
        const labels = historyLabels(issue.history, weekIndex);
        const delta = issue.count - issue.count_prev_week;
        const topStore = issue.affected_stores?.[0];

        return (
          <article
            key={issue.issue_type_id}
            className={`fan-card sev-${issue.severity}`}
            role="button"
            tabIndex={0}
            aria-label={`Rank ${i + 1}: ${issue.issue_type}, ${issue.severity}, ${issue.count} reports, ${issue.actionable_count ?? 0} actionable`}
            onClick={() => onOpenDetail(issue)}
            onKeyDown={(e) => {
              if (e.target !== e.currentTarget) return;
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onOpenDetail(issue);
              }
            }}
          >
            <span className="fan-top">
              <span className="fan-rank">{String(i + 1).padStart(2, "0")}</span>
              <span className="fan-badges">
                <span className={`sev ${issue.severity}`}>{issue.severity}</span>
                <ActionableBadge issue={issue} />
              </span>
            </span>

            <IssueLink
              className="fan-title"
              issueTypeId={issue.issue_type_id}
              region={region}
              week={week}
              title={`Open feedback for ${issue.issue_type}`}
            >
              {issue.issue_type}
            </IssueLink>
            <span className="fan-owner">{issue.owner_function}</span>

            <span className="fan-metric">
              <b>{issue.count}</b>
              <span>
                reports · {(issue.share * 100).toFixed(1)}% of region
              </span>
            </span>
            <span className="fan-sub">
              {delta === 0 ? "steady" : `${delta > 0 ? "+" : "\u2212"}${Math.abs(delta)}`} vs last week ·{" "}
              {TREND_WORD[issue.trend]}
            </span>

            <span className="fan-spark">
              <Sparkline
                data={issue.history}
                labels={labels}
                width={156}
                height={88}
                unit=" reports"
                showAxes
              />
            </span>

            <span className="fan-foot">
              <span className="fan-store">
                {topStore ? `${shortStoreName(topStore.store_name)} · ${topStore.count}` : "Region-wide"}
              </span>
              <span className="fan-more">
                Evidence <ArrowUpRight />
              </span>
            </span>
          </article>
        );
      })}
    </div>
  );
}
