"use client";

import type { ReactElement } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV_ITEMS, withContext, type NavKey } from "@/lib/nav";
import { useDashboard } from "./DashboardContext";
import {
  ActionIcon,
  ChevronLeft,
  Close,
  DepartmentsIcon,
  FeedbackIcon,
  IssuesIcon,
  OverviewIcon,
  StoresIcon,
  WatchlistIcon,
} from "./icons";

const NAV_ICONS: Record<NavKey, (props: { size?: number }) => ReactElement> = {
  overview: OverviewIcon,
  issues: IssuesIcon,
  feedback: FeedbackIcon,
  departments: DepartmentsIcon,
  stores: StoresIcon,
  watchlist: WatchlistIcon,
  "action-center": ActionIcon,
};

type Props = {
  region: string;
  week: string;
  collapsed: boolean;
  mobileOpen: boolean;
  onToggleCollapsed: () => void;
  onCloseMobile: () => void;
};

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
  const normalized = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;

  const counts: Partial<Record<NavKey, number>> = {
    issues: brief?.top_issues?.length,
    feedback: brief
      ? new Set(
          (brief.top_issues ?? []).flatMap((issue) => (issue.quotes ?? []).map((q) => q.feedback_id))
        ).size
      : undefined,
    watchlist: brief?.emerging?.length,
  };

  const isActive = (href: string) =>
    href === "/" ? normalized === "/" : normalized === href || normalized.startsWith(`${href}/`);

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
          const Icon = NAV_ICONS[item.key];
          const active = isActive(item.href);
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
