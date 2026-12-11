"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, API_BASE } from "@/lib/api";
import type { Brief, FeedbackRow, Issue, Meta, Severity, Summary } from "@/lib/types";
import { IssueCard } from "@/components/IssueCard";
import { IssueDetail } from "@/components/IssueDetail";
import { EmergingPanel } from "@/components/EmergingPanel";
import { RoutingPanel } from "@/components/RoutingPanel";
import { SeverityPanel } from "@/components/SeverityPanel";
import { FeedbackModal } from "@/components/FeedbackModal";
import { Methodology } from "@/components/Methodology";
import { Sparkline } from "@/components/Sparkline";
import { dayMonth, signed, weekLabel } from "@/lib/format";
import { ChevronLeft, ChevronRight, Info, LinkIcon, Printer } from "@/components/icons";

const SEV_ORDER: Severity[] = ["low", "medium", "high", "critical"];
const OWNERS = ["Store Ops", "Supply Chain", "Merchandising", "Digital", "HR"];

export default function Page() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [region, setRegion] = useState("");
  const [week, setWeek] = useState("");
  const [brief, setBrief] = useState<Brief | null>(null);
  const [row, setRow] = useState<FeedbackRow | null>(null);
  const [detail, setDetail] = useState<Issue | null>(null);
  const [showMethod, setShowMethod] = useState(false);
  const [owner, setOwner] = useState("all");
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
          <div className="hero">
            <div className="sk" style={{ width: 320, height: 34, margin: "18px 0 10px" }} />
            <div className="sk" style={{ width: 460, height: 16 }} />
          </div>
          <div className="stats">
            {[0, 1, 2, 3].map((i) => (
              <div className="stat" key={i}>
                <div className="sk" style={{ height: 12, width: 90 }} />
                <div className="sk" style={{ height: 26, width: 70, marginTop: 10 }} />
              </div>
            ))}
          </div>
          <div className="content">
            <div className="col-main">
              {[0, 1, 2].map((i) => (
                <div className="sk sk-row" key={i} />
              ))}
            </div>
            <aside className="col-side">
              <div className="sk sk-card" />
              <div className="sk sk-card" style={{ height: 140 }} />
            </aside>
          </div>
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
  const prevVolume = brief?.volume_prev ?? 0;
  const volumeHistory = brief?.volume_history ?? [];
  const volumeLabels = volumeHistory.map((_, i) => `W${(brief?.week_index ?? 0) - (volumeHistory.length - 1 - i)}`);
  const routed = (brief?.routing ?? []).reduce((s, r) => s + r.count, 0);
  const emerging = brief?.emerging ?? [];
  const allIssues = brief?.top_issues ?? [];

  const ownerCounts = new Map<string, number>();
  for (const issue of allIssues) {
    ownerCounts.set(issue.owner_function, (ownerCounts.get(issue.owner_function) ?? 0) + 1);
  }
  const owners = [...OWNERS];
  for (const issue of allIssues) if (!owners.includes(issue.owner_function)) owners.push(issue.owner_function);
  const issues = owner === "all" ? allIssues : allIssues.filter((i) => i.owner_function === owner);

  const worst = brief?.severity_mix
    ? SEV_ORDER.slice()
        .reverse()
        .find((s) => (brief.severity_mix[s] ?? 0) > 0)
    : undefined;
  const worstCount = worst && brief ? brief.severity_mix[worst] : 0;
  const routedShare = volume ? Math.round((routed / volume) * 100) : 0;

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

          <div className="quality">
            <div className="q" title="Scores our predictions against the labels we trained on">
              <span className="k">Primary</span>
              <span className="v">{summary ? summary.primary_score.toFixed(3) : "—"}</span>
            </div>
            <div className="q" title="Held-out classification, weeks 1–10 → 11–13">
              <span className="k">Held-out</span>
              <span className="v">{summary?.model?.holdout_metrics?.composite.toFixed(3) ?? "—"}</span>
            </div>
            <div className="q" title="Lead time on the public incident">
              <span className="k">Lead</span>
              <span className="v">
                +1<em> wk</em>
              </span>
            </div>
          </div>

          <div className="actions">
            {copied && (
              <span className="toast" role="status" aria-live="polite">
                Link copied
              </span>
            )}
            <button className="btn btn-ghost" onClick={copyLink} title="Copy a link to this region and week">
              <LinkIcon />
            </button>
            <button className="btn btn-ghost" onClick={() => setShowMethod(true)} title="How the numbers are produced">
              <Info />
              Method
            </button>
            <button className="btn btn-secondary" onClick={() => window.print()} title="Print this region-week as a one-page brief">
              <Printer />
              Print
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

        <section className="hero">
          <div className="hero-top">
            <div>
              <h2>
                {region} <span>· {brief?.week_label ?? ""}</span>
              </h2>
              <p>
                Everything customers and staff reported this week — ranked by impact, routed to the team that
                owns it.
              </p>
            </div>

            <div className="weekbar">
              <button
                className="iconbtn"
                onClick={() => stepWeek(-1)}
                disabled={weekIndex <= 0}
                aria-label="Previous week"
                title="Previous week"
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
                title="Next week"
              >
                <ChevronRight />
              </button>
              <span className="tiny" style={{ marginLeft: 6, whiteSpace: "nowrap" }}>
                {brief?.week_end ? `flags as of Sun ${dayMonth(brief.week_end)}` : ""}
              </span>
            </div>
          </div>
        </section>

        <section className="stats">
          <div className="stat">
            <div className="k">Feedback</div>
            <div className="v num">
              {volume.toLocaleString()}
              <small>{signed(volume - prevVolume)} vs last week</small>
            </div>
            <div className="foot">
              <span className="note">12-week trend</span>
              <Sparkline data={volumeHistory} labels={volumeLabels} width={92} height={20} unit=" reports" />
            </div>
          </div>

          <div className="stat">
            <div className="k">Needs an owner</div>
            <div className="v num">
              {routed.toLocaleString()}
              <small>{routedShare}% of feedback</small>
            </div>
            <div className="foot">
              <span className="note">praise and chatter excluded</span>
            </div>
          </div>

          <div className="stat">
            <div className="k">On the watchlist</div>
            <div className="v num">
              {emerging.length}
              <small>{emerging.length === 1 ? "flag" : "flags"}</small>
            </div>
            <div className="foot">
              <span className="note">
                {emerging.length === 0
                  ? "nothing rising unusually"
                  : emerging.length === 1
                    ? emerging[0].store_name.replace("Saffron ", "")
                    : `at ${new Set(emerging.map((e) => e.store_id)).size} stores`}
              </span>
            </div>
          </div>

          <div className="stat">
            <div className="k">Most severe</div>
            <div className="v">
              <span className={`sev ${worst ?? "low"}`} style={{ fontSize: 12, verticalAlign: "middle" }}>
                {worst ?? "—"}
              </span>
              <small>{worstCount} records</small>
            </div>
            <div className="foot">
              <span className="note">policy floor applied</span>
            </div>
          </div>
        </section>

        <div className="content">
          <div className="col-main">
            <div className="section-head">
              <div>
                <h3>Priorities this week</h3>
                <div className="sub">
                  Ranked by how many customers are affected, how serious it is, and how fast it is moving.
                </div>
              </div>
              <div className="section-tools">
                <div className="legend">
                  {SEV_ORDER.map((s) => (
                    <span key={s} className={s}>
                      <i />
                      {s}
                    </span>
                  ))}
                </div>
                <label className="ownerpick">
                  <span>Team</span>
                  <select value={owner} onChange={(e) => setOwner(e.target.value)} aria-label="Filter issues by team">
                    <option value="all">All ({allIssues.length})</option>
                    {owners.map((o) => (
                      <option key={o} value={o}>
                        {o} ({ownerCounts.get(o) ?? 0})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            {issues.length > 0 ? (
              issues.map((issue) => (
                <IssueCard
                  key={issue.issue_type_id}
                  issue={issue}
                  rank={allIssues.indexOf(issue) + 1}
                  weekIndex={brief?.week_index ?? 0}
                  onOpenDetail={setDetail}
                  onOpenQuote={openQuote}
                />
              ))
            ) : (
              <div className="empty-state">
                <span className="ico">
                  <Info />
                </span>
                <p>
                  {owner === "all"
                    ? `No routable issues in ${region} for this week.`
                    : `No ${owner} issue made this week's top five (${(brief?.routing.find((r) => r.owner_function === owner)?.count ?? 0).toLocaleString()} ${owner} records in the region).`}
                </p>
                {owner !== "all" && (
                  <button className="btn btn-secondary" onClick={() => setOwner("all")}>
                    Show all teams
                  </button>
                )}
              </div>
            )}
          </div>

          <aside className="col-side">
            <EmergingPanel emerging={emerging} onOpenQuote={openQuote} />
            <SeverityPanel mix={brief?.severity_mix ?? { low: 0, medium: 0, high: 0, critical: 0 }} total={volume} />
            <RoutingPanel routing={brief?.routing ?? []} />

            {summary?.classification.precision_statement && (
              <section className="card">
                <div className="card-head">
                  <h3>How much to trust this</h3>
                  <button className="link" onClick={() => setShowMethod(true)}>
                    Method
                  </button>
                </div>
                <p className="card-note">Measured on the labelled records only.</p>
                <div className="trust">
                  <div>
                    <div className="v">
                      {((summary.classification.precision_statement.actionable_precision ?? 0) * 100).toFixed(1)}%
                    </div>
                    <div className="k">
                      of {summary.classification.precision_statement.actionable_claims.toLocaleString()} “actionable”
                      labels are truly actionable
                    </div>
                  </div>
                  <div>
                    <div className="v">
                      {(
                        (summary.classification.precision_statement.actionable_high_critical_precision ?? 0) * 100
                      ).toFixed(1)}
                      %
                    </div>
                    <div className="k">
                      of{" "}
                      {summary.classification.precision_statement.actionable_high_critical_claims.toLocaleString()}{" "}
                      actionable high/critical labels are truly high or critical
                    </div>
                  </div>
                </div>
                <details className="more-notes">
                  <summary>What this system cannot see</summary>
                  <ul>
                    {(meta?.limitations ?? []).map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                </details>
              </section>
            )}
          </aside>
        </div>
      </div>

      <footer className="footer">
        <div className="wrap footer-inner">
          <p>
            Synthetic data for ZENITH ’26 · {meta?.counts.feedback_total.toLocaleString()} records ·{" "}
            {meta?.counts.stores} stores · {meta?.counts.weeks} weeks · generated {meta?.generated_at?.slice(0, 10)}
          </p>
          <div className="links">
            <button className="link" onClick={() => setShowMethod(true)}>
              How it works
            </button>
            <button className="link" onClick={() => setShowMethod(true)}>
              Escalation policy
            </button>
            <span className="tiny mono">{API_BASE}</span>
          </div>
        </div>
      </footer>

      <IssueDetail issue={detail} weekIndex={brief?.week_index ?? 0} onClose={() => setDetail(null)} onOpenQuote={openQuote} />
      <FeedbackModal row={row} onClose={() => setRow(null)} />
      {showMethod && <Methodology summary={summary} onClose={() => setShowMethod(false)} />}
    </div>
  );
}

