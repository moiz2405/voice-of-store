"use client";

import { useDashboard } from "@/components/DashboardContext";
import { Info } from "@/components/icons";
import { IssueLink } from "@/components/IssueLink";
import { flagContextParts } from "@/lib/format";
import { aggregateStores } from "@/lib/views";

export function StoresPage() {
  const d = useDashboard();
  if (!d.brief) return null;
  const brief = d.brief;
  const stores = aggregateStores(brief, d.weeksData);
  const namedInIssues = stores.filter((store) => store.issues.length > 0).length;
  const withEmerging = stores.filter((store) => store.emerging.length > 0).length;

  return (
    <div className="page">
      <section className="lede">
        <div>
          <h2>
            Stores <span>· {brief.region}</span>
          </h2>
          <p>
            {brief.week_label} · {namedInIssues} store{namedInIssues === 1 ? "" : "s"} named in the top issues ·{" "}
            {withEmerging} with emerging issue{withEmerging === 1 ? "" : "s"}
          </p>
        </div>
      </section>

      {stores.length === 0 ? (
        <div className="empty-state">
          <span className="ico">
            <Info />
          </span>
          <p>No stores were named in this week&apos;s top issues and no emerging issues are flagged.</p>
        </div>
      ) : (
        <>
          <div className="store-grid">
            {stores.map((store) => (
              <article
                className={`store-card${store.emerging.length > 0 ? " has-watch" : ""}`}
                key={store.store_id}
              >
                <div className="store-head">
                  <div className="store-id">
                    <h3>{store.store_name}</h3>
                    <p className="store-sub">
                      {store.format ? store.format : "Format not listed"} ·{" "}
                      <span className="mono">{store.store_id}</span>
                    </p>
                  </div>
                  <div className="store-count">
                    {store.count > 0 ? (
                      <>
                        <b>{store.count}</b>
                        <span>reports in top issues</span>
                      </>
                    ) : (
                      <>
                        <b>—</b>
                        <span>not in top issues</span>
                      </>
                    )}
                  </div>
                </div>

                {store.emerging.map((flag) => {
                  const context = flagContextParts(flag);
                  return (
                    <div className="store-watch" key={`${flag.issue_type_id}-${flag.store_id}`}>
                      <div className="store-watch-head">
                        <span className="watch-pill">Emerging issue</span>
                        <b>
                          <IssueLink issueTypeId={flag.issue_type_id} title={`Open feedback for ${flag.issue_type}`}>
                            {flag.issue_type}
                          </IssueLink>
                        </b>
                        <span className="conf">{(flag.confidence * 100).toFixed(0)}%</span>
                      </div>
                      <p className="watch-where">{flag.owner_function}</p>
                      {context.length > 0 && (
                        <p className="watch-context">
                          {context.map((part) => (
                            <span key={part}>{part}</span>
                          ))}
                        </p>
                      )}
                      <div className="meter" aria-hidden="true">
                        <i style={{ width: `${Math.max(4, flag.confidence * 100)}%` }} />
                      </div>
                      <details className="flag-ev">
                        <summary>
                          Evidence · {flag.evidence_feedback_ids.length} record
                          {flag.evidence_feedback_ids.length === 1 ? "" : "s"} · same store, week &amp; issue
                        </summary>
                        <div className="chips">
                          {flag.evidence_feedback_ids.map((id) => (
                            <button
                              key={id}
                              type="button"
                              className="chip"
                              onClick={() => d.openQuote(id)}
                              title="Open the source record"
                            >
                              {id}
                            </button>
                          ))}
                        </div>
                      </details>
                    </div>
                  );
                })}

                {store.issues.length > 0 && (
                  <div className="store-issues">
                    {store.issues.map(({ issue, count }) => (
                      <div
                        key={issue.issue_type_id}
                        className="store-issue"
                        role="button"
                        tabIndex={0}
                        onClick={() => d.openDetail(issue)}
                        onKeyDown={(e) => {
                          if (e.target !== e.currentTarget) return;
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            d.openDetail(issue);
                          }
                        }}
                        title={`Open ${issue.issue_type}`}
                      >
                        <i className={`dot-sev ${issue.severity}`} />
                        <IssueLink
                          className="store-issue-name"
                          issueTypeId={issue.issue_type_id}
                          title={`Open feedback for ${issue.issue_type}`}
                        >
                          {issue.issue_type}
                        </IssueLink>
                        <span className="store-issue-actionable" title={`${issue.actionable_count ?? 0} actionable reports for this issue`}>
                          {issue.actionable_count ?? 0} actionable
                        </span>
                        <b>{count}</b>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
          <p className="page-caveat">
            Report counts cover stores named in the top-5 issues for {brief.region}, week {brief.week_index}; emerging-issue
            flags come from the emerging-issue detector for the same week.
          </p>
        </>
      )}
    </div>
  );
}
