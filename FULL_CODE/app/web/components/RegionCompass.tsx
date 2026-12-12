"use client";

import { useMemo, useRef, type CSSProperties, type KeyboardEvent } from "react";

type Props = {
  regions: string[];
  value: string;
  onChange: (region: string) => void;
};

type Slot = "center" | "north" | "east" | "south" | "west";

const DIRECTIONS: Array<Exclude<Slot, "center">> = ["north", "east", "south", "west"];
const SLOT_ORDER: Slot[] = ["center", ...DIRECTIONS];

const BEARINGS: Record<Slot, number> = {
  north: 0,
  east: 90,
  south: 180,
  west: 270,
  center: 45,
};

const KNOWN_SLOTS: Record<string, Slot> = {
  central: "center",
  center: "center",
  centre: "center",
  north: "north",
  east: "east",
  south: "south",
  west: "west",
};

/** Place the API's regions on the rose: names first, then any remaining slots. */
function placeRegions(regions: string[]): Partial<Record<Slot, string>> {
  const slots: Partial<Record<Slot, string>> = {};
  const rest: string[] = [];

  for (const region of regions) {
    const slot = KNOWN_SLOTS[region.trim().toLowerCase()];
    if (slot && !slots[slot]) slots[slot] = region;
    else rest.push(region);
  }

  for (const slot of SLOT_ORDER) {
    if (slots[slot]) continue;
    const next = rest.shift();
    if (next) slots[slot] = next;
  }

  return slots;
}

// 36 fine ticks; every 30° a medium mark and every 90° a cardinal mark.
const TICKS = Array.from({ length: 36 }, (_, i) => {
  const angle = (i * 10 * Math.PI) / 180;
  const cardinal = i % 9 === 0;
  const medium = i % 3 === 0;
  const inner = cardinal ? 101 : medium ? 106 : 109;
  return {
    x1: 120 + Math.sin(angle) * inner,
    y1: 120 - Math.cos(angle) * inner,
    x2: 120 + Math.sin(angle) * 116,
    y2: 120 - Math.cos(angle) * 116,
    cardinal,
    medium,
  };
});

const DIAMONDS = [45, 135, 225, 315].map((angle) => {
  const radians = (angle * Math.PI) / 180;
  return {
    angle,
    x: 120 + Math.sin(radians) * 88,
    y: 120 - Math.cos(radians) * 88,
  };
});

/**
 * A working regional compass: the rose is built from SVG and HTML buttons.
 * Central sits in the exact centre; North, East, South and West occupy the
 * four bearings. Clicking any node moves the global region selection.
 */
export function RegionCompass({ regions, value, onChange }: Props) {
  const slots = useMemo(() => placeRegions(regions), [regions]);
  const selectedSlot =
    (Object.keys(slots) as Slot[]).find((slot) => slots[slot] === value) ?? "center";
  const nodes = useRef<Partial<Record<Slot, HTMLButtonElement | null>>>({});

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;

    let next: Slot | undefined;
    if (event.key === "ArrowUp") next = "north";
    else if (event.key === "ArrowRight") next = "east";
    else if (event.key === "ArrowDown") next = "south";
    else if (event.key === "ArrowLeft") next = "west";
    else if (event.key === "Home") next = "center";
    if (!next) return;

    const region = slots[next];
    if (!region) return;

    // The page also listens for arrow keys (week stepping). Inside the
    // compass, arrows belong to the compass.
    event.preventDefault();
    event.stopPropagation();
    if (region !== value) onChange(region);
    nodes.current[next]?.focus();
  };

  return (
    <nav className="region-compass-card" aria-label="Region selection" onKeyDown={onKeyDown}>
      <div className="compass-card-head">
        <span className="compass-eyebrow">Regional compass</span>
        <span className="compass-current" aria-hidden="true">
          <i />
          {value}
        </span>
      </div>

      <div
        className="compass-dial"
        style={{ "--bearing": `${BEARINGS[selectedSlot]}deg` } as CSSProperties}
      >
        <svg className="compass-rings" viewBox="0 0 240 240" aria-hidden="true" focusable="false">
          <circle className="compass-ring compass-ring--outer" cx="120" cy="120" r="117" />
          <circle className="compass-ring compass-ring--mid" cx="120" cy="120" r="98" />
          <circle className="compass-ring compass-ring--dash" cx="120" cy="120" r="78" />
          <circle className="compass-ring compass-ring--core" cx="120" cy="120" r="49" />

          <g className="compass-ticks">
            {TICKS.map((tick, i) => (
              <line
                key={i}
                x1={tick.x1}
                y1={tick.y1}
                x2={tick.x2}
                y2={tick.y2}
                className={`compass-tick${tick.cardinal ? " is-cardinal" : tick.medium ? " is-medium" : ""}`}
              />
            ))}
          </g>

          <g className="compass-diamonds">
            {DIAMONDS.map((diamond) => (
              <rect
                key={diamond.angle}
                x={diamond.x - 2.2}
                y={diamond.y - 2.2}
                width="4.4"
                height="4.4"
                transform={`rotate(45 ${diamond.x} ${diamond.y})`}
              />
            ))}
          </g>
        </svg>

        <span
          className={`compass-bearing${selectedSlot === "center" ? " is-resting" : ""}`}
          aria-hidden="true"
        />

        {SLOT_ORDER.map((slot) => {
          const region = slots[slot];
          if (!region) return null;
          const selected = region === value;

          return (
            <span key={slot} className={`compass-slot compass-slot--${slot}`}>
              <button
                ref={(el) => {
                  nodes.current[slot] = el;
                }}
                type="button"
                className={`compass-node compass-node--${slot}${selected ? " is-selected" : ""}`}
                aria-pressed={selected}
                aria-label={`${region} region`}
                title={`View ${region}`}
                onClick={() => onChange(region)}
              >
                {region}
              </button>
            </span>
          );
        })}
      </div>

      <p className="compass-hint" aria-hidden="true">
        Five regions · arrow keys to travel
      </p>

      <p className="sr-only" role="status" aria-live="polite">
        {value} region selected
      </p>
    </nav>
  );
}
