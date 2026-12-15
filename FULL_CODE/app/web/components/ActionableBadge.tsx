"use client";

import type { Issue } from "@/lib/types";

/** Per-issue actionable indicator: records that are real, specific and routable. */
export function ActionableBadge({
  issue,
  showRate = false,
  short = false,
}: {
  issue: Issue;
  showRate?: boolean;
  short?: boolean;
}) {
  const count = issue.actionable_count ?? 0;
  const total = issue.count ?? 0;
  const rate = total > 0 ? Math.round((count / total) * 100) : 0;
  const label = short ? `✓ ${count}` : `Actionable ${count}${showRate ? ` · ${rate}%` : ""}`;
  return (
    <span
      className={`actionable-pill${count > 0 ? " is-on" : " is-off"}`}
      title={`${count} of ${total} reports (${rate}%) are actionable: a real issue with specific details that can be routed.`}
    >
      {label}
    </span>
  );
}
