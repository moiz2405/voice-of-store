"use client";

import { useDashboard } from "@/components/DashboardContext";
import { WatchList } from "@/components/WatchList";
import { ActionableBadge } from "@/components/ActionableBadge";
import { NextSteps } from "@/components/NextSteps";
import { ArrowUpRight, ChevronRight, Info } from "@/components/icons";
import { IssueLink } from "@/components/IssueLink";
import { actionForSeverity } from "@/lib/rules";

export function ActionCenterPage() {
  const d = useDashboard();
  if (!d.brief) return null;
  const brief = d.brief;
  const rule = d.meta.escalation_rule ?? "";
  const issues = brief.top_issues ?? [];
  const emerging = brief.emerging ?? [];
  const routed = (brief.routing ?? []).reduce((sum, r) => sum + r.count, 0);

  const actions = issues.map((issue, index) => ({
    issue,
    rank: index + 1,
    directive: actionForSeverity(rule, issue.severity),
  }));
  const immediate = actions.filter(
    ({ issue }) => issue.severity === "critical" || issue.severity === "high"
  );
  const monitor = actions.filter(
    ({ issue }) => issue.severity === "medium" || issue.severity === "low"
  );

  return (
    <div className="page">
      <section className="lede">
        <div>
          <h2>
            Action Center <span>· {brief.region}</span>
          </h2>
          <p>
            {brief.week_label} · {immediate.length} urgent issue{immediate.length === 1 ? "" : "s"} to escalate ·{" "}
            {routed.toLocaleString()} actionable records need an owner ·{" "}
            {emerging.length === 0
              ? "no emerging issues"
              : `${emerging.length} emerging issue${emerging.length === 1 ? "" : "s"} flagged`}
          </p>
        </div>
      </section>

      <div className="content">
        <div className="col-main">
          <div className="list-head" style={{ marginTop: 0 }}>
            <h3>Escalate now</h3>
            <span>Critical and high issues, ranked</span>
          </div>

          {immediate.length === 0 ? (
            <div className="empty-state">
              <span className="ico">
                <Info />
              </span>
              <p>No critical or high issues this week. Review the medium and low queue below.</p>
            </div>
          ) : (
            <div className="action-list">
              {immediate.map(({ issue, rank, directive }) => (
                <article className={`action-card sev-${issue.severity}`} key={issue.issue_type_id}>
                  <div className="action-top">
                    <span className={`sev ${issue.severity}`}>{issue.severity}</span>
                    <ActionableBadge issue={issue} />
                    <span className="action-owner">{issue.owner_function}</span>
                    <span className="action-rank">#{String(rank).padStart(2, "0")}</span>
                  </div>
                  <h3>
                    <IssueLink issueTypeId={issue.issue_type_id} title={`Open feedback for ${issue.issue_type}`}>
                      {issue.issue_type}
                    </IssueLink>
                  </h3>
                  <p className="action-directive">
                    <span className="action-directive-label">Do next</span>
                    {directive || "Follow the escalation policy for this severity."}
                  </p>
                  <div className="action-facts">
                    <span>
                      <b>{issue.count}</b> reports
                    </span>
                    <span>
                      <b>{issue.actionable_count ?? 0}</b> actionable
                    </span>
                    <span>
                      <b>{(issue.share * 100).toFixed(1)}%</b> of region
                    </span>
                    <span>
                      <b>{issue.affected_stores.length}</b> store
                      {issue.affected_stores.length === 1 ? "" : "s"} named
                    </span>
                    <span>
                      <b>{issue.quotes.length}</b> quote{issue.quotes.length === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div className="action-foot">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => d.openDetail(issue)}
                    >
                      Open evidence <ArrowUpRight />
                    </button>
                    {issue.quotes[0] && (
                      <button
                        type="button"
                        className="link"
                        onClick={() => d.openQuote(issue.quotes[0].feedback_id)}
                      >
                        Read a source quote
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}

          {monitor.length > 0 && (
            <>
              <div className="list-head">
                <h3>Queue for routine review</h3>
                <span>Medium and low issues, ranked</span>
              </div>
              <div className="rowlist action-queue">
                {monitor.map(({ issue, rank, directive }) => (
                  <div className="action-row" key={issue.issue_type_id}>
                    <span className="row-rank">{String(rank).padStart(2, "0")}</span>
                    <span className="action-row-main">
                      <span className="action-row-title">
                        <i className={`dot-sev ${issue.severity}`} />
                        <IssueLink issueTypeId={issue.issue_type_id} title={`Open feedback for ${issue.issue_type}`}>
                          {issue.issue_type}
                        </IssueLink>
                      </span>
                      <span className="action-row-meta">
                        {issue.owner_function} · {issue.actionable_count ?? 0} actionable ·{" "}
                        {directive || "Follow the escalation policy"}
                      </span>
                    </span>
                    <span className="row-count num">{issue.count}</span>
                    <button
                      type="button"
                      className="iconbtn"
                      onClick={() => d.openDetail(issue)}
                      aria-label={`Open evidence for ${issue.issue_type}`}
                      title="Open evidence"
                    >
                      <ChevronRight />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <aside className="col-side">
          <WatchList emerging={emerging} onOpenQuote={d.openQuote} />
          <NextSteps rule={rule} />
          <p className="caveat">
            Every escalation is a recommendation for the owning function to review against the attached evidence.
          </p>
        </aside>
      </div>
    </div>
  );
}
