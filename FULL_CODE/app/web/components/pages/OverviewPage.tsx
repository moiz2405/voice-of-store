"use client";

import { useCallback, useMemo } from "react";
import Link from "next/link";
import type { Brief, Issue, Meta } from "@/lib/types";
import { useDashboard } from "@/components/DashboardContext";
import { WeekRail } from "@/components/WeekRail";
import { WeekPager } from "@/components/WeekPager";
import { IssueFan } from "@/components/IssueFan";
import { Sparkline } from "@/components/Sparkline";
import { WatchList } from "@/components/WatchList";
import { TeamBar } from "@/components/TeamBar";
import { NextSteps } from "@/components/NextSteps";
import { ArrowUpRight } from "@/components/icons";
import { dayMonth, weekLabel } from "@/lib/format";
import { withContext } from "@/lib/nav";
import {
  SEVERITY_LABEL,
  SEVERITY_ORDER,
  aggregateStores,
  historyLabels,
  shortStoreName,
} from "@/lib/views";

type WeekProps = {
  brief: Brief;
  meta: Meta;
  onOpenDetail: (issue: Issue) => void;
  onOpenQuote: (id: string) => void;
};

function OverviewWeek({ brief, meta, onOpenDetail, onOpenQuote }: WeekProps) {
  const issues = brief.top_issues ?? [];
  const emerging = brief.emerging ?? [];
  const routed = (brief.routing ?? []).reduce((sum, r) => sum + r.count, 0);

  const history = brief.volume_history ?? [];
  const volumeLabels = historyLabels(history, brief.week_index);
  const volumeDelta = brief.volume - brief.volume_prev;
  const average = history.length ? Math.round(history.reduce((s, n) => s + n, 0) / history.length) : 0;

  const severityMix = brief.severity_mix ?? { critical: 0, high: 0, medium: 0, low: 0 };
  const severityTotal = SEVERITY_ORDER.reduce((sum, k) => sum + (severityMix[k] ?? 0), 0) || 1;

  const hotspots = aggregateStores(brief)
    .filter((store) => store.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);

  return (
    <div className="overview-week">
      <div className="print-only print-head">
        <strong>
          Voice-of-Store — {brief.region}
        </strong>
        <span>
          {brief.week_label} · generated {meta.generated_at?.slice(0, 10)}
        </span>
      </div>

      <section className="lede overview-lede">
        <div>
          <h2>
            {brief.region} <span>· {brief.week_label}</span>
          </h2>
          <p>
            {brief.volume.toLocaleString()} reports this week ·{" "}
            {(brief.actionable_count ?? routed).toLocaleString()} actionable need an owner ·{" "}
            {emerging.length === 0
              ? "no emerging issues"
              : `${emerging.length} emerging issue${emerging.length === 1 ? "" : "s"} flagged`}
          </p>
        </div>
      </section>

      <section className="fan-section" aria-labelledby="fan-title">
        <div className="section-head">
          <div>
            <span className="section-eyebrow">Top 5 this week</span>
            <h3 id="fan-title">The issues to look at first</h3>
          </div>
          <Link
            href={withContext("/issues", brief.region, brief.week_start)}
            className="section-link"
          >
            All issues <ArrowUpRight />
          </Link>
        </div>
        <IssueFan
          issues={issues}
          weekIndex={brief.week_index}
          onOpenDetail={onOpenDetail}
          region={brief.region}
          week={brief.week_start}
        />
      </section>

      <div className="content overview-analytics">
        <div className="col-main">
          <div className="analytics-row">
            <section className="analytics-card">
              <div className="side-head">
                <h3>Feedback volume</h3>
                <span className="side-count">
                  {history.length ? `last ${history.length} week${history.length === 1 ? "" : "s"}` : "—"}
                </span>
              </div>
              <div className="analytics-big">
                <b>{brief.volume.toLocaleString()}</b>
                <span className={volumeDelta > 0 ? "delta up" : volumeDelta < 0 ? "delta down" : "delta"}>
                  {volumeDelta === 0
                    ? "flat vs last week"
                    : `${volumeDelta > 0 ? "+" : "\u2212"}${Math.abs(volumeDelta)} vs last week`}
                </span>
              </div>
              <p className="analytics-sub">
                Weekly average {average.toLocaleString()} reports over this window.
              </p>
              <div className="analytics-spark">
                <Sparkline
                  data={history}
                  labels={volumeLabels}
                  width={280}
                  height={150}
                  unit=" reports"
                  showAxes
                />
              </div>
            </section>

            <section className="analytics-card">
              <div className="side-head">
                <h3>Severity mix</h3>
                <span className="side-count">{severityTotal.toLocaleString()} reports</span>
              </div>
              <div className="mixbar" role="img" aria-label="Severity distribution of this week's reports">
                {SEVERITY_ORDER.map((k) =>
                  severityMix[k] ? (
                    <i key={k} className={k} style={{ width: `${(severityMix[k] / severityTotal) * 100}%` }} />
                  ) : null
                )}
              </div>
              <div className="mixgrid">
                {SEVERITY_ORDER.map((k) => (
                  <div className="row-s" key={k}>
                    <span className={`sw ${k}`} />
                    <span className="name">{SEVERITY_LABEL[k]}</span>
                    <span className="val">{severityMix[k] ?? 0}</span>
                    <span className="pct">{(((severityMix[k] ?? 0) / severityTotal) * 100).toFixed(0)}%</span>
                  </div>
                ))}
              </div>
              <p className="analytics-note">
                Critical and high issues follow the escalation policy on the right.
              </p>
            </section>
          </div>

          <section className="analytics-card store-hotspots">
            <div className="side-head">
              <h3>Stores mentioned most</h3>
              <Link href={withContext("/stores", brief.region, brief.week_start)} className="analytics-link">
                All stores <ArrowUpRight />
              </Link>
            </div>
            {hotspots.length === 0 ? (
              <p className="side-empty">No store was named in this week&apos;s top issues.</p>
            ) : (
              <div className="hotspot-list">
                {hotspots.map((store) => (
                  <div className="hotspot-row" key={store.store_id}>
                    <div className="hotspot-name">
                      <b>{store.store_name}</b>
                      <span>
                        {store.format ? shortStoreName(store.format) : "Format not listed"} ·{" "}
                        {store.issues.length} top issue{store.issues.length === 1 ? "" : "s"}
                      </span>
                    </div>
                    <div className="hotspot-count">
                      <b>{store.count}</b>
                      <span>reports</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="col-side">
          <WatchList emerging={emerging} onOpenQuote={onOpenQuote} />
          <TeamBar routing={brief.routing ?? []} />
          <NextSteps rule={meta.escalation_rule ?? ""} />
          <p className="caveat">Flags use feedback up to Sunday {dayMonth(brief.week_end)}.</p>
        </aside>
      </div>
    </div>
  );
}

export function OverviewPage() {
  const d = useDashboard();
  const weeks = d.weeks;
  const setWeek = d.setWeek;
  const weekKeys = useMemo(() => weeks.map((w) => w.week_start), [weeks]);
  const goToIndex = useCallback(
    (i: number) => {
      const target = weeks[i];
      if (target) setWeek(target.week_start);
    },
    [weeks, setWeek]
  );

  if (!d.brief || !d.weeksData) return null;

  return (
    <div className="page overview-page">
      <div className="overview-rail">
        <WeekRail
          weeks={weeks}
          value={d.week}
          onChange={d.setWeek}
          flagsByWeek={d.flagsByWeek}
          totalFlags={d.totalFlags}
          flagsStatus={d.flagsStatus}
          flagsError={d.flagsError}
          onRetryFlags={d.retryFlags}
        />
      </div>

      <WeekPager
        items={weekKeys}
        index={Math.max(0, d.weekIndex)}
        onIndexChange={goToIndex}
        label={(i) => `Week ${weeks[i]?.week_index}, ${weekLabel(weeks[i]?.week_start ?? "", weeks[i]?.week_end ?? "")}`}
        renderItem={(i) => {
          const w = weeks[i];
          const brief = w ? d.weeksData?.[w.week_start] : undefined;
          if (!brief) {
            return (
              <div aria-busy="true">
                <div className="sk" style={{ width: 300, height: 30, margin: "18px 0 12px" }} />
                <div className="sk" style={{ width: 440, height: 14 }} />
                <div className="sk sk-card" style={{ marginTop: 28, height: 210 }} />
                <div className="sk sk-row" />
              </div>
            );
          }
          return (
            <OverviewWeek
              brief={brief}
              meta={d.meta}
              onOpenDetail={d.openDetail}
              onOpenQuote={d.openQuote}
            />
          );
        }}
      />
    </div>
  );
}
