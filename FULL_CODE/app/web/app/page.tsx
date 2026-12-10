"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, API_BASE } from "@/lib/api";
import type { Brief, FeedbackRow, Meta, Severity, Summary } from "@/lib/types";
import { IssueRow } from "@/components/IssueRow";
import { EmergingPanel } from "@/components/EmergingPanel";
import { RoutingPanel } from "@/components/RoutingPanel";
import { SeverityPanel } from "@/components/SeverityPanel";
import { FeedbackModal } from "@/components/FeedbackModal";
import { Methodology } from "@/components/Methodology";
import { Sparkline } from "@/components/Sparkline";
import { dayMonth, signed, weekLabel } from "@/lib/format";
import { ChevronLeft, ChevronRight, Info, LinkIcon, Printer } from "@/components/icons";

const SEV_ORDER: Severity[] = ["low", "medium", "high", "critical"];

export default function Page() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [region, setRegion] = useState("");
  const [week, setWeek] = useState("");
  const [brief, setBrief] = useState<Brief | null>(null);
  const [row, setRow] = useState<FeedbackRow | null>(null);
  const [showMethod, setShowMethod] = useState(false);
  const [owner, setOwner] = useState("all");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // initial load: meta, then resolve region/week from the URL if present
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

  // fetch the brief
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

  // keep the URL shareable
  useEffect(() => {
    if (!region || !week) return;
    const url = `${window.location.pathname}?region=${encodeURIComponent(region)}&week=${week}`;
    window.history.replaceState(null, "", url);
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
        setShowMethod(false);
      }
      if (e.key === "ArrowLeft") stepWeek(-1);
      if (e.key === "ArrowRight") stepWeek(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stepWeek]);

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
      /* clipboard unavailable; the URL is already in the address bar */
    }
  }, []);

  if (loading) {
    return (
      <div className="app">
        <header className="header">
          <div className="wrap header-inner">
            <div className="brand">
              <h1>Voice-of-Store</h1>
              <p>Loading the brief…</p>
            </div>
          </div>
        </header>
        <div className="wrap">
          <div className="sk-toolbar" />
          <div className="sk-kpis">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="sk-kpi" />
            ))}
          </div>
          <div className="main">
            <div className="col-left">
              {[0, 1, 2].map((i) => (
                <div key={i} className="sk-issue" />
              ))}
            </div>
            <div className="col-right">
              <div className="sk-rail" />
            </div>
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
            <p className="empty">Details: {error}</p>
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
  const volumeLabels = volumeHistory.map(
    (_, i) => `W${(brief?.week_index ?? 0) - (volumeHistory.length - 1 - i)}`
  );
  const routed = (brief?.routing ?? []).reduce((s, r) => s + r.count, 0);
  const emerging = brief?.emerging ?? [];
  const allIssues = brief?.top_issues ?? [];
  const ownerCounts = new Map<string, number>();
  for (const issue of allIssues) {
    ownerCounts.set(issue.owner_function, (ownerCounts.get(issue.owner_function) ?? 0) + 1);
  }
  const issues = owner === "all" ? allIssues : allIssues.filter((i) => i.owner_function === owner);
  const allOwners = ["Store Ops", "Supply Chain", "Merchandising", "Digital", "HR"];
  for (const issue of allIssues) {
    if (!allOwners.includes(issue.owner_function)) allOwners.push(issue.owner_function);
  }
  const worst = brief?.severity_mix
    ? SEV_ORDER.slice()
        .reverse()
        .find((s) => (brief.severity_mix[s] ?? 0) > 0)
    : undefined;
  const worstCount = worst && brief ? brief.severity_mix[worst] : 0;

  return (
    <div className="app">
      <header className="header">
        <div className="wrap header-inner">
          <div className="brand">
            <h1>Voice-of-Store</h1>
            <p>
              Saffron Retail — weekly regional brief, routing and emerging-issue watchlist
              {meta
                ? `, built from ${meta.counts.feedback_total.toLocaleString()} pieces of store feedback across ${meta.counts.stores} stores and ${meta.counts.weeks} weeks.`
                : "."}
            </p>
          </div>
          <div className="scores">
            <div className="score primary">
              <span className="k">Primary score</span>
              <span className="v num">{summary ? summary.primary_score.toFixed(3) : "—"}</span>
              <span className="s">public run · in-sample</span>
            </div>
            <div className="score">
              <span className="k">Held-out</span>
              <span className="v num">{summary?.model?.holdout_metrics?.composite.toFixed(3) ?? "—"}</span>
              <span className="s">classification</span>
            </div>
            <div className="score">
              <span className="k">Lead</span>
              <span className="v num">{summary?.lead?.lead_score?.toFixed(3) ?? "—"}</span>
              <span className="s">+1 week</span>
            </div>
          </div>
        </div>
      </header>

      <div className="wrap">
        <div className="toolbar">
          <div className="seg" role="group" aria-label="Region">
            {(meta?.regions ?? []).map((r) => (
              <button key={r} aria-pressed={r === region} onClick={() => setRegion(r)}>
                {r}
              </button>
            ))}
          </div>

          <div className="week">
            <button className="iconbtn" onClick={() => stepWeek(-1)} disabled={weekIndex <= 0} aria-label="Previous week" title="Previous week">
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
            <span className="asof">{brief?.week_end ? `as of Sun ${dayMonth(brief.week_end)}` : ""}</span>
          </div>

          <div className="spacer" />

          <div className="actions">
            {copied && (
              <span className="toast" role="status" aria-live="polite">
                Link copied
              </span>
            )}
            <button className="btn btn-ghost" onClick={copyLink} title="Copy a link to this region and week">
              <LinkIcon />
              Copy link
            </button>
            <button className="btn btn-ghost" onClick={() => setShowMethod(true)} title="How the numbers are produced">
              <Info />
              Method
            </button>
            <button className="btn btn-secondary" onClick={() => window.print()} title="Print this region-week as a one-page brief">
              <Printer />
              Print brief
            </button>
          </div>
        </div>

        <div className="print-only print-head">
          <strong>Voice-of-Store</strong>
          <span>
            {region} · {brief?.week_label} · generated {meta?.generated_at?.slice(0, 10)}
          </span>
        </div>

        <section className="kpis">
          <div className="kpi">
            <div className="k">Records this week</div>
            <div className="v num">
              {volume.toLocaleString()}
              <small>{signed(volume - prevVolume)} vs last week</small>
            </div>
            <div className="foot">
              <span className="delta">12-week trend</span>
              <Sparkline
                data={volumeHistory}
                labels={volumeLabels}
                width={96}
                height={22}
                unit=" records"
              />
            </div>
          </div>

          <div className="kpi">
            <div className="k">Records with an owner</div>
            <div className="v num">
              {routed.toLocaleString()}
              <small>{volume ? `${Math.round((routed / volume) * 100)}% of volume` : "—"}</small>
            </div>
            <div className="foot">
              <span className="delta">praise, chatter, spam excluded</span>
            </div>
          </div>

          <div className="kpi">
            <div className="k">Emerging flags</div>
            <div className="v num">
              {emerging.length}
              <small>{emerging.length === 1 ? "store-week" : "store-weeks"}</small>
            </div>
            <div className="foot">
              <span className="delta">
                {emerging.length ? `at ${new Set(emerging.map((e) => e.store_id)).size} store(s)` : "none above threshold"}
              </span>
            </div>
          </div>

          <div className="kpi">
            <div className="k">Worst severity</div>
            <div className="v" style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {worst ? <span className={`sev ${worst}`}>{worst}</span> : <span className="empty">—</span>}
              <small className="num">{worstCount} records</small>
            </div>
            <div className="foot">
              <span className="delta">policy floor applied per issue type</span>
            </div>
          </div>
        </section>

        <div className="main">
          <div className="col-left">
            <div className="section-head">
              <h2>Top five issues</h2>
              <div className="head-tools">
                <span className="hint">volume × severity × trend</span>
                <label className="ownerpick">
                  <span>Owner</span>
                  <select value={owner} onChange={(e) => setOwner(e.target.value)} aria-label="Filter issues by owner">
                    <option value="all">All owners ({allIssues.length})</option>
                    {allOwners.map((o) => (
                      <option key={o} value={o}>
                        {o} ({ownerCounts.get(o) ?? 0})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            {issues.length > 0 ? (
              issues.map((issue, i) => (
                <IssueRow
                  key={issue.issue_type_id}
                  issue={issue}
                  rank={allIssues.indexOf(issue) + 1}
                  weekIndex={brief?.week_index ?? 0}
                  onOpenQuote={openQuote}
                />
              ))
            ) : (
              <div className="empty-state">
                <span className="ico">✓</span>
                <p>
                  {owner === "all"
                    ? `No routable issues in ${region} for this week.`
                    : `No ${owner} issue made this week's top five (${(brief?.routing.find((r) => r.owner_function === owner)?.count ?? 0).toLocaleString()} ${owner} records in the region).`}
                </p>
                {owner !== "all" && (
                  <button className="btn btn-secondary" onClick={() => setOwner("all")}>
                    Show all owners
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="col-right">
            <EmergingPanel emerging={emerging} onOpenQuote={openQuote} />
            <SeverityPanel mix={brief?.severity_mix ?? { low: 0, medium: 0, high: 0, critical: 0 }} total={volume} />
            <RoutingPanel routing={brief?.routing ?? []} />

            {summary?.classification.precision_statement && (
              <section className="rail-block">
                <div className="rail-head">
                  <h2>Precision statement</h2>
                  <span>in-sample</span>
                </div>
                <div className="precision">
                  <div className="p">
                    <div className="v num">
                      {((summary.classification.precision_statement.actionable_precision ?? 0) * 100).toFixed(1)}%
                    </div>
                    <div className="k">
                      of {summary.classification.precision_statement.actionable_claims.toLocaleString()} records
                      marked actionable are truly actionable
                    </div>
                  </div>
                  <div className="p">
                    <div className="v num">
                      {(
                        (summary.classification.precision_statement.actionable_high_critical_precision ?? 0) * 100
                      ).toFixed(1)}
                      %
                    </div>
                    <div className="k">
                      of {summary.classification.precision_statement.actionable_high_critical_claims.toLocaleString()}{" "}
                      marked actionable and high/critical
                    </div>
                  </div>
                </div>
              </section>
            )}

            <details className="more">
              <summary>What this system cannot see</summary>
              <ul>
                {(meta?.limitations ?? []).map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </details>
          </div>
        </div>
      </div>

      <footer className="footer">
        <div className="wrap footer-inner">
          <div>
            <h4>Escalation rule</h4>
            <p>{meta?.escalation_rule}</p>
            <p className="prov">
              Artefacts generated {meta?.generated_at} · {meta?.counts.feedback_total.toLocaleString()} feedback rows
              ({meta?.counts.feedback.toLocaleString()} attributed to a store) · {meta?.counts.stores} stores ·{" "}
              {meta?.counts.flags} flags · API <span className="mono">{API_BASE}</span>
            </p>
          </div>
          <div>
            <h4>How to read this page</h4>
            <p>
              Every issue card shows this week&apos;s count, a 12-week sparkline, the share of regional volume and
              the change against last week. Emerging flags are the ones that are small but rising at a single
              store; each cites the records it is based on.
            </p>
          </div>
        </div>
      </footer>

      <FeedbackModal row={row} onClose={() => setRow(null)} />
      {showMethod && <Methodology summary={summary} onClose={() => setShowMethod(false)} />}
    </div>
  );
}


