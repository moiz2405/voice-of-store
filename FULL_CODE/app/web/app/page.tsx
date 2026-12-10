"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, API_BASE } from "@/lib/api";
import type { Brief, FeedbackRow, Meta, Summary } from "@/lib/types";
import { IssueCard } from "@/components/IssueCard";
import { EmergingPanel } from "@/components/EmergingPanel";
import { FeedbackModal } from "@/components/FeedbackModal";

export default function Page() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [region, setRegion] = useState<string>("");
  const [week, setWeek] = useState<string>("");
  const [brief, setBrief] = useState<Brief | null>(null);
  const [row, setRow] = useState<FeedbackRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const m = await api.meta();
        if (!alive) return;
        setMeta(m);
        setRegion(m.regions[0] ?? "");
        const latest = m.weeks[m.weeks.length - 1]?.week_start ?? "";
        setWeek(latest);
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
        if (alive) {
          setBrief(b);
          setError(null);
        }
      } catch (e) {
        if (alive) setError((e as Error).message);
      }
    })();
    return () => {
      alive = false;
    };
  }, [region, week]);

  const openQuote = useCallback(async (id: string) => {
    try {
      setRow(await api.feedbackRow(id));
    } catch {
      setRow(null);
    }
  }, []);

  const weeksForRegion = useMemo(() => meta?.weeks ?? [], [meta]);

  if (loading) {
    return (
      <main className="shell">
        <p className="empty">Loading briefs…</p>
      </main>
    );
  }

  if (error && !meta) {
    return (
      <main className="shell">
        <div className="notice">
          <h3 style={{ marginTop: 0 }}>The API is not reachable</h3>
          <p>
            The dashboard reads the artefacts served by the FastAPI layer at <code>{API_BASE}</code>. Start it
            from the project root:
          </p>
          <pre>uvicorn FULL_CODE.app.api.main:app --port 8000</pre>
          <p>
            If the artefacts are missing, build them first:
          </p>
          <pre>python FULL_CODE/pipeline.py{"\n"}python FULL_CODE/evaluate.py{"\n"}python FULL_CODE/brief.py</pre>
          <p className="empty">Details: {error}</p>
        </div>
      </main>
    );
  }

  return (
    <main className="shell">
      <header className="masthead">
        <div>
          <h1>Voice-of-Store</h1>
          <p>
            Saffron Retail — weekly regional brief, routing and emerging-issue watchlist, built from online
            reviews, app comments, staff shift notes and call-centre transcripts.
          </p>
        </div>
        {summary && (
          <div className="scorecard">
            <div className="label">Primary score (public run)</div>
            <div className="big">{summary.primary_score.toFixed(3)}</div>
            <div className="row">
              <div>
                held-out classification{" "}
                <b>
                  {(summary.model?.holdout_metrics?.composite ?? summary.classification.classification).toFixed(
                    3
                  )}
                </b>
              </div>
              <div>
                lead <b>{(summary.lead.lead_score ?? 0).toFixed(3)}</b>
              </div>
            </div>
            <p className="empty" style={{ marginTop: 6, fontSize: 11 }}>
              The big number scores our own predictions against the labels we trained on; the held-out column is
              the honest estimate (weeks 1–10 → 11–13).
            </p>
          </div>
        )}
      </header>

      <div className="controls">
        <div className="tabs">
          {(meta?.regions ?? []).map((r) => (
            <button key={r} className={r === region ? "active" : ""} onClick={() => setRegion(r)}>
              {r}
            </button>
          ))}
        </div>
        <select value={week} onChange={(e) => setWeek(e.target.value)} aria-label="Week">
          {weeksForRegion.map((w) => (
            <option key={w.week_start} value={w.week_start}>
              Week {w.week_index} · {w.week_start} → {w.week_end}
            </option>
          ))}
        </select>
        <div className="spacer" />
        {brief && (
          <span className="chip">
            {brief.volume} records · {brief.top_issues.length} issues · {brief.emerging.length} emerging
          </span>
        )}
      </div>

      {error && <p className="empty">Could not refresh this week: {error}</p>}

      <div className="grid">
        <section>
          {brief?.top_issues.length ? (
            brief.top_issues.map((issue, i) => (
              <IssueCard key={issue.issue_type_id} issue={issue} rank={i + 1} onOpenQuote={openQuote} />
            ))
          ) : (
            <div className="card">
              <p className="empty">No routable issues in {region} for this week.</p>
            </div>
          )}
        </section>

        <aside className="side">
          <EmergingPanel emerging={brief?.emerging ?? []} onOpenQuote={openQuote} />
        </aside>
      </div>

      <footer>
        <h4>Escalation rule</h4>
        <p>{meta?.escalation_rule}</p>

        {meta?.precision_statement && (
          <>
            <h4>Precision statement</h4>
            <p>
              Of the {meta.precision_statement.actionable_claims} records marked actionable,{" "}
              {((meta.precision_statement.actionable_precision ?? 0) * 100).toFixed(1)}% are truly actionable. Of
              the {meta.precision_statement.actionable_high_critical_claims} marked actionable and high/critical,{" "}
              {((meta.precision_statement.actionable_high_critical_precision ?? 0) * 100).toFixed(1)}% truly are.
            </p>
          </>
        )}

        <h4>What this system cannot see</h4>
        <ul>
          {(meta?.limitations ?? []).map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>

        <p style={{ marginTop: 18 }}>
          Artefacts generated {meta?.generated_at} · {meta?.counts.feedback_total} feedback rows
          {meta ? ` (${meta.counts.feedback} attributed to a store)` : ""} · {meta?.counts.stores} stores ·{" "}
          {meta?.counts.flags} flags · API <span className="mono">{API_BASE}</span>
        </p>
      </footer>

      <FeedbackModal row={row} onClose={() => setRow(null)} />
    </main>
  );
}
