
"use client";

import Link from "next/link";
import { useDashboard } from "@/components/DashboardContext";
import { PriorityHero } from "@/components/PriorityHero";
import { IssueRow } from "@/components/IssueRow";
import { ArrowUpRight, Info } from "@/components/icons";
import { withContext } from "@/lib/nav";
import { collectQuotes, formatChannel } from "@/lib/views";

export function IssuesPage() {
  const d = useDashboard();

  const brief = d.brief;

  if (!brief) return null;

  const issues = brief.top_issues ?? [];
  const [first, ...rest] = issues;

  const totalReports = issues.reduce(
    (sum, issue) => sum + issue.count,
    0
  );

  const urgent = issues.filter(
    (issue) =>
      issue.severity === "critical" ||
      issue.severity === "high"
  ).length;

  const quotes = collectQuotes(brief);

  const channels = new Map<string, number>();

  for (const quote of quotes) {
    channels.set(
      quote.channel,
      (channels.get(quote.channel) ?? 0) + 1
    );
  }

  const storeIds = new Set<string>();

  for (const issue of issues) {
    for (const store of issue.affected_stores ?? []) {
      storeIds.add(store.store_id);
    }
  }

  return (
    <div className="page">
      <section className="lede">
        <div>
          <h2>
            Issues <span>· {brief.region}</span>
          </h2>

          <p>
            {brief.week_label} · {issues.length} ranked issue
            {issues.length === 1 ? "" : "s"} ·{" "}
            {totalReports} reports across them · {urgent} high or
            critical ·{" "}
            {brief.actionable_count?.toLocaleString() ?? 0} actionable
            this week
          </p>
        </div>

        <Link
          href={withContext(
            "/action-center",
            brief.region,
            brief.week_start
          )}
          className="btn btn-secondary"
        >
          Open Action Center <ArrowUpRight />
        </Link>
      </section>

      {first ? (
        <div className="content">

          {/* Main Issues Section */}
          <div className="col-main">
            <PriorityHero
              issue={first}
              weekIndex={brief.week_index}
              onOpenDetail={d.openDetail}
              onOpenQuote={d.openQuote}
            />

            {rest.length > 0 && (
              <details className="accordions" open>
                <summary>
                  <h3>Next priorities</h3>
                  <span>{rest.length} more issues, ranked</span>
                </summary>

                {rest.map((issue, i) => (
                  <IssueRow
                    key={issue.issue_type_id}
                    issue={issue}
                    rank={i + 2}
                    weekIndex={brief.week_index}
                    onOpenDetail={d.openDetail}
                  />
                ))}
              </details>
            )}
          </div>

          {/* Sidebar Section */}
          <aside className="col-side">

            {/* Evidence in Play */}
            <section className="side-card">
              <div className="side-head">
                <h3>Evidence in play</h3>
                <span className="side-count">
                  {quotes.length} quotes
                </span>
              </div>

              {channels.size === 0 ? (
                <p className="side-empty">
                  <span className="ok">
                    <Info />
                  </span>
                  No quotes were attached to this week's top issues.
                </p>
              ) : (
                <details className="channel-accordion">
                  <summary>
                    <span className="channel-summary">
                      {channels.size} channel
                      {channels.size === 1 ? "" : "s"}
                    </span>
                  </summary>

                  <div className="channel-list">
                    {Array.from(channels.entries())
                      .sort((a, b) => b[1] - a[1])
                      .map(([channel, count]) => (
                        <div
                          key={channel}
                          className="channel-item"
                        >
                          <span className="channel-name">
                            {formatChannel(channel)}
                          </span>

                          <span className="channel-count">
                            {count}
                          </span>
                        </div>
                      ))}
                  </div>
                </details>
              )}

              <Link
                href={withContext(
                  "/feedback",
                  brief.region,
                  brief.week_start
                )}
                className="analytics-link side-link-inline"
              >
                Open all feedback <ArrowUpRight />
              </Link>
            </section>

            {/* Stores Named */}
            <section className="side-card">
              <div className="side-head">
                <h3>Stores named</h3>
                <span className="side-count">
                  {storeIds.size}
                </span>
              </div>

              <p className="side-copy">
                Stores cited across this week's top issues, plus any
                store-level emerging-issue flags.
              </p>

              <Link
                href={withContext(
                  "/stores",
                  brief.region,
                  brief.week_start
                )}
                className="analytics-link side-link-inline"
              >
                Open stores <ArrowUpRight />
              </Link>
            </section>

            {/* Actionable Rule */}
            <section className="side-card">
              <div className="side-head">
                <h3>Actionable rule</h3>
                <span className="side-count">
                  real · specific · routable
                </span>
              </div>

              <p className="side-copy">
                A report is <b>actionable</b> only when it is a real
                issue (IT01–IT30), specific (what / where / when
                details), and routable (store known, or IT23–IT29).
                Each issue card shows its actionable count.
              </p>

              <Link
                href={withContext(
                  "/feedback",
                  brief.region,
                  brief.week_start
                )}
                className="analytics-link side-link-inline"
              >
                See source records <ArrowUpRight />
              </Link>
            </section>

            {/* Owners Involved */}
            <section className="side-card">
              <div className="side-head">
                <h3>Owners involved</h3>
                <span className="side-count">
                  {(brief.routing ?? []).length}
                </span>
              </div>

              <p className="side-copy">
                {(brief.routing ?? [])
                  .map(
                    (r) => `${r.owner_function} (${r.count})`
                  )
                  .join(" · ")}
              </p>

              <Link
                href={withContext(
                  "/departments",
                  brief.region,
                  brief.week_start
                )}
                className="analytics-link side-link-inline"
              >
                Open departments <ArrowUpRight />
              </Link>
            </section>

          </aside>
        </div>
      ) : (
        <div className="empty-state">
          <span className="ico">
            <Info />
          </span>

          <p>
            No routable issues in {brief.region} this week. Nothing to
            action.
          </p>
        </div>
      )}
    </div>
  );
}
