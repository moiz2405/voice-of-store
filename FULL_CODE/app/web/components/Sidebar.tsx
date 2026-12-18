"use client";

import { useEffect, useId, useState, type ReactElement } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_ITEMS, navItemForPath, withContext, type NavKey } from "@/lib/nav";
import { useDashboard } from "./DashboardContext";
import {
  ActionIcon,
  ChevronDown,
  ChevronLeft,
  Close,
  DepartmentsIcon,
  FeedbackIcon,
  IssuesIcon,
  MapPinIcon,
  OverviewIcon,
  StoreSearchIcon,
  StoresIcon,
  WatchlistIcon,
} from "./icons";

const NAV_ICONS: Record<NavKey, (props: { size?: number }) => ReactElement> = {
  overview: OverviewIcon,
  issues: IssuesIcon,
  feedback: FeedbackIcon,
  "unlocated-feedback": MapPinIcon,
  departments: DepartmentsIcon,
  stores: StoresIcon,
  "store-search": StoreSearchIcon,
  watchlist: WatchlistIcon,
  "action-center": ActionIcon,
};

const FEEDBACK_CHILDREN: Array<{ key: NavKey; label: string; href: string }> = [
  { key: "feedback", label: "Feedback", href: "/feedback" },
  { key: "unlocated-feedback", label: "Unlocated Feedback", href: "/unlocated-feedback" },
];

type Props = {
  region: string;
  week: string;
  collapsed: boolean;
  mobileOpen: boolean;
  onToggleCollapsed: () => void;
  onCloseMobile: () => void;
};

/**
 * The Feedback nav item as an expandable group: clicking it reveals the
 * Feedback and Unlocated Feedback pages. On the collapsed rail it collapses
 * back to a single icon link to the active child.
 */
function FeedbackNavGroup({
  activeKey,
  count,
  collapsed,
  region,
  week,
  onNavigate,
}: {
  activeKey: NavKey;
  count: number | undefined;
  collapsed: boolean;
  region: string;
  week: string;
  onNavigate: () => void;
}) {
  const listId = `${useId()}-feedback-sublist`;
  const activeChild = FEEDBACK_CHILDREN.find((item) => item.key === activeKey);
  const [expanded, setExpanded] = useState(Boolean(activeChild));

  useEffect(() => {
    if (activeChild) setExpanded(true);
  }, [activeChild]);

  if (collapsed) {
    const target = activeChild ?? FEEDBACK_CHILDREN[0];
    return (
      <Link
        href={withContext(target.href, region, week)}
        className={`side-link${activeChild ? " is-active" : ""}`}
        aria-current={activeChild ? "page" : undefined}
        title={target.label}
        onClick={onNavigate}
      >
        <span className="side-icon">
          <FeedbackIcon size={16} />
        </span>
        <span className="side-label">Feedback</span>
        {typeof count === "number" && count > 0 && (
          <span className="side-badge" aria-hidden="true">
            {count}
          </span>
        )}
      </Link>
    );
  }

  return (
    <div className="side-group">
      <button
        type="button"
        className={`side-link side-group-toggle${activeChild ? " is-active" : ""}`}
        aria-expanded={expanded}
        aria-controls={listId}
        onClick={() => setExpanded((value) => !value)}
      >
        <span className="side-icon">
          <FeedbackIcon size={16} />
        </span>
        <span className="side-label">Feedback</span>
        {typeof count === "number" && count > 0 && (
          <span className="side-badge" aria-hidden="true">
            {count}
          </span>
        )}
        <span className="side-group-chevron" aria-hidden="true">
          <ChevronDown size={13} />
        </span>
      </button>

      <div id={listId} className={`side-sublist${expanded ? " is-open" : ""}`} inert={!expanded}>
        <div className="side-sublist-inner">
          {FEEDBACK_CHILDREN.map((item) => {
            const active = activeKey === item.key;
            return (
              <Link
                key={item.key}
                href={withContext(item.href, region, week)}
                className={`side-link side-sublink${active ? " is-active" : ""}`}
                aria-current={active ? "page" : undefined}
                onClick={onNavigate}
              >
                <span className="side-label">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function Sidebar({
  region,
  week,
  collapsed,
  mobileOpen,
  onToggleCollapsed,
  onCloseMobile,
}: Props) {
  const pathname = usePathname();
  const { brief } = useDashboard();
  const activeKey = navItemForPath(pathname).key;

  const counts: Partial<Record<NavKey, number>> = {
    issues: brief?.top_issues?.length,
    feedback: brief
      ? new Set(
          (brief.top_issues ?? []).flatMap((issue) => (issue.quotes ?? []).map((q) => q.feedback_id))
        ).size
      : undefined,
    watchlist: brief?.emerging?.length,
  };

  return (
    <aside
      className={`sidebar${collapsed ? " is-collapsed" : ""}${mobileOpen ? " is-open" : ""}`}
      aria-label="Primary sidebar"
    >
      <div className="sidebar-head">
        <Link
          href={withContext("/", region, week)}
          className="brand side-brand"
          onClick={onCloseMobile}
          aria-label="Voice-of-Store — Overview"
        >
          <span className="mark">
            <span />
          </span>
          <span className="brand-copy">
            <span className="brand-name">Voice-of-Store</span>
            <span className="brand-sub">Saffron Retail</span>
          </span>
        </Link>
        <button
          type="button"
          className="sidebar-close"
          onClick={onCloseMobile}
          aria-label="Close navigation"
        >
          <Close />
        </button>
      </div>

      <div className="sidebar-section-label">Workspace</div>

      <nav className="side-nav" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          // Unlocated Feedback is rendered inside the expandable Feedback group.
          if (item.key === "unlocated-feedback") return null;

          if (item.key === "feedback") {
            return (
              <FeedbackNavGroup
                key={item.key}
                activeKey={activeKey}
                count={counts.feedback}
                collapsed={collapsed}
                region={region}
                week={week}
                onNavigate={onCloseMobile}
              />
            );
          }

          const Icon = NAV_ICONS[item.key];
          const active = item.key === activeKey;
          const count = counts[item.key];
          return (
            <Link
              key={item.key}
              href={withContext(item.href, region, week)}
              className={`side-link${active ? " is-active" : ""}`}
              aria-current={active ? "page" : undefined}
              title={collapsed ? item.label : undefined}
              onClick={onCloseMobile}
            >
              <span className="side-icon">
                <Icon size={16} />
              </span>
              <span className="side-label">{item.label}</span>
              {typeof count === "number" && count > 0 && (
                <span className="side-badge" aria-hidden="true">
                  {count}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="sidebar-spacer" />

      <button
        type="button"
        className="collapse-btn"
        onClick={onToggleCollapsed}
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        aria-expanded={!collapsed}
        title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      >
        <span className="collapse-icon">
          <ChevronLeft />
        </span>
        <span className="collapse-label">Collapse sidebar</span>
      </button>
    </aside>
  );
}
