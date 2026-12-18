"use client";

import { useCallback, useEffect, useRef } from "react";
import type { FlagsStatus, Week } from "@/lib/types";
import { MONTHS, isoParts, weekLabel } from "@/lib/format";
import { ChevronLeft, ChevronRight } from "@/components/icons";

type Props = {
  weeks: Week[];
  value: string;
  onChange: (weekStart: string) => void;
  flagsByWeek: Record<string, number>;
  totalFlags: number;
  flagsStatus: FlagsStatus;
  flagsError: string | null;
  onRetryFlags: () => void;
};

/**
 * The season as a filmstrip: click a week, or wheel, drag or arrow through it.
 */
export function WeekRail({
  weeks,
  value,
  onChange,
  flagsByWeek,
  totalFlags,
  flagsStatus,
  flagsError,
  onRetryFlags,
}: Props) {
  const viewport = useRef<HTMLDivElement | null>(null);
  const cells = useRef<Array<HTMLButtonElement | null>>([]);
  const programmatic = useRef(false);
  const settleTimer = useRef<number | undefined>(undefined);
  const scrollTimer = useRef<number | undefined>(undefined);
  const drag = useRef({ active: false, startX: 0, startLeft: 0, moved: false });
  const suppressClickUntil = useRef(0);
  const suppressTimer = useRef<number | undefined>(undefined);

  const armSuppressClick = useCallback(() => {
    suppressClickUntil.current = performance.now() + 320;
    window.clearTimeout(suppressTimer.current);
    suppressTimer.current = window.setTimeout(() => {
      suppressClickUntil.current = 0;
    }, 340);
  }, []);

  const clearSuppressClick = useCallback(() => {
    suppressClickUntil.current = 0;
    window.clearTimeout(suppressTimer.current);
  }, []);
  const firstRender = useRef(true);
  const valueRef = useRef(value);
  valueRef.current = value;

  const index = Math.max(0, weeks.findIndex((w) => w.week_start === value));
  const active = weeks[index];
  const activeFlags = flagsByWeek[value] ?? 0;

  const centerOn = useCallback((i: number, behavior: ScrollBehavior) => {
    const vp = viewport.current;
    const cell = cells.current[i];
    if (!vp || !cell) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const motion: ScrollBehavior = reduced ? "auto" : behavior;
    programmatic.current = true;
    vp.scrollTo({ left: cell.offsetLeft + cell.offsetWidth / 2 - vp.clientWidth / 2, behavior: motion });
    window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => {
      programmatic.current = false;
    }, motion === "smooth" ? 620 : 90);
  }, []);

  useEffect(() => {
    return () => {
      window.clearTimeout(settleTimer.current);
      window.clearTimeout(scrollTimer.current);
      window.clearTimeout(suppressTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!weeks.length) return;
    centerOn(index, firstRender.current ? "auto" : "smooth");
    firstRender.current = false;
  }, [index, weeks.length, centerOn]);

  const commit = useCallback(() => {
    const vp = viewport.current;
    if (!vp) return;
    const mid = vp.scrollLeft + vp.clientWidth / 2;
    let best = 0;
    let bestDistance = Number.POSITIVE_INFINITY;
    cells.current.forEach((cell, i) => {
      if (!cell) return;
      const d = Math.abs(cell.offsetLeft + cell.offsetWidth / 2 - mid);
      if (d < bestDistance) {
        bestDistance = d;
        best = i;
      }
    });
    const next = weeks[best];
    if (next && next.week_start !== valueRef.current) onChange(next.week_start);
  }, [weeks, onChange]);

  useEffect(() => {
    const vp = viewport.current;
    if (!vp) return;
    let raf = 0;
    const onScroll = () => {
      if (programmatic.current || drag.current.active) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        window.clearTimeout(scrollTimer.current);
        scrollTimer.current = window.setTimeout(commit, 110);
      });
    };
    vp.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      vp.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
      window.clearTimeout(scrollTimer.current);
    };
  }, [commit]);

  // Vertical wheel over the strip nudges the weeks instead of the page,
  // until the strip reaches either end — then the page scrolls on.
  useEffect(() => {
    const vp = viewport.current;
    if (!vp) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? vp.clientWidth : 1;
      const delta = e.deltaY * unit * 0.7;
      const max = vp.scrollWidth - vp.clientWidth;
      const atEdge = delta > 0 ? vp.scrollLeft >= max - 1 : vp.scrollLeft <= 1;
      if (atEdge) return;
      e.preventDefault();
      vp.scrollLeft = Math.max(0, Math.min(max, vp.scrollLeft + delta));
    };
    vp.addEventListener("wheel", onWheel, { passive: false });
    return () => vp.removeEventListener("wheel", onWheel);
  }, []);

  const choose = useCallback(
    (i: number) => {
      const week = weeks[i];
      if (!week) return;
      if (week.week_start !== valueRef.current) onChange(week.week_start);
      centerOn(i, "smooth");
    },
    [weeks, onChange, centerOn]
  );

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const vp = viewport.current;
    if (!vp) return;
    drag.current = { active: true, startX: e.clientX, startLeft: vp.scrollLeft, moved: false };
    clearSuppressClick();
    // Capture only once a drag actually starts, so plain clicks still land on cells.
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current.active) return;
    const vp = viewport.current;
    if (!vp) return;
    const dx = e.clientX - drag.current.startX;
    if (!drag.current.moved && Math.abs(dx) > 4) {
      drag.current.moved = true;
      try {
        vp.setPointerCapture(e.pointerId);
      } catch {
        /* pointer may already be released */
      }
    }
    if (!drag.current.moved) return;
    vp.scrollLeft = drag.current.startLeft - dx;
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current.active) return;
    const moved = drag.current.moved;
    drag.current.active = false;
    drag.current.moved = false;
    if (moved) {
      armSuppressClick();
      try {
        if (viewport.current?.hasPointerCapture(e.pointerId)) {
          viewport.current.releasePointerCapture(e.pointerId);
        }
      } catch {
        /* pointer capture already released */
      }
      commit();
    }
  };

  const cancelDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current.active) return;
    drag.current.active = false;
    drag.current.moved = false;
    clearSuppressClick();
    try {
      if (viewport.current?.hasPointerCapture(e.pointerId)) {
        viewport.current.releasePointerCapture(e.pointerId);
      }
    } catch {
      /* pointer capture already released */
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    let next = -1;
    if (e.key === "ArrowLeft") next = index - 1;
    else if (e.key === "ArrowRight") next = index + 1;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = weeks.length - 1;
    if (next < 0 || next >= weeks.length) return;
    e.preventDefault();
    e.stopPropagation();
    choose(next);
  };

  const groups = (() => {
    const out: Array<{ label: string; count: number }> = [];
    let i = 0;
    while (i < weeks.length) {
      const { month, year } = isoParts(weeks[i].week_start);
      let count = 0;
      while (i + count < weeks.length) {
        const p = isoParts(weeks[i + count].week_start);
        if (p.month !== month || p.year !== year) break;
        count += 1;
      }
      out.push({ label: `${MONTHS[month]} ${year}`, count });
      i += count;
    }
    return out;
  })();

  const progress = ((index + 1) / Math.max(weeks.length, 1)) * 100;

  return (
    <section className="weekrail-card" aria-labelledby="weekrail-title">
      <div className="weekrail-head">
        <div>
          <span className="weekrail-eyebrow">Season ledger · {weeks.length} weeks</span>
          <h3 id="weekrail-title">
            Week <em>{active ? String(active.week_index).padStart(2, "0") : "—"}</em>
            <span className="weekrail-range">
              {active ? weekLabel(active.week_start, active.week_end) : ""}
            </span>
          </h3>
        </div>

        <div className="weekrail-nav">
          <button
            className="wr-navbtn"
            type="button"
            onClick={() => choose(index - 1)}
            disabled={index <= 0}
            aria-label="Previous week"
            title="Previous week (←)"
          >
            <ChevronLeft />
          </button>
          <span className="weekrail-count">
            {String(index + 1).padStart(2, "0")} / {String(weeks.length).padStart(2, "0")}
          </span>
          <button
            className="wr-navbtn"
            type="button"
            onClick={() => choose(index + 1)}
            disabled={index >= weeks.length - 1}
            aria-label="Next week"
            title="Next week (→)"
          >
            <ChevronRight />
          </button>
        </div>
      </div>

      <div className="weekrail-rail">
        <div
          ref={viewport}
          className="weekrail-viewport"
          role="listbox"
          tabIndex={0}
          aria-label="Week timeline — click a week, or scroll, drag or use the arrow keys"
          aria-activedescendant={active ? `wr-cell-${active.week_start}` : undefined}
          onKeyDown={onKeyDown}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onClickCapture={(e) => {
            const until = suppressClickUntil.current;
            if (!until) return;
            clearSuppressClick();
            if (performance.now() > until || e.detail === 0) return;
            e.preventDefault();
            e.stopPropagation();
          }}
        >
          <div className="weekrail-track">
            <div className="wr-months" aria-hidden="true">
              {groups.map((g) => (
                <span
                  key={g.label + g.count}
                  style={{
                    width: `calc(${g.count} * var(--wr-cell) + ${Math.max(g.count - 1, 0)} * var(--wr-gap))`,
                  }}
                >
                  {g.label}
                </span>
              ))}
            </div>

            <div className="wr-cells">
              {weeks.map((w, i) => {
                const p = isoParts(w.week_start);
                const selected = w.week_start === value;
                const flags = flagsByWeek[w.week_start] ?? 0;
                return (
                  <button
                    key={w.week_start}
                    id={`wr-cell-${w.week_start}`}
                    ref={(el) => {
                      cells.current[i] = el;
                    }}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    aria-label={`Week ${w.week_index}, ${weekLabel(w.week_start, w.week_end)}${
                      flags ? `, ${flags} emerging issue ${flags === 1 ? "flag" : "flags"}` : ""
                    }`}
                    tabIndex={-1}
                    className={`wr-cell${selected ? " is-active" : ""}`}
                    onClick={() => choose(i)}
                  >
                    <span className="wr-wk">W{String(w.week_index).padStart(2, "0")}</span>
                    <span className="wr-day">{p.day}</span>
                    <span className="wr-mo">{MONTHS[p.month]}</span>
                    {flags > 0 && (
                      <span
                        className="wr-flag"
                        title={`${flags} emerging issue ${flags === 1 ? "flag" : "flags"}`}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="weekrail-foot">
        <span className="weekrail-hint">
          Click a week, or scroll / drag the strip
          <span className="weekrail-keys">
            <kbd>←</kbd>
            <kbd>→</kbd>
          </span>
        </span>
        <span className="weekrail-season" title={flagsError ?? undefined}>
          {flagsStatus === "loading" ? (
            "Loading emerging issues…"
          ) : flagsStatus === "error" ? (
            <>
              Emerging issues unavailable
              <button type="button" className="weekrail-retry" onClick={onRetryFlags}>
                Retry
              </button>
            </>
          ) : (
            <>
              {activeFlags > 0
                ? `${activeFlags} emerging issue ${activeFlags === 1 ? "flag" : "flags"} this week`
                : "No emerging issues this week"}
              <span className="sep">·</span>
              {totalFlags} this season
            </>
          )}
        </span>
      </div>

      <div className="weekrail-progress" aria-hidden="true">
        <i style={{ width: `${progress}%` }} />
      </div>
    </section>
  );
}
