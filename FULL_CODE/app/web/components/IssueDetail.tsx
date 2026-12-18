"use client";

import type { Issue } from "@/lib/types";
import { SEVERITY_LABEL, SEVERITY_ORDER, formatChannel, historyLabels, shortStoreName } from "@/lib/views";
import { Sparkline } from "./Sparkline";
import { ActionableBadge } from "./ActionableBadge";
import { Close } from "./icons";
import { IssueLink } from "./IssueLink";

export function IssueDetail({
  issue,
  weekIndex,
  onClose,
  onOpenQuote,
}: {
  issue: Issue | null;
  weekIndex: number;
  onClose: () => void;
  onOpenQuote: (id: string) => void;
}) {
  if (!issue) return null;
  const labels = historyLabels(issue.history, weekIndex);
  const mixTotal = SEVERITY_ORDER.reduce((s, k) => s + (issue.severity_mix?.[k] ?? 0), 0) || 1;

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div className="modal wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={issue.issue_type}>
        <div className="modal-head">
          <div>
            <h3>
              <IssueLink
                issueTypeId={issue.issue_type_id}
                title={`Open feedback for ${issue.issue_type}`}
                onNavigate={onClose}
              >
                {issue.issue_type}
              </IssueLink>
            </h3>
            <p className="sub">
              {issue.owner_function} · <span className="mono">{issue.issue_type_id}</span> · policy floor{" "}
              {issue.policy_floor}
            </p>
          </div>
          <button className="iconbtn" onClick={onClose} aria-label="Close">
            <Close />
          </button>
        </div>

        <div className="detail-stats">
          <div>
            <div className="k">Reports</div>
            <div className="v">{issue.count}</div>
          </div>
          <div>
            <div className="k">vs last week</div>
            <div className="v">
              {issue.count - issue.count_prev_week === 0
                ? "—"
                : `${issue.count > issue.count_prev_week ? "+" : "−"}${Math.abs(issue.count - issue.count_prev_week)}`}
            </div>
          </div>
          <div>
            <div className="k">Share of region</div>
            <div className="v">{(issue.share * 100).toFixed(1)}%</div>
          </div>
          <div>
            <div className="k">Severity</div>
            <div className="v" style={{ textTransform: "capitalize" }}>{issue.severity}</div>
          </div>
        </div>

        <div className="detail-actionable">
          <ActionableBadge issue={issue} showRate />
          <span>
            <b>{issue.actionable_count ?? 0}</b> of {issue.count} reports are actionable: real issue · specific
            what/where/when details · routable to an owner.
          </span>
        </div>

        <div className="detail-section">
          <h4>Last {issue.history.length} weeks</h4>
          <Sparkline
            data={issue.history}
            labels={labels}
            width={680}
            height={180}
            unit=" reports"
            showAxes
          />
        </div>

        <div className="detail-section">
          <h4>Severity of this week&apos;s records</h4>
          <div className="mixbar">
            {SEVERITY_ORDER.map((k) =>
              issue.severity_mix?.[k] ? (
                <i key={k} className={k} style={{ width: `${(issue.severity_mix[k] / mixTotal) * 100}%` }} />
              ) : null
            )}
          </div>
          <div className="mixgrid">
            {SEVERITY_ORDER.map((k) => (
              <div className="row-s" key={k}>
                <span className={`sw ${k}`} />
                <span className="name">{SEVERITY_LABEL[k]}</span>
                <span className="val">{issue.severity_mix?.[k] ?? 0}</span>
                <span className="pct">{(((issue.severity_mix?.[k] ?? 0) / mixTotal) * 100).toFixed(0)}%</span>
              </div>
            ))}
          </div>
        </div>

        <div className="detail-section">
          <h4>Stores affected</h4>
          <div className="detail-stores">
            {issue.affected_stores.map((s) => (
              <span className="storechip" key={s.store_id}>
                <b>{s.store_name}</b> · {shortStoreName(s.format)} · {s.count}
              </span>
            ))}
          </div>
        </div>

        <div className="detail-section">
          <h4>Evidence ({issue.quotes.length})</h4>
          <div className="detail-quotes">
            {issue.quotes.map((q) => (
              <button key={q.feedback_id} className="quote" onClick={() => onOpenQuote(q.feedback_id)}>
                {(q.actionable !== undefined || q.severity) && (
                  <span className="quote-tags">
                    {q.actionable !== undefined && (
                      <span className={`actionable-pill${q.actionable ? " is-on" : " is-off"}`}>
                        {q.actionable ? "Actionable" : "Not actionable"}
                      </span>
                    )}
                    {q.severity && <span className={`sev ${q.severity}`}>{q.severity}</span>}
                  </span>
                )}
                “{q.text}”
                <cite>
                  {formatChannel(q.channel)}
                  {q.store_name ? ` · ${q.store_name}` : ""} · <span className="mono">{q.feedback_id}</span>
                </cite>
              </button>
            ))}
          </div>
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

