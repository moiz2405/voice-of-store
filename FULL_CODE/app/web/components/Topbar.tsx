"use client";

import { useCallback, useState } from "react";
import { usePathname } from "next/navigation";
import { useDashboard } from "./DashboardContext";
import { navItemForPath } from "@/lib/nav";
import { weekLabel } from "@/lib/format";
import { ChevronDown, ChevronLeft, ChevronRight, LinkIcon, MenuIcon, Printer } from "./icons";

export function Topbar({ onOpenMobile }: { onOpenMobile: () => void }) {
  const { meta, region, setRegion, week, setWeek, weeks, weekIndex } = useDashboard();
  const pathname = usePathname();
  const [copied, setCopied] = useState(false);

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

  return (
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
              <ChevronDown size={11} />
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
  );
}
