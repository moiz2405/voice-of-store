"use client";

import { memo } from "react";
import type { Brief, Issue, Meta } from "@/lib/types";
import { PriorityHero } from "@/components/PriorityHero";
import { IssueRow } from "@/components/IssueRow";
import { WatchList } from "@/components/WatchList";
import { TeamBar } from "@/components/TeamBar";
import { NextSteps } from "@/components/NextSteps";
import { dayMonth } from "@/lib/format";
import { Info } from "@/components/icons";

type Props = {
  brief: Brief;
  meta: Meta;
  onOpenDetail: (issue: Issue) => void;
  onOpenQuote: (id: string) => void;
  onOpenMethod: () => void;
};

/**
 * One week's dashboard, complete: heading, hero, queue, watchlist, routing, next steps.
 * The pager mounts one of these per week and slides them sideways.
 */
export const DashboardPage = memo(function DashboardPage({
  brief,
  meta,
  onOpenDetail,
  onOpenQuote,
  onOpenMethod,
}: Props) {
  const issues = brief.top_issues ?? [];
  const [first, ...rest] = issues;
  const emerging = brief.emerging ?? [];
  const routed = (brief.routing ?? []).reduce((sum, r) => sum + r.count, 0);
  const region = brief.region;

  return (
    <div className="wrap">
      <div className="print-only print-head">
        <strong>Voice-of-Store — {region}</strong>
        <span>
          {brief.week_label} · generated {meta.generated_at?.slice(0, 10)}
        </span>
      </div>

      <section className="lede">
        <div>
          <h2>
            {region} <span>· {brief.week_label}</span>
          </h2>
          <p>
            {brief.volume.toLocaleString()} reports this week · {routed.toLocaleString()} need an owner ·{" "}
            {emerging.length === 0 ? "watchlist clear" : `${emerging.length} on the watchlist`}
          </p>
        </div>
      </section>

      <div className="content">
        <div className="col-main">
          {first ? (
            <>
              <PriorityHero
                issue={first}
                weekIndex={brief.week_index}
                onOpenDetail={onOpenDetail}
                onOpenQuote={onOpenQuote}
              />

              {rest.length > 0 && (
                <>
                  <div className="list-head">
                    <h3>Next priorities</h3>
                    <span>{rest.length} more issues, ranked</span>
                  </div>
                  <div className="rowlist">
                    {rest.map((issue, i) => (
                      <IssueRow
                        key={issue.issue_type_id}
                        issue={issue}
                        rank={i + 2}
                        weekIndex={brief.week_index}
                        onOpenDetail={onOpenDetail}
                      />
                    ))}
                  </div>
                </>
              )}
            </>
          ) : (
            <div className="empty-state">
              <span className="ico">
                <Info />
              </span>
              <p>No routable issues in {region} this week. Nothing to action.</p>
            </div>
          )}
        </div>

        <aside className="col-side">
          <WatchList emerging={emerging} onOpenQuote={onOpenQuote} />
          <TeamBar routing={brief.routing ?? []} />
          <NextSteps rule={meta.escalation_rule ?? ""} onOpenMethod={onOpenMethod} />
          <p className="caveat">
            Flags use feedback up to Sunday {dayMonth(brief.week_end)} ·{" "}
            <button className="link" onClick={onOpenMethod}>
              how this is scored
            </button>
          </p>
        </aside>
      </div>
    </div>
  );
});
