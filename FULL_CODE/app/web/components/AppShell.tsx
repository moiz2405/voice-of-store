"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { api, API_BASE } from "@/lib/api";
import type { Brief, FeedbackRow, FlagsEntry, FlagsStatus, Issue, Meta, Summary } from "@/lib/types";
import { DashboardContext } from "./DashboardContext";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { IssueDetail } from "./IssueDetail";
import { FeedbackModal } from "./FeedbackModal";

const COLLAPSED_KEY = "vos:sidebar-collapsed";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<BootScreen />}>
      <AppShellInner>{children}</AppShellInner>
    </Suspense>
  );
}

function BootScreen() {
  return (
    <div className="boot-screen" aria-busy="true" aria-label="Loading Voice-of-Store">
      <div className="boot-brand">
        <span className="mark">
          <span />
        </span>
        <span className="brand-name">Voice-of-Store</span>
      </div>
      <div className="sk" style={{ width: "min(420px, 80vw)", height: 16 }} />
      <div className="sk sk-card" style={{ width: "min(760px, 88vw)", height: 220, marginTop: 14 }} />
    </div>
  );
}

function PageSkeleton() {
  return (
    <div className="page" aria-busy="true">
      <div className="sk" style={{ width: 280, height: 30, margin: "6px 0 12px" }} />
      <div className="sk" style={{ width: 430, height: 14 }} />
      <div className="sk sk-card" style={{ marginTop: 26, height: 210 }} />
      <div className="sk sk-row" />
      <div className="sk sk-row" />
    </div>
  );
}

function AppShellInner({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchKey = searchParams.toString();

  const [meta, setMeta] = useState<Meta | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [region, setRegionState] = useState("");
  const [week, setWeekState] = useState("");
  const [regionBriefs, setRegionBriefs] = useState<Record<string, Record<string, Brief>>>({});
  const [flagsByRegion, setFlagsByRegion] = useState<Record<string, FlagsEntry>>({});
  const flagsByRegionRef = useRef<Record<string, FlagsEntry>>({});
  const flagsReq = useRef<Record<string, number>>({});
  const [flagsTick, setFlagsTick] = useState(0);
  const [briefsTick, setBriefsTick] = useState(0);
  const [row, setRow] = useState<FeedbackRow | null>(null);
  const [detail, setDetail] = useState<Issue | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [briefsError, setBriefsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // First load: read the URL once, validate it against the metadata, and fall
  // back to the first region and latest week when the URL has no valid context.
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
        setRegionState(urlRegion && m.regions.includes(urlRegion) ? urlRegion : (m.regions[0] ?? "Central"));
        const validWeek = urlWeek && m.weeks.some((w) => w.week_start === urlWeek);
        setWeekState(validWeek ? (urlWeek as string) : (m.weeks[m.weeks.length - 1]?.week_start ?? ""));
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

  // Restore the sidebar preference (client-only to avoid a hydration mismatch).
  useEffect(() => {
    try {
      if (window.localStorage.getItem(COLLAPSED_KEY) === "1") setCollapsed(true);
    } catch {
      /* storage may be unavailable */
    }
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        /* storage may be unavailable */
      }
      return next;
    });
  }, []);

  // One request per region; every week of that region is cached, so switching
  // weeks or pages never waits on the network and coming back is instant.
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
  }, [region, regionBriefs, briefsTick]);

  const setFlagsEntry = useCallback((r: string, entry: FlagsEntry) => {
    flagsByRegionRef.current = { ...flagsByRegionRef.current, [r]: entry };
    setFlagsByRegion(flagsByRegionRef.current);
  }, []);

  useEffect(() => {
    if (!region) return;
    // ready entries are cached; loading/error entries are retried on demand
    if (flagsByRegionRef.current[region]?.status === "ready") return;
    const req = (flagsReq.current[region] ?? 0) + 1;
    flagsReq.current[region] = req;
    const isCurrent = () => flagsReq.current[region] === req;
    setFlagsEntry(region, { status: "loading", flags: [] });
    api
      .flags(region)
      .then((r) => {
        if (isCurrent()) setFlagsEntry(region, { status: "ready", flags: r.flags });
      })
      .catch((e) => {
        if (!isCurrent()) return;
        setFlagsEntry(region, {
          status: "error",
          flags: [],
          error: (e as Error).message || "Could not load emerging issue flags",
        });
      });
    return () => {
      // invalidate an in-flight request when the region changes or the shell unmounts
      if (isCurrent()) flagsReq.current[region] = req + 1;
    };
  }, [region, flagsTick, setFlagsEntry]);

  const retryFlags = useCallback(() => {
    if (!region) return;
    const next = { ...flagsByRegionRef.current };
    delete next[region];
    flagsByRegionRef.current = next;
    setFlagsByRegion(next);
    setFlagsTick((t) => t + 1);
  }, [region]);

  const regionRef = useRef(region);
  regionRef.current = region;
  const weekRef = useRef(week);
  weekRef.current = week;

  // URL -> state: handles back/forward and links that carry a different region
  // or week. Runs only when the query string (or metadata) changes, so local
  // region/week changes are not overwritten while the URL catches up.
  useEffect(() => {
    if (!meta) return;
    const params = new URLSearchParams(searchKey);
    const urlRegion = params.get("region");
    const urlWeek = params.get("week");
    if (urlRegion && meta.regions.includes(urlRegion) && urlRegion !== regionRef.current) {
      setRegionState(urlRegion);
    }
    if (urlWeek && meta.weeks.some((w) => w.week_start === urlWeek) && urlWeek !== weekRef.current) {
      setWeekState(urlWeek);
    }
  }, [searchKey, meta]);

  // State -> URL: keeps region and week in the query string on every route.
  useEffect(() => {
    if (!region || !week) return;
    const params = new URLSearchParams(searchKey);
    if (params.get("region") === region && params.get("week") === week) return;
    const next = new URLSearchParams(searchKey);
    next.set("region", region);
    next.set("week", week);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }, [region, week, pathname, searchKey, router]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const setRegion = useCallback((next: string) => setRegionState(next), []);
  const setWeek = useCallback((next: string) => setWeekState(next), []);

  const weeks = useMemo(() => meta?.weeks ?? [], [meta]);
  const weekIndex = useMemo(() => weeks.findIndex((w) => w.week_start === week), [weeks, week]);

  const weeksData = region ? regionBriefs[region] : undefined;
  const currentBrief = weeksData?.[week] ?? null;
  const flagsEntry = region ? flagsByRegion[region] : undefined;
  const flags = flagsEntry?.flags ?? [];
  const flagsStatus: FlagsStatus = flagsEntry?.status ?? "loading";
  const flagsError =
    flagsStatus === "error" ? (flagsEntry?.error ?? "Could not load emerging issue flags") : null;

  const flagsByWeek = useMemo(() => {
    const map: Record<string, number> = {};
    for (const flag of flags) {
      map[flag.as_of_week_start] = (map[flag.as_of_week_start] ?? 0) + 1;
    }
    return map;
  }, [flags]);

  const stepWeek = useCallback(
    (delta: number) => {
      if (weekIndex < 0) return;
      const next = weeks[weekIndex + delta];
      if (next) setWeekState(next.week_start);
    },
    [weeks, weekIndex]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setRow(null);
        setDetail(null);
        setMobileOpen(false);
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "SELECT" || tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable) return;
      if (!detail && !row) {
        if (e.key === "ArrowLeft") stepWeek(-1);
        if (e.key === "ArrowRight") stepWeek(1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stepWeek, detail, row]);

  const quoteReq = useRef(0);
  const openQuote = useCallback(async (id: string) => {
    const req = ++quoteReq.current;
    try {
      const next = await api.feedbackRow(id);
      if (quoteReq.current === req) setRow(next);
    } catch {
      if (quoteReq.current === req) setRow(null);
    }
  }, []);

  const contextValue = useMemo(() => {
    if (!meta) return null;
    return {
      meta,
      summary,
      region,
      week,
      weeks,
      weekIndex,
      brief: currentBrief,
      weeksData,
      flags,
      flagsStatus,
      flagsError,
      retryFlags,
      flagsByWeek,
      totalFlags: flags.length,
      setRegion,
      setWeek,
      stepWeek,
      openDetail: setDetail,
      openQuote,
    };
  }, [
    meta,
    summary,
    region,
    week,
    weeks,
    weekIndex,
    currentBrief,
    weeksData,
    flags,
    flagsStatus,
    flagsError,
    retryFlags,
    flagsByWeek,
    setRegion,
    setWeek,
    stepWeek,
    openQuote,
  ]);

  if (loading) return <BootScreen />;

  if (!meta || !contextValue) {
    return (
      <div className="boot-error">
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

  return (
    <DashboardContext.Provider value={contextValue}>
      <div className={`shell${collapsed ? " is-collapsed" : ""}`}>
        {mobileOpen && (
          <button
            type="button"
            className="sidebar-backdrop"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          />
        )}

        <Sidebar
          region={region}
          week={week}
          collapsed={collapsed}
          mobileOpen={mobileOpen}
          onToggleCollapsed={toggleCollapsed}
          onCloseMobile={() => setMobileOpen(false)}
        />

        <div className="main">
          <Topbar onOpenMobile={() => setMobileOpen(true)} />

          <div className="main-content">
            {currentBrief ? (
              <div className="region-view" key={region}>
                {children}
              </div>
            ) : briefsError ? (
              <div className="page">
                <div className="notice" style={{ marginTop: 8 }}>
                  <h3>Could not load this region&apos;s weeks</h3>
                  <p>{briefsError}</p>
                  <div className="modal-actions" style={{ justifyContent: "flex-start" }}>
                    <button
                      className="btn btn-primary"
                      onClick={() => {
                        setBriefsError(null);
                        setBriefsTick((t) => t + 1);
                      }}
                    >
                      Retry
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <PageSkeleton />
            )}
          </div>

          <footer className="footer">
            <div className="wrap footer-inner">
              <p>
                Synthetic data for ZENITH ’26 · {meta.counts.feedback_total.toLocaleString()} records ·{" "}
                {meta.counts.stores} stores · {meta.counts.weeks} weeks
              </p>
            </div>
          </footer>
        </div>

        <IssueDetail
          issue={detail}
          weekIndex={currentBrief?.week_index ?? 0}
          onClose={() => setDetail(null)}
          onOpenQuote={openQuote}
        />
        <FeedbackModal row={row} onClose={() => setRow(null)} />
      </div>
    </DashboardContext.Provider>
  );
}
