"use client";

import type { Issue } from "@/lib/types";
import { historyLabels } from "@/lib/views";
import { Sparkline } from "./Sparkline";
import { ActionableBadge } from "./ActionableBadge";
import { ChevronRight } from "./icons";
import { IssueLink } from "./IssueLink";

/** Rows 2..5 of the queue: one line of facts each, details on click. */
export function IssueRow({
  issue,
  rank,
  weekIndex,
  onOpenDetail,
}: {
  issue: Issue;
  rank: number;
  weekIndex: number;
  onOpenDetail: (issue: Issue) => void;
}) {
  const labels = historyLabels(issue.history, weekIndex);
  const delta = issue.count - issue.count_prev_week;

  return (
    <div
      className="row"
      role="button"
      tabIndex={0}
      aria-label={`${issue.issue_type}, ${issue.count} reports, ${issue.actionable_count ?? 0} actionable, ${issue.severity}`}
      onClick={() => onOpenDetail(issue)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpenDetail(issue);
        }
      }}
    >
      <span className="row-rank">{String(rank).padStart(2, "0")}</span>

      <span className="row-main">
        <IssueLink className="row-title" issueTypeId={issue.issue_type_id} title={`Open feedback for ${issue.issue_type}`}>
          {issue.issue_type}
        </IssueLink>
        <span className="row-meta">
          <i className={`dot-sev ${issue.severity}`} />
          {issue.owner_function}
          <span className="sep">·</span>
          {(issue.share * 100).toFixed(1)}% of the region
          <span className="sep">·</span>
          {delta === 0 ? "steady" : `${delta > 0 ? "+" : "−"}${Math.abs(delta)} vs last week`}
          <span className="sep">·</span>
          <ActionableBadge issue={issue} />
        </span>
      </span>

      <span className="row-spark">
        <Sparkline data={issue.history} labels={labels} width={84} height={24} unit=" reports" />
      </span>

      <span className="row-count num">{issue.count}</span>
      <span className="row-go">
        <ChevronRight />
      </span>
    </div>
  );
}
