"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useDashboard } from "./DashboardContext";
import { feedbackForIssue } from "@/lib/nav";

/**
 * An issue title that links to the Feedback page filtered to that issue.
 * Stops click/Enter bubbling so it can sit inside cards and rows that open
 * the issue detail without triggering both actions.
 */
export function IssueLink({
  issueTypeId,
  children,
  className,
  title,
  region,
  week,
  basePath,
  onNavigate,
}: {
  issueTypeId: string;
  children: ReactNode;
  className?: string;
  title?: string;
  region?: string;
  week?: string;
  /** Feedback page to link to; defaults to /feedback. */
  basePath?: string;
  onNavigate?: () => void;
}) {
  const d = useDashboard();
  const targetRegion = region ?? d.region;
  const targetWeek = week ?? d.week;
  return (
    <Link
      href={feedbackForIssue(issueTypeId, targetRegion, targetWeek, basePath)}
      className={className ? `issue-link ${className}` : "issue-link"}
      title={title ?? "Open feedback for this issue"}
      onClick={(e) => {
        e.stopPropagation();
        onNavigate?.();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") e.stopPropagation();
      }}
    >
      {children}
    </Link>
  );
}
