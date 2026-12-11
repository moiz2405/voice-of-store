"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, API_BASE } from "@/lib/api";
import type { Brief, FeedbackRow, Issue, Meta, Summary } from "@/lib/types";
import { PriorityHero } from "@/components/PriorityHero";
import { IssueRow } from "@/components/IssueRow";
import { WatchList } from "@/components/WatchList";
import { TeamBar } from "@/components/TeamBar";
import { NextSteps } from "@/components/NextSteps";
import { IssueDetail } from "@/components/IssueDetail";
import { FeedbackModal } from "@/components/FeedbackModal";
import { Methodology } from "@/components/Methodology";
import { dayMonth, weekLabel } from "@/lib/format";
import { ChevronLeft, ChevronRight, Info, LinkIcon, Printer } from "@/components/icons";

export default function Page() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [region, setRegion] = useState("");
  const [week, setWeek] = useState("");
  const [brief, setBrief] = useState<Brief | null>(null);
  const [row, setRow] = useState<FeedbackRow | null>(null);
  const [detail, setDetail] = useState<Issue | null>(null);
  const [showMethod, setShowMethod] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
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

  useEffect(() => {
    if (!region) return;
    let alive = true;
    (async () => {
      try {
        const b = await api.brief(region, week || undefined);
        if (!alive) return;
        setBrief(b);
        setError(null);
      } catch (e) {
        if (alive) setError((e as Error).message);
      }
    })();
    return () => {
      alive = false;
    };
  }, [region, week]);

  useEffect(() => {
    if (!region || !week) return;
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}?region=${encodeURIComponent(region)}&week=${week}`
    );
  }, [region, week]);

  const weekIndex = useMemo(() => meta?.weeks.findIndex((w) => w.week_start === week) ?? -1, [meta, week]);
  const stepWeek = useCallback(
    (delta: number) => {
      if (!meta || weekIndex < 0) return;
      const next = meta.weeks[weekIndex + delta];
      if (next) setWeek(next.week_start);
    },
    [meta, weekIndex]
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

  const volume = brief?.volume ?? 0;
  const routed = (brief?.routing ?? []).reduce((s, r) => s + r.count, 0);
  const emerging = brief?.emerging ?? [];
  const issues = brief?.top_issues ?? [];
  const [first, ...rest] = issues;
  const model = summary?.model?.holdout_metrics?.composite;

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

          <div className="tabs" role="group" aria-label="Region">
            {(meta?.regions ?? []).map((r) => (
              <button key={r} aria-pressed={r === region} onClick={() => setRegion(r)}>
                {r}
              </button>
            ))}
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
        <div className="print-only print-head">
          <strong>Voice-of-Store — {region}</strong>
          <span>
            {brief?.week_label} · generated {meta?.generated_at?.slice(0, 10)}
          </span>
        </div>

        <section className="lede">
          <div>
            <h2>
              {region} <span>· {brief?.week_label ?? ""}</span>
            </h2>
            <p>
              {volume.toLocaleString()} reports this week · {routed.toLocaleString()} need an owner ·{" "}
              {emerging.length === 0 ? "watchlist clear" : `${emerging.length} on the watchlist`}
            </p>
          </div>

          <div className="weekbar">
            <button
              className="iconbtn"
              onClick={() => stepWeek(-1)}
              disabled={weekIndex <= 0}
              aria-label="Previous week"
              title="Previous week (←)"
            >
              <ChevronLeft />
            </button>
            <span className="weekpick">
              <select value={week} onChange={(e) => setWeek(e.target.value)} aria-label="Week">
                {(meta?.weeks ?? []).map((w) => (
                  <option key={w.week_start} value={w.week_start}>
                    {weekLabel(w.week_start, w.week_end)} · W{w.week_index}
                  </option>
                ))}
              </select>
              <span className="caret" aria-hidden="true">
                ▾
              </span>
            </span>
            <button
              className="iconbtn"
              onClick={() => stepWeek(1)}
              disabled={!meta || weekIndex >= (meta.weeks.length ?? 0) - 1}
              aria-label="Next week"
              title="Next week (→)"
            >
              <ChevronRight />
            </button>
          </div>
        </section>

        <div className="content">
          <div className="col-main">
            {first ? (
              <>
                <PriorityHero
                  issue={first}
                  weekIndex={brief?.week_index ?? 0}
                  onOpenDetail={setDetail}
                  onOpenQuote={openQuote}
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
                          weekIndex={brief?.week_index ?? 0}
                          onOpenDetail={setDetail}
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
            <WatchList emerging={emerging} onOpenQuote={openQuote} />
            <TeamBar routing={brief?.routing ?? []} />
            <NextSteps rule={meta?.escalation_rule ?? ""} onOpenMethod={() => setShowMethod(true)} />
            <p className="caveat">
              Flags use feedback up to Sunday {brief?.week_end ? dayMonth(brief.week_end) : ""} ·{" "}
              <button className="link" onClick={() => setShowMethod(true)}>
                how this is scored
              </button>
            </p>
          </aside>
        </div>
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

      <IssueDetail issue={detail} weekIndex={brief?.week_index ?? 0} onClose={() => setDetail(null)} onOpenQuote={openQuote} />
      <FeedbackModal row={row} onClose={() => setRow(null)} />
      {showMethod && <Methodology summary={summary} onClose={() => setShowMethod(false)} />}
    </div>
  );
}


