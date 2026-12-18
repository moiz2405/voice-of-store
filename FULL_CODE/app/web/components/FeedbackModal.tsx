"use client";

import type { FeedbackRow } from "@/lib/types";
import { sourceTimestamp } from "@/lib/format";
import { formatChannel } from "@/lib/views";
import { Close } from "./icons";
import { IssueLink } from "./IssueLink";

export function FeedbackModal({ row, onClose }: { row: FeedbackRow | null; onClose: () => void }) {
  if (!row) return null;
  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Source record">
        <div className="modal-head"><div><h3>Source record</h3><p className="sub">Where this quote came from.</p></div><button className="iconbtn" onClick={onClose} aria-label="Close"><Close /></button></div>
        <dl>
          <dt>feedback_id</dt>
          <dd className="mono">{row.feedback_id}</dd>
          <dt>Channel</dt>
          <dd>{formatChannel(row.channel)}</dd>
          <dt>Created (source time)</dt>
          <dd className="mono">{sourceTimestamp(row.created_at)}</dd>
          <dt>Store</dt>
          <dd>{row.store_id ?? "not recorded — may be named in the text"}</dd>
          <dt>Rating</dt>
          <dd>{row.rating ?? "—"}</dd>
          {row.issue_type && (
            <>
              <dt>Issue type</dt>
              <dd>
                {row.issue_type_id ? (
                  <IssueLink
                    issueTypeId={row.issue_type_id}
                    title={`Open feedback for ${row.issue_type}`}
                    onNavigate={onClose}
                  >
                    {row.issue_type}
                  </IssueLink>
                ) : (
                  row.issue_type
                )}{" "}
                {row.issue_type_id && <span className="mono">({row.issue_type_id})</span>}
              </dd>
              <dt>Severity</dt>
              <dd>
                {row.severity && <span className={`sev ${row.severity}`}>{row.severity}</span>}
              </dd>
              <dt>Actionable</dt>
              <dd>
                <span className={`actionable-pill${row.actionable ? " is-on" : " is-off"}`}>
                  {row.actionable ? "Yes · actionable" : "No · not actionable"}
                </span>
              </dd>
            </>
          )}
        </dl>
        <div className="text">{row.text}</div>
        {row.text_redacted && (
          <p className="modal-note">
            Role, shift and counter details are redacted for staff notes before display.
          </p>
        )}
        <div className="modal-actions">
          <button className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

