"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, API_BASE } from "@/lib/api";
import type { Brief, FeedbackRow, FlagRow, Issue, Meta, Summary } from "@/lib/types";
import { WeekRail } from "@/components/WeekRail";
import { WeekPager } from "@/components/WeekPager";
import { RegionCompass } from "@/components/RegionCompass";
import { DashboardPage } from "@/components/DashboardPage";
import { IssueDetail } from "@/components/IssueDetail";
import { FeedbackModal } from "@/components/FeedbackModal";
import { Methodology } from "@/components/Methodology";
import { weekLabel } from "@/lib/format";
import { Info, LinkIcon, Printer } from "@/components/icons";

export default function Page() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [region, setRegion] = useState("");
  const [week, setWeek] = useState("");
  const [regionBriefs, setRegionBriefs] = useState<Record<string, Record<string, Brief>>>({});
  const [flags, setFlags] = useState<FlagRow[]>([]);
  const [row, setRow] = useState<FeedbackRow | null>(null);
  const [detail, setDetail] = useState<Issue | null>(null);
  const [showMethod, setShowMethod] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [briefsError, setBriefsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const m = await api.meta();
        if (!alive) return;
        setMeta(m);
        const params = new URLSearchParams(window.location.search);
        const urlRegion = params.get("region");
        const urlWeek = params.get("week");
        setRegion(urlRegion && m.regions.includes(urlRegion) ? urlRegion : (m.regions[0] ?? "Central"));
        const validWeek = urlWeek && m.weeks.some((w) => w.week_start === urlWeek);
        setWeek(validWeek ? (urlWeek as string) : (m.weeks[m.weeks.length - 1]?.week_start ?? ""));
        api.summary().then(setSummary).catch(() => undefined);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // One request per region; every week of that region is cached, so paging
  // never waits on the network and switching back is instant.
  useEffect(() => {
    if (!region || regionBriefs[region]) return;
    let alive = true;
    setBriefsError(null);
    api
      .briefs(region)
      .then((r) => {
        if (!alive) return;
        setRegionBriefs((prev) => ({ ...prev, [region]: r.weeks }));
      })
      .catch((e) => {
        if (alive) setBriefsError((e as Error).message);
      });
    return () => {
      alive = false;
    };
  }, [region, regionBriefs]);

  useEffect(() => {
    if (!region) return;
    let alive = true;
    setFlags([]);
    api
      .flags(region)
      .then((r) => {
        if (alive) setFlags(r.flags);
      })
      .catch(() => {
        if (alive) setFlags([]);
      });
    return () => {
      alive = false;
    };
  }, [region]);

  useEffect(() => {
    if (!region || !week) return;
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}?region=${encodeURIComponent(region)}&week=${week}`
    );
  }, [region, week]);

  const weeks = useMemo(() => meta?.weeks ?? [], [meta]);
  const weekKeys = useMemo(() => weeks.map((w) => w.week_start), [weeks]);
  const weekIndex = useMemo(() => weeks.findIndex((w) => w.week_start === week), [weeks, week]);
  const flagsByWeek = useMemo(() => {
    const map: Record<string, number> = {};
    for (const flag of flags) map[flag.as_of_week_start] = (map[flag.as_of_week_start] ?? 0) + 1;
    return map;
  }, [flags]);

  const stepWeek = useCallback(
    (delta: number) => {
      if (weekIndex < 0) return;
      const next = weeks[weekIndex + delta];
      if (next) setWeek(next.week_start);
    },
    [weeks, weekIndex]
  );

  const navigateToIndex = useCallback(
    (i: number) => {
      const target = weeks[i];
      if (target) setWeek(target.week_start);
    },
    [weeks]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "SELECT" || tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "Escape") {
        setRow(null);
        setDetail(null);
        setShowMethod(false);
      }
      if (!detail && !row && !showMethod) {
        if (e.key === "ArrowLeft") stepWeek(-1);
        if (e.key === "ArrowRight") stepWeek(1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stepWeek, detail, row, showMethod]);

  const openQuote = useCallback(async (id: string) => {
    try {
      setRow(await api.feedbackRow(id));
    } catch {
      setRow(null);
    }
  }, []);

  const openMethod = useCallback(() => setShowMethod(true), []);

  const copyLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* the URL is already in the address bar */
    }
  }, []);

  if (loading) {
    return (
      <div className="app">
        <header className="topbar">
          <div className="wrap topbar-inner">
            <div className="brand">
              <span className="mark">
                <span />
              </span>
              <h1>Voice-of-Store</h1>
            </div>
          </div>
        </header>
        <div className="wrap">
          <div className="sk" style={{ width: 300, height: 30, margin: "30px 0 12px" }} />
          <div className="sk" style={{ width: 440, height: 14 }} />
          <div className="sk sk-card" style={{ marginTop: 28, height: 210 }} />
          <div className="sk sk-row" />
          <div className="sk sk-row" />
        </div>
      </div>
    );
  }

  if (error && !meta) {
    return (
      <div className="app">
        <main className="wrap" style={{ paddingTop: 40 }}>
          <div className="notice">
            <h3>The API is not reachable</h3>
            <p>
              The dashboard reads the artefacts served at <code>{API_BASE}</code>. Start it from the project root:
            </p>
            <pre>uvicorn FULL_CODE.app.api.main:app --port 8000</pre>
            <p>If the artefacts are missing, build them first:</p>
            <pre>python FULL_CODE/pipeline.py{"\n"}python FULL_CODE/evaluate.py{"\n"}python FULL_CODE/brief.py</pre>
            <p className="tiny">Details: {error}</p>
            <div className="modal-actions" style={{ justifyContent: "flex-start" }}>
              <button className="btn btn-primary" onClick={() => window.location.reload()}>
                Retry
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const model = summary?.model?.holdout_metrics?.composite;
  const weeksData = region ? regionBriefs[region] : undefined;
  const currentBrief = weeksData?.[week];

  return (
    <div className="app">
      <header className="topbar">
        <div className="wrap topbar-inner">
          <div className="brand">
            <span className="mark">
              <span />
            </span>
            <h1>Voice-of-Store</h1>
          </div>

          <div className="spacer" />

          <button className="modelchip" onClick={() => setShowMethod(true)} title="Model performance and method">
            <span className="k">Model</span>
            <span className="v">{model ? model.toFixed(2) : "—"}</span>
            <Info />
          </button>

          <div className="actions">
            {copied && (
              <span className="toast" role="status" aria-live="polite">
                Link copied
              </span>
            )}
            <button className="btn btn-ghost" onClick={copyLink} title="Copy a link to this region and week">
              <LinkIcon />
            </button>
            <button className="btn btn-ghost" onClick={() => window.print()} title="Print this week as a one-page brief">
              <Printer />
            </button>
          </div>
        </div>
      </header>

      <div className="wrap">
        <div className="nav-deck">
          <RegionCompass
            regions={meta?.regions ?? []}
            value={region}
            onChange={setRegion}
          />
          <WeekRail
            weeks={weeks}
            value={week}
            onChange={setWeek}
            flagsByWeek={flagsByWeek}
            totalFlags={flags.length}
          />
        </div>
      </div>

      <div className="region-view" key={region}>
        {weeksData ? (
          <WeekPager
            items={weekKeys}
            index={Math.max(0, weekIndex)}
            onIndexChange={navigateToIndex}
            label={(i) => `Week ${weeks[i]?.week_index}, ${weekLabel(weeks[i]?.week_start ?? "", weeks[i]?.week_end ?? "")}`}
            renderItem={(i) => {
              const w = weeks[i];
              const brief = weeksData[w.week_start];
              if (!brief) {
                return (
                  <div className="wrap" aria-busy="true">
                    <div className="sk" style={{ width: 300, height: 30, margin: "30px 0 12px" }} />
                    <div className="sk" style={{ width: 440, height: 14 }} />
                    <div className="sk sk-card" style={{ marginTop: 28, height: 210 }} />
                    <div className="sk sk-row" />
                  </div>
                );
              }
              return (
                <DashboardPage
                  brief={brief}
                  meta={meta as Meta}
                  onOpenDetail={setDetail}
                  onOpenQuote={openQuote}
                  onOpenMethod={openMethod}
                />
              );
            }}
          />
        ) : (
          <div className="wrap">
            {briefsError ? (
              <div className="notice" style={{ marginTop: 4 }}>
                <h3>Could not load this region&apos;s weeks</h3>
                <p>{briefsError}</p>
                <div className="modal-actions" style={{ justifyContent: "flex-start" }}>
                  <button className="btn btn-primary" onClick={() => window.location.reload()}>
                    Retry
                  </button>
                </div>
              </div>
            ) : (
              <div aria-busy="true">
                <div className="sk" style={{ width: 300, height: 30, margin: "30px 0 12px" }} />
                <div className="sk" style={{ width: 440, height: 14 }} />
                <div className="sk sk-card" style={{ marginTop: 28, height: 210 }} />
                <div className="sk sk-row" />
              </div>
            )}
          </div>
        )}
      </div>

      <footer className="footer">
        <div className="wrap footer-inner">
          <p>
            Synthetic data for ZENITH ’26 · {meta?.counts.feedback_total.toLocaleString()} records ·{" "}
            {meta?.counts.stores} stores · {meta?.counts.weeks} weeks
          </p>
          <div className="links">
            <button className="link" onClick={() => setShowMethod(true)}>
              Method &amp; limits
            </button>
          </div>
        </div>
      </footer>

      <IssueDetail
        issue={detail}
        weekIndex={currentBrief?.week_index ?? 0}
        onClose={() => setDetail(null)}
        onOpenQuote={openQuote}
      />
      <FeedbackModal row={row} onClose={() => setRow(null)} />
      {showMethod && <Methodology summary={summary} onClose={() => setShowMethod(false)} />}
    </div>
  );
}
