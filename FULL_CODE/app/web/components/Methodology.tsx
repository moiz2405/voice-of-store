"use client";

import type { Summary } from "@/lib/types";
import { Close } from "./icons";

export function Methodology({ summary, onClose }: { summary: Summary | null; onClose: () => void }) {
  const h = summary?.model?.holdout_metrics;
  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div className="modal wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Methodology">
        <div className="modal-head">
          <h3>How the numbers are produced</h3>
          <button className="iconbtn" onClick={onClose} aria-label="Close">
            <Close />
          </button>
        </div>

        <div className="method">
          <section>
            <h4>Score</h4>
            <p className="formula">primary = 0.6 × classification + 0.4 × lead</p>
            <p>
              <span className="mono">classification</span> = 0.5 × macro-F1(issue) + 0.25 × weighted-F1(severity) +
              0.25 × F1(actionable). Macro-F1 weights a 37-example class the same as a 214-example class, which is
              why the rare safety types matter more than the volume classes.
            </p>
          </section>

          <section>
            <h4>Current values</h4>
            <table className="mini">
              <tbody>
                <tr>
                  <td>Held-out classification</td>
                  <td className="num">{h ? h.composite.toFixed(3) : "—"}</td>
                  <td className="muted">weeks 1–10 → 11–13, {h ? h.n_test : "—"} records</td>
                </tr>
                <tr>
                  <td>Issue macro-F1</td>
                  <td className="num">{h ? h.issue_macro_f1.toFixed(3) : "—"}</td>
                  <td className="muted">33 classes</td>
                </tr>
                <tr>
                  <td>Severity weighted-F1</td>
                  <td className="num">{h ? h.severity_floor_weighted_f1.toFixed(3) : "—"}</td>
                  <td className="muted">policy floor applied</td>
                </tr>
                <tr>
                  <td>Actionable F1</td>
                  <td className="num">{h ? h.actionable_f1.toFixed(3) : "—"}</td>
                  <td className="muted">NI01–NI03 forced to 0</td>
                </tr>
                <tr>
                  <td>Lead on the public incident</td>
                  <td className="num">{summary?.lead?.lead_score?.toFixed(3) ?? "—"}</td>
                  <td className="muted">+1 week, flood factor 1.0</td>
                </tr>
              </tbody>
            </table>
            <p className="muted small">
              The headline score on the dashboard is the public run: it scores our predictions against the labels
              we trained on, so its classification block is in-sample. The held-out column is the honest estimate.
            </p>
          </section>

          <section>
            <h4>Detector</h4>
            <p>
              Each week, using only feedback up to that Sunday: exposure-adjusted Poisson test against the
              same-week chain share, a leave-one-out guard for chain-wide events, percentile ranking within store
              format, then at most three flags — each citing four to five records that pass the evidence checks
              (exists · same store · same week · truly this issue type).
            </p>
            <p className="muted small">
              39 flags per half at most. The flood factor is exactly 1.0 at 39 and would scale the lead score above
              that, so the budget is a ceiling, not a target.
            </p>
          </section>

          <section>
            <h4>Limits</h4>
            <ul>
              <li>18.5% of records name no store and no locality, so they cannot become flag evidence.</li>
              <li>A flag needs two records from the same store and week; a two-record incident is statistically indistinguishable from noise here.</li>
              <li>Feedback is unverified and synthetic; treat the ranking as a triage aid, never as a finding about a person.</li>
            </ul>
          </section>
        </div>

        <div className="modal-actions">
          <button className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
