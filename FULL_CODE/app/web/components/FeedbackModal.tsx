"use client";

import type { FeedbackRow } from "@/lib/types";

export function FeedbackModal({ row, onClose }: { row: FeedbackRow | null; onClose: () => void }) {
  if (!row) return null;
  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <h3>Source record</h3>
        <dl>
          <dt>feedback_id</dt>
          <dd className="mono">{row.feedback_id}</dd>
          <dt>Channel</dt>
          <dd>{row.channel.replace(/_/g, " ")}</dd>
          <dt>Created</dt>
          <dd>{new Date(row.created_at).toLocaleString()}</dd>
          <dt>Store</dt>
          <dd>{row.store_id ?? "not recorded — may be named in the text"}</dd>
          <dt>Rating</dt>
          <dd>{row.rating ?? "—"}</dd>
        </dl>
        <div className="text">{row.text}</div>
        <button className="close" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}
