"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";

const SNAP = "cubic-bezier(0.32, 0.72, 0, 1)";

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

function reducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

type Props = {
  items: string[];
  index: number;
  onIndexChange: (index: number) => void;
  renderItem: (index: number, active: boolean) => ReactNode;
  label?: (index: number) => string;
};

/**
 * A swipeable pager for the weekly dashboards.
 *
 * Every week is a full-width slide in one transform-driven track. Horizontal
 * trackpad/mouse-wheel movement, touch swipes and programmatic navigation all
 * move the same track, so the visible page and the week state never diverge.
 */
export function WeekPager({ items, index, onIndexChange, renderItem, label }: Props) {
  const viewport = useRef<HTMLDivElement | null>(null);
  const track = useRef<HTMLDivElement | null>(null);
  const slides = useRef<Array<HTMLDivElement | null>>([]);
  const indexRef = useRef(index);
  indexRef.current = index;

  const [height, setHeight] = useState<number | null>(null);
  const widthRef = useRef(0);
  const animating = useRef(false);
  const animTimer = useRef<number | undefined>(undefined);
  const firstRender = useRef(true);
  const previousIndex = useRef(index);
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

  const drag = useRef({
    id: -1,
    active: false,
    startX: 0,
    startY: 0,
    dx: 0,
    lastX: 0,
    lastT: 0,
    vx: 0,
  });

  const wheel = useRef({
    acc: 0,
    active: false,
    cooldown: 0,
    timer: undefined as number | undefined,
  });

  const apply = useCallback((px: number, animate: boolean, duration = 480) => {
    const el = track.current;
    if (!el) return;
    el.style.transition = animate && !reducedMotion() ? `transform ${duration}ms ${SNAP}` : "none";
    el.style.transform = `translate3d(${px}px, 0, 0)`;
  }, []);

  const settleBack = useCallback(
    (duration = 320) => {
      const w = widthRef.current;
      if (!w) return;
      animating.current = true;
      apply(-indexRef.current * w, true, duration);
      window.clearTimeout(animTimer.current);
      animTimer.current = window.setTimeout(() => {
        animating.current = false;
      }, duration + 40);
    },
    [apply]
  );

  // Position the track when the week changes (external rail clicks, arrows,
  // keyboard, or a gesture that already committed a new index).
  useLayoutEffect(() => {
    const vp = viewport.current;
    if (!vp) return;
    widthRef.current = vp.clientWidth;
    const distance = Math.abs(index - previousIndex.current);
    previousIndex.current = index;

    if (firstRender.current || reducedMotion()) {
      firstRender.current = false;
      apply(-index * vp.clientWidth, false);
      animating.current = false;
      return;
    }

    const duration = Math.min(720, 440 + distance * 26);
    animating.current = true;
    apply(-index * vp.clientWidth, true, duration);
    window.clearTimeout(animTimer.current);
    animTimer.current = window.setTimeout(() => {
      animating.current = false;
    }, duration + 40);
  }, [index, apply]);

  // Keep the track aligned when the window width changes (no animation).
  // Height changes are ignored: the viewport height animates with the active
  // slide, and re-aligning on those frames would snap the slide transition.
  useEffect(() => {
    const vp = viewport.current;
    if (!vp) return;
    const ro = new ResizeObserver(() => {
      const w = vp.clientWidth;
      if (!w || w === widthRef.current) return;
      widthRef.current = w;
      apply(-indexRef.current * w, false);
    });
    ro.observe(vp);
    return () => ro.disconnect();
  }, [apply]);

  // The page height follows the active slide, softly.
  useLayoutEffect(() => {
    const slide = slides.current[index];
    if (!slide) return;
    const measure = () => {
      const h = slide.getBoundingClientRect().height;
      if (h > 0) setHeight(Math.round(h));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(slide);
    return () => ro.disconnect();
  }, [index]);

  useEffect(() => {
    return () => {
      window.clearTimeout(animTimer.current);
      window.clearTimeout(wheel.current.timer);
      window.clearTimeout(suppressTimer.current);
    };
  }, []);

  const rubber = useCallback((dx: number) => {
    if ((indexRef.current === 0 && dx > 0) || (indexRef.current === items.length - 1 && dx < 0)) {
      return dx * 0.32;
    }
    return dx;
  }, [items.length]);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" || animating.current) return;
    drag.current = {
      id: e.pointerId,
      active: false,
      startX: e.clientX,
      startY: e.clientY,
      dx: 0,
      lastX: e.clientX,
      lastT: performance.now(),
      vx: 0,
    };
    clearSuppressClick();
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (d.id !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;

    if (!d.active) {
      if (Math.abs(dx) < 10 || Math.abs(dx) <= Math.abs(dy) * 1.15) return;
      d.active = true;
      viewport.current?.setPointerCapture(e.pointerId);
      track.current?.classList.add("is-dragging");
    }

    const now = performance.now();
    const dt = now - d.lastT;
    if (dt > 0) d.vx = 0.7 * d.vx + 0.3 * ((e.clientX - d.lastX) / dt);
    d.lastX = e.clientX;
    d.lastT = now;
    d.dx = rubber(dx);
    apply(-indexRef.current * widthRef.current + d.dx, false);
  };

  const finishPointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (d.id !== e.pointerId) return;
    d.id = -1;
    if (!d.active) return;
    d.active = false;
    track.current?.classList.remove("is-dragging");
    if (Math.abs(d.dx) > 8) armSuppressClick();

    const w = widthRef.current || 1;
    const moved = Math.abs(d.dx) > w * 0.16 || Math.abs(d.vx) > 0.45;
    let target = indexRef.current;
    if (moved) {
      const direction = Math.abs(d.dx) > 6 ? (d.dx < 0 ? 1 : -1) : (d.vx < 0 ? 1 : -1);
      target = clamp(indexRef.current + direction, 0, items.length - 1);
    }
    if (target !== indexRef.current) onIndexChange(target);
    else settleBack();
  };

  // A cancelled gesture (the browser took over a vertical scroll, for
  // example) never navigates; the slide eases back to where it started.
  const cancelPointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (d.id !== e.pointerId) return;
    d.id = -1;
    if (!d.active) return;
    d.active = false;
    track.current?.classList.remove("is-dragging");
    clearSuppressClick();
    settleBack();
  };

  // Horizontal wheel / trackpad gestures move the slide with the hand.
  useEffect(() => {
    const vp = viewport.current;
    if (!vp) return;

    const onWheel = (e: WheelEvent) => {
      const horizontal = e.shiftKey
        ? Math.abs(e.deltaY) >= Math.abs(e.deltaX)
        : Math.abs(e.deltaX) > Math.abs(e.deltaY);
      if (!horizontal) return;

      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? widthRef.current : 1;
      const raw = (e.shiftKey && Math.abs(e.deltaX) < Math.abs(e.deltaY) ? e.deltaY : e.deltaX) * unit;
      if (Math.abs(raw) < 0.5) return;

      if (animating.current) {
        e.preventDefault();
        return;
      }
      const now = performance.now();
      if (now < wheel.current.cooldown) {
        e.preventDefault();
        return;
      }

      e.preventDefault();
      const w = widthRef.current;
      if (!w) return;

      const state = wheel.current;
      if (!state.active) {
        state.active = true;
        state.acc = 0;
        track.current?.classList.add("is-dragging");
      }
      state.acc -= raw;

      let offset = state.acc;
      if ((indexRef.current === 0 && offset > 0) || (indexRef.current === items.length - 1 && offset < 0)) {
        offset *= 0.32;
      } else {
        offset = clamp(offset, -w, w);
      }
      apply(-indexRef.current * w + offset, false);

      window.clearTimeout(state.timer);
      state.timer = window.setTimeout(() => {
        const acc = state.acc;
        state.acc = 0;
        state.active = false;
        track.current?.classList.remove("is-dragging");

        const width = widthRef.current;
        const moved = Math.abs(acc) > width * 0.15;
        let target = indexRef.current;
        if (moved) {
          const direction = acc < 0 ? 1 : -1;
          target = clamp(indexRef.current + direction, 0, items.length - 1);
        }
        state.cooldown = performance.now() + 300;
        if (target !== indexRef.current) onIndexChange(target);
        else settleBack();
      }, 130);
    };

    vp.addEventListener("wheel", onWheel, { passive: false });
    return () => vp.removeEventListener("wheel", onWheel);
  }, [apply, items.length, onIndexChange, settleBack]);

  return (
    <div className="pager" role="region" aria-roledescription="carousel" aria-label="Weekly dashboards">
      <div
        ref={viewport}
        className="pager-viewport"
        style={height !== null ? { height } : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishPointer}
        onPointerCancel={cancelPointer}
        onClickCapture={(e) => {
          const until = suppressClickUntil.current;
          if (!until) return;
          clearSuppressClick();
          if (performance.now() > until || e.detail === 0) return;
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        <div ref={track} className="pager-track">
          {items.map((key, i) => {
            const active = i === index;
            return (
              <div
                key={key}
                ref={(el) => {
                  slides.current[i] = el;
                }}
                className={`pager-slide${active ? " is-active" : ""}`}
                role="group"
                aria-roledescription="slide"
                aria-label={label ? label(i) : `Week ${i + 1} of ${items.length}`}
                aria-hidden={!active}
                inert={!active}
              >
                {renderItem(i, active)}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
