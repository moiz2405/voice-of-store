"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useDashboard } from "./DashboardContext";
import { navItemForPath } from "@/lib/nav";
import { weekLabel } from "@/lib/format";
import { parseRules } from "@/lib/rules";
import { ChevronDown, ChevronLeft, ChevronRight, Close, Info, LinkIcon, MenuIcon, Printer } from "./icons";

export function Topbar({ onOpenMobile }: { onOpenMobile: () => void }) {
  const { meta, summary, region, setRegion, week, setWeek, weeks, weekIndex } = useDashboard();
  const pathname = usePathname();
  const [copied, setCopied] = useState(false);
  const [methodOpen, setMethodOpen] = useState(false);

  const page = navItemForPath(pathname);
  const isOverview = page.key === "overview";
  const currentWeek = weeks[weekIndex];
  const previous = weekIndex > 0 ? weeks[weekIndex - 1] : undefined;
  const next = weekIndex >= 0 && weekIndex < weeks.length - 1 ? weeks[weekIndex + 1] : undefined;

  const copyLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* the URL is already in the address bar */
    }
  }, []);

  useEffect(() => {
    if (!methodOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMethodOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [methodOpen]);

  const holdout = summary?.model?.holdout_metrics;
  const modelValue = holdout?.composite ?? summary?.primary_score;
  const precision = summary?.classification?.precision_statement ?? meta.precision_statement;
  const rules = parseRules(meta.escalation_rule ?? "");
  const fmtF1 = (v: number | undefined) => (v != null ? v.toFixed(3) : "—");
  const fmtPrecision = (value: number | null | undefined) =>
    value != null ? value.toFixed(2) : "n/a";

  return (
    <>
      <header className="mainbar">
        <div className="mainbar-inner">
        <button
          type="button"
          className="mainbar-menu"
          onClick={onOpenMobile}
          aria-label="Open navigation"
          title="Open navigation"
        >
          <MenuIcon size={17} />
        </button>

        <div className="mainbar-loc">
          <span className="mainbar-page">{page.label}</span>
          <label className="regionjump">
            <span className="regionjump-label">Region</span>
            <span className="regionjump-field">
              <div className="region-selector">
                <select
                  className="regionjump-select"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  aria-label="Select region"
                >
                  {meta.regions.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <svg className="region-arrow" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z" />
                </svg>
              </div>
            </span>
          </label>
          {currentWeek && (
            <span className="mainbar-meta">
              Week {String(currentWeek.week_index).padStart(2, "0")}
            </span>
          )}
        </div>

        <div className="spacer" />

        {!isOverview && (
          <div className="weekjump" role="group" aria-label="Selected week">
            <button
              type="button"
              className="weekjump-btn"
              onClick={() => previous && setWeek(previous.week_start)}
              disabled={!previous}
              aria-label="Previous week"
              title="Previous week (←)"
            >
              <ChevronLeft />
            </button>
            <select
              className="weekjump-select"
              value={week}
              onChange={(e) => setWeek(e.target.value)}
              aria-label="Select week"
            >
              {weeks.map((w) => (
                <option key={w.week_start} value={w.week_start}>
                  W{String(w.week_index).padStart(2, "0")} · {weekLabel(w.week_start, w.week_end)}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="weekjump-btn"
              onClick={() => next && setWeek(next.week_start)}
              disabled={!next}
              aria-label="Next week"
              title="Next week (→)"
            >
              <ChevronRight />
            </button>
          </div>
        )}

        <div className="actions">
          {copied && (
            <span className="toast" role="status" aria-live="polite">
              Link copied
            </span>
          )}
          <button
            type="button"
            className="model-chip"
            onClick={() => setMethodOpen(true)}
            title="Method, model metrics and limits"
            aria-haspopup="dialog"
          >
            Model {modelValue != null ? modelValue.toFixed(2) : "—"}
            <Info size={13} />
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={copyLink}
            title="Copy a link to this page, region and week"
            aria-label="Copy link"
          >
            <LinkIcon />
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => window.print()}
            title="Print this view"
            aria-label="Print"
          >
            <Printer />
          </button>
        </div>
      </div>
      </header>

      {methodOpen && (
        <div className="modal-backdrop" onClick={() => setMethodOpen(false)} role="presentation">
          <div
            className="modal wide"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="method-title"
          >
            <div className="modal-head">
              <div>
                <h3 id="method-title">Method &amp; limits</h3>
                <p className="sub">How the weekly brief is classified, ranked and scored.</p>
              </div>
              <button type="button" className="iconbtn" onClick={() => setMethodOpen(false)} aria-label="Close">
                <Close />
              </button>
            </div>

            {summary ? (
              <>
                <div className="detail-stats">
                  <div>
                    <div className="k">Holdout composite</div>
                    <div className="v">{fmtF1(holdout?.composite)}</div>
                  </div>
                  <div>
                    <div className="k">Issue macro-F1</div>
                    <div className="v">{fmtF1(holdout?.issue_macro_f1)}</div>
                  </div>
                  <div>
                    <div className="k">Severity weighted-F1</div>
                    <div className="v">{fmtF1(holdout?.severity_weighted_f1)}</div>
                  </div>
                  <div>
                    <div className="k">Actionable F1</div>
                    <div className="v">{fmtF1(holdout?.actionable_f1)}</div>
                  </div>
                </div>
                <p className="method-note">
                  Forward holdout: weeks 1–10 → 11–13 inside the public labels
                  {holdout ? ` (${holdout.n_train.toLocaleString()} train / ${holdout.n_test.toLocaleString()} test)` : ""}.
                  Public primary score {summary.primary_score != null ? summary.primary_score.toFixed(3) : "—"}; its
                  classification half is in-sample and looks better than the model really is.
                </p>
              </>
            ) : (
              <p className="method-note">The model summary is unavailable right now.</p>
            )}

            {precision && (
              <div className="detail-section">
                <h4>Precision statement</h4>
                <ul className="method-list">
                  <li>
                    Actionable claims: <b>{precision.actionable_claims.toLocaleString()}</b> · precision{" "}
                    <b>{fmtPrecision(precision.actionable_precision)}</b>
                  </li>
                  <li>
                    Actionable high/critical claims:{" "}
                    <b>{precision.actionable_high_critical_claims.toLocaleString()}</b> · precision{" "}
                    <b>{fmtPrecision(precision.actionable_high_critical_precision)}</b>
                  </li>
                </ul>
              </div>
            )}

            <div className="detail-section">
              <h4>Escalation rule</h4>
              {rules.length ? (
                <ul className="method-list">
                  {rules.map((r) => (
                    <li key={r.key}>
                      <b>{r.label}</b> → {r.action}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="method-note">{meta.escalation_rule}</p>
              )}
            </div>

            <div className="detail-section">
              <h4>Limits &amp; responsible use</h4>
              <ul className="method-list">
                {(meta.limitations ?? []).map((limit) => (
                  <li key={limit}>{limit}</li>
                ))}
                <li>
                  IT05 (staff welfare) is excluded from ranking, routing and emerging-issue detection; staff-note quotes have
                  role, shift and counter details redacted.
                </li>
              </ul>
            </div>

            <div className="modal-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setMethodOpen(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
