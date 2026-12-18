"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useDashboard } from "@/components/DashboardContext";
import { Sparkline } from "@/components/Sparkline";
import { ArrowUpRight, ChevronLeft, Info } from "@/components/icons";
import { api } from "@/lib/api";
import { withContext } from "@/lib/nav";
import type { Severity, StoreDetail, StoreWeek } from "@/lib/types";
import { SEVERITY_LABEL, SEVERITY_ORDER, formatChannel, shortStoreName } from "@/lib/views";

/** One store across the season, with its weekly breakdown. */
export function StoreDetailPage() {
  const params = useParams<{ storeId: string }>();
  const storeId = params?.storeId ?? "";
  const d = useDashboard();
  const [detail, setDetail] = useState<StoreDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!storeId) return;
    let alive = true;
    setLoading(true);
    setError(null);
    api
      .storeDetail(storeId)
      .then((res) => {
        if (alive) {
          setDetail(res);
          setLoading(false);
        }
      })
      .catch((e) => {
        if (alive) {
          setDetail(null);
          setError((e as Error).message || "Could not load this store");
          setLoading(false);
        }
      });
    return () => {
      alive = false;
    };
  }, [storeId, reload]);

  const retry = useCallback(() => setReload((count) => count + 1), []);
  const backHref = withContext("/store-search", d.region, d.week);

  if (loading) {
    return (
      <div className="page" aria-busy="true">
        <div className="sk" style={{ width: 280, height: 30, margin: "10px 0 12px" }} />
        <div className="sk" style={{ width: 460, height: 14 }} />
        <div className="sk sk-card" style={{ marginTop: 24, height: 120 }} />
        <div className="sk sk-card" style={{ marginTop: 18, height: 210 }} />
        <div className="sk sk-row" />
      </div>
    );
  }

  if (error) {
    const notFound = /unknown store_id/i.test(error);
    return (
      <div className="page">
        <section className="lede">
          <div>
            <Link className="back-link" href={backHref}>
              <ChevronLeft /> Store search
            </Link>
            <h2>{notFound ? "Store not found" : "Could not load this store"}</h2>
            <p>{notFound ? `No store exists with the ID ${storeId}.` : error}</p>
          </div>
        </section>
        <div className="empty-state">
          <span className="ico">
            <Info />
          </span>
          <p>
            {notFound
              ? "Check the store ID and search again from the store directory."
              : "The store detail is computed from the feedback artefacts. Retry once the API is available."}
          </p>
          <div className="modal-actions" style={{ justifyContent: "center" }}>
            <Link className="btn btn-primary" href={backHref}>
              Search stores
            </Link>
            {!notFound && (
              <button type="button" className="btn btn-secondary" onClick={retry}>
                Retry
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!detail) return null;

  const activeMeta = d.weeks[d.weekIndex];
  const activeWeek: StoreWeek | undefined = detail.weeks[d.week];
  const volumeData = d.weeks.map((week) => detail.weeks[week.week_start]?.volume ?? 0);
  const volumeLabels = d.weeks.map((week) => `W${week.week_index}`);

  const seasonMix: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const week of Object.values(detail.weeks)) {
    for (const severity of SEVERITY_ORDER) {
      seasonMix[severity] += week.severity_mix[severity] ?? 0;
    }
  }
  const seasonTotal = SEVERITY_ORDER.reduce((sum, severity) => sum + seasonMix[severity], 0) || 1;
  const weekTotal = activeWeek
    ? SEVERITY_ORDER.reduce((sum, severity) => sum + (activeWeek.severity_mix[severity] ?? 0), 0) || 1
    : 1;

  return (
    <div className="page store-detail-page">
      <section className="lede store-detail-lede">
        <div>
          <Link className="back-link" href={backHref}>
            <ChevronLeft /> Store search
          </Link>
          <h2>
            {shortStoreName(detail.store_name)} <span className="mono">{detail.store_id}</span>
          </h2>
          <p className="store-detail-meta">
            {detail.format} · {detail.city}, {detail.state} · {detail.region} region
            {detail.opened_date ? ` · opened ${detail.opened_date}` : ""}
            {detail.size_sqft !== null ? ` · ${detail.size_sqft.toLocaleString()} sq ft` : ""}
            {detail.avg_weekly_footfall !== null
              ? ` · ${detail.avg_weekly_footfall.toLocaleString()} avg weekly footfall`
              : ""}
          </p>
        </div>
      </section>

      <div className="store-stat-grid">
        <div className="store-stat">
          <span>Reports this season</span>
          <b>{detail.totals.volume.toLocaleString()}</b>
        </div>
        <div className="store-stat">
          <span>Actionable</span>
          <b>{detail.totals.actionable_count.toLocaleString()}</b>
        </div>
        <div className="store-stat">
          <span>Weeks with feedback</span>
          <b>{detail.totals.weeks_active}</b>
        </div>
        <div className="store-stat">
          <span>Emerging flags</span>
          <b>{detail.totals.flags}</b>
        </div>
        <div className="store-stat">
          <span>Avg / active week</span>
          <b>{detail.totals.avg_weekly_volume.toLocaleString()}</b>
        </div>
      </div>

      <div className="store-detail-analytics">
        <section className="store-detail-trend">
          <div className="side-head">
            <h3>Weekly feedback volume</h3>
            <span className="side-count">{detail.totals.volume.toLocaleString()} reports this season</span>
          </div>
          <Sparkline
            data={volumeData}
            labels={volumeLabels}
            width={900}
            height={210}
            unit=" reports"
            showAxes
            yAxisLabel="Reports"
          />
        </section>

        <section className="store-detail-mix">
          <div className="side-head">
            <h3>Season severity</h3>
            <span className="side-count">{seasonTotal.toLocaleString()} reports</span>
          </div>
          <div className="mixbar" role="img" aria-label="Severity distribution across the season">
            {SEVERITY_ORDER.map((severity) =>
              seasonMix[severity] ? (
                <i
                  key={severity}
                  className={severity}
                  style={{ width: `${(seasonMix[severity] / seasonTotal) * 100}%` }}
                />
              ) : null
            )}
          </div>
          <div className="mixgrid">
            {SEVERITY_ORDER.map((severity) => (
              <div className="row-s" key={severity}>
                <span className={`sw ${severity}`} />
                <span className="name">{SEVERITY_LABEL[severity]}</span>
                <span className="val">{seasonMix[severity]}</span>
                <span className="pct">{((seasonMix[severity] / seasonTotal) * 100).toFixed(0)}%</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {activeWeek ? (
        <div className="store-week-content">
          <div className="store-week-head">
            <div>
              <span className="section-eyebrow">Week {activeWeek.week_index}</span>
              <h3>{activeWeek.week_label}</h3>
            </div>
            <div className="store-week-numbers">
              <div>
                <b>{activeWeek.volume.toLocaleString()}</b>
                <span>reports</span>
              </div>
              <div>
                <b>{activeWeek.actionable_count.toLocaleString()}</b>
                <span>actionable</span>
              </div>
              <div>
                <b>{activeWeek.emerging.length}</b>
                <span>flags</span>
              </div>
            </div>
          </div>

          <div className="analytics-row">
            <section className="analytics-card">
              <div className="side-head">
                <h3>Severity mix</h3>
                <span className="side-count">{activeWeek.volume.toLocaleString()} reports</span>
              </div>
              <div className="mixbar" role="img" aria-label="Severity distribution of this store's week">
                {SEVERITY_ORDER.map((severity) =>
                  activeWeek.severity_mix[severity] ? (
                    <i
                      key={severity}
                      className={severity}
                      style={{ width: `${(activeWeek.severity_mix[severity] / weekTotal) * 100}%` }}
                    />
                  ) : null
                )}
              </div>
              <div className="mixgrid">
                {SEVERITY_ORDER.map((severity) => (
                  <div className="row-s" key={severity}>
                    <span className={`sw ${severity}`} />
                    <span className="name">{SEVERITY_LABEL[severity]}</span>
                    <span className="val">{activeWeek.severity_mix[severity] ?? 0}</span>
                    <span className="pct">
                      {(((activeWeek.severity_mix[severity] ?? 0) / weekTotal) * 100).toFixed(0)}%
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section className="analytics-card">
              <div className="side-head">
                <h3>Issues this week</h3>
                <span className="side-count">{activeWeek.issues.length}</span>
              </div>
              {activeWeek.issues.length === 0 ? (
                <p className="side-empty">No issue predictions for this store in this week.</p>
              ) : (
                <div className="store-week-issues">
                  {activeWeek.issues.map((issue) => (
                    <div className="store-week-issue" key={issue.issue_type_id}>
                      <i className={`dot-sev ${issue.severity}`} />
                      <span className="store-week-issue-name" title={issue.issue_type}>
                        {issue.issue_type}
                      </span>
                      <span className="store-week-issue-owner">{issue.owner_function}</span>
                      <span className="store-week-issue-actionable">
                        {issue.actionable_count} actionable
                      </span>
                      <b>{issue.count}</b>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <section className="side-card store-week-watch">
            <div className="side-head">
              <h3>Emerging issue flags</h3>
              <span className="side-count">{activeWeek.emerging.length}</span>
            </div>
            {activeWeek.emerging.length === 0 ? (
              <p className="side-empty">
                No emerging-issue flag was raised for this store in week {activeWeek.week_index}.
              </p>
            ) : (
              activeWeek.emerging.map((flag) => {
                const evidence = flag.evidence_feedback_ids ?? [];
                return (
                  <div className="watch-item" key={`${flag.issue_type_id}-${flag.as_of_week_start}`}>
                    <div className="watch-top">
                      <h4>{flag.issue_type ?? flag.issue_type_id}</h4>
                      <span className="watch-flag-meta">
                        <span className="flag-pill">Flag</span>
                        <span className="conf">{(flag.confidence * 100).toFixed(0)}%</span>
                      </span>
                    </div>
                    <p className="watch-where">
                      {flag.owner_function ?? ""}
                      {typeof flag.issue_count === "number" ? ` · ${flag.issue_count} reports this week` : ""}
                    </p>
                    <div className="meter" aria-hidden="true">
                      <i style={{ width: `${Math.max(4, flag.confidence * 100)}%` }} />
                    </div>
                    <details className="flag-ev">
                      <summary>
                        Evidence · {evidence.length} record{evidence.length === 1 ? "" : "s"} · same store,
                        week &amp; issue
                      </summary>
                      <div className="chips">
                        {evidence.map((id) => (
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
              })
            )}
          </section>

          <section className="store-quotes">
            <div className="side-head">
              <h3>Feedback this week</h3>
              <span className="side-count">{activeWeek.quotes.length}</span>
            </div>
            {activeWeek.quotes.length === 0 ? (
              <p className="side-empty">No feedback records for this store in this week.</p>
            ) : (
              <div className="quote-grid">
                {activeWeek.quotes.map((quote) => (
                  <article
                    key={quote.feedback_id}
                    className="quote-card"
                    role="button"
                    tabIndex={0}
                    onClick={() => d.openQuote(quote.feedback_id)}
                    onKeyDown={(event) => {
                      if (event.target !== event.currentTarget) return;
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        d.openQuote(quote.feedback_id);
                      }
                    }}
                    title="Open the source record"
                  >
                    <span className="quote-card-top">
                      <span className={`sev ${quote.severity}`}>{quote.severity}</span>
                      <span className={`actionable-pill${quote.actionable ? " is-on" : " is-off"}`}>
                        {quote.actionable ? "Actionable" : "Not actionable"}
                      </span>
                      <span className="quote-channel">{formatChannel(quote.channel)}</span>
                    </span>
                    <span className="quote-issue">{quote.issue_type}</span>
                    <span className="quote-text">“{quote.text}”</span>
                    <span className="quote-meta">
                      <span>
                        {quote.feedback_id}
                        {quote.located_by === "text" && (
                          <span className="located-tag"> · located from text</span>
                        )}
                      </span>
                      <span className="quote-open">
                        Source record <ArrowUpRight />
                      </span>
                    </span>
                  </article>
                ))}
              </div>
            )}
          </section>

          <p className="page-caveat">
            Counts cover feedback attributed to this store, including records whose store was located
            from the feedback text. The week shown follows the selected week in the top bar.
          </p>
        </div>
      ) : (
        <div className="empty-state">
          <span className="ico">
            <Info />
          </span>
          <p>
            No feedback was attributed to this store in week {activeMeta?.week_index ?? "—"}. Pick
            another week from the week selector in the top bar.
          </p>
        </div>
      )}
    </div>
  );
}
