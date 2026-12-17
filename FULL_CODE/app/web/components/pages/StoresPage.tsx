"use client";

import { useDashboard } from "@/components/DashboardContext";
import { Info } from "@/components/icons";
import { flagContextParts } from "@/lib/format";
import { aggregateStores } from "@/lib/views";

export function StoresPage() {
  const d = useDashboard();
  if (!d.brief) return null;
  const brief = d.brief;
  const stores = aggregateStores(brief, d.weeksData);
  const namedInIssues = stores.filter((store) => store.issues.length > 0).length;
  const onWatch = stores.filter((store) => store.emerging.length > 0).length;

  return (
    <div className="page">
      <section className="lede">
        <div>
          <h2>
            Stores <span>· {brief.region}</span>
          </h2>
          <p>
            {brief.week_label} · {namedInIssues} store{namedInIssues === 1 ? "" : "s"} named in the top issues ·{" "}
            {onWatch} on the watchlist
          </p>
        </div>
      </section>

      {stores.length === 0 ? (
        <div className="empty-state">
          <span className="ico">
            <Info />
          </span>
          <p>No stores were named in this week&apos;s top issues and the watchlist is clear.</p>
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
                        <span className="watch-pill">Watchlist</span>
                        <b>{flag.issue_type}</b>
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
                      <button
                        key={issue.issue_type_id}
                        type="button"
                        className="store-issue"
                        onClick={() => d.openDetail(issue)}
                        title={`Open ${issue.issue_type}`}
                      >
                        <i className={`dot-sev ${issue.severity}`} />
                        <span className="store-issue-name">{issue.issue_type}</span>
                        <span className="store-issue-actionable" title={`${issue.actionable_count ?? 0} actionable reports for this issue`}>
                          {issue.actionable_count ?? 0} actionable
                        </span>
                        <b>{count}</b>
                      </button>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
          <p className="page-caveat">
            Report counts cover stores named in the top-5 issues for {brief.region}, week {brief.week_index}; watchlist
            flags come from the emerging-issue detector for the same week.
          </p>
        </>
      )}
    </div>
  );
}
