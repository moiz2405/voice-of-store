"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { Check, ChevronDown } from "./icons";

export type PillFilterOption = {
  value: string;
  label: string;
  count?: number;
  /** Render the option as a link instead of a button. */
  href?: string;
};

export type PillFilter = {
  id: string;
  label: string;
  value: string;
  valueLabel: string;
  /** True when the filter is narrowed beyond its default option. */
  active?: boolean;
  options: PillFilterOption[];
  onSelect?: (value: string) => void;
};

/**
 * A pill-shaped row of dropdown filters. Each capsule opens its own list
 * directly underneath, and several lists can stay open at once. Clicking
 * outside the nav, moving focus out of it, or pressing Escape closes them.
 */
export function PillFilterNav({
  filters,
  ariaLabel,
}: {
  filters: PillFilter[];
  ariaLabel: string;
}) {
  const baseId = useId();
  const navRef = useRef<HTMLDivElement>(null);
  const [openIds, setOpenIds] = useState<string[]>([]);

  const triggerId = useCallback((id: string) => `${baseId}-${id}-trigger`, [baseId]);
  const menuId = useCallback((id: string) => `${baseId}-${id}-menu`, [baseId]);

  const focusTrigger = useCallback(
    (id: string) => {
      document.getElementById(triggerId(id))?.focus();
    },
    [triggerId]
  );

  const closeDropdown = useCallback((id: string) => {
    setOpenIds((prev) => (prev.includes(id) ? prev.filter((openId) => openId !== id) : prev));
  }, []);

  const closeAll = useCallback(() => {
    setOpenIds((prev) => (prev.length === 0 ? prev : []));
  }, []);

  const openDropdown = useCallback((id: string) => {
    setOpenIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);

  const toggleDropdown = useCallback((id: string) => {
    setOpenIds((prev) =>
      prev.includes(id) ? prev.filter((openId) => openId !== id) : [...prev, id]
    );
  }, []);

  const anyOpen = openIds.length > 0;

  // Clicking anywhere outside the navigation closes every open dropdown.
  useEffect(() => {
    if (!anyOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const nav = navRef.current;
      if (nav && !nav.contains(event.target as Node)) closeAll();
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [anyOpen, closeAll]);

  // Escape closes the dropdown that holds focus (or all of them if focus is
  // elsewhere) and returns focus to its capsule.
  useEffect(() => {
    if (!anyOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const active = document.activeElement as HTMLElement | null;
      const item = active?.closest<HTMLElement>("[data-pill-filter]");
      const id = item && navRef.current?.contains(item) ? item.dataset.pillFilter : undefined;
      if (id && openIds.includes(id)) {
        closeDropdown(id);
        focusTrigger(id);
      } else {
        closeAll();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [anyOpen, openIds, closeAll, closeDropdown, focusTrigger]);

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget as Node | null;
    if (next && !event.currentTarget.contains(next)) closeAll();
  };

  const handleTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, id: string) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const key = event.key;
    openDropdown(id);
    window.requestAnimationFrame(() => {
      const menu = document.getElementById(menuId(id));
      const options = menu?.querySelectorAll<HTMLElement>("[data-pill-option]");
      if (!options || options.length === 0) return;
      (key === "ArrowUp" ? options[options.length - 1] : options[0])?.focus();
    });
  };

  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const keys = ["ArrowDown", "ArrowUp", "Home", "End"];
    if (!keys.includes(event.key)) return;
    const options = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>("[data-pill-option]")
    );
    if (options.length === 0) return;
    const current = options.indexOf(document.activeElement as HTMLElement);
    let next = current;
    if (event.key === "ArrowDown") next = current < 0 ? 0 : (current + 1) % options.length;
    else if (event.key === "ArrowUp") next = current <= 0 ? options.length - 1 : current - 1;
    else if (event.key === "Home") next = 0;
    else next = options.length - 1;
    event.preventDefault();
    options[next]?.focus();
  };

  const selectOption = (filter: PillFilter, value: string) => {
    filter.onSelect?.(value);
    closeDropdown(filter.id);
    focusTrigger(filter.id);
  };

  return (
    <div
      ref={navRef}
      className="pill-nav"
      role="group"
      aria-label={ariaLabel}
      onBlur={handleBlur}
    >
      {filters.map((filter) => {
        const open = openIds.includes(filter.id);
        const selectedCount = filter.options.find((option) => option.value === filter.value)?.count;
        return (
          <div
            key={filter.id}
            className={`pill-item${open ? " is-open" : ""}`}
            data-pill-filter={filter.id}
            style={open ? { zIndex: openIds.indexOf(filter.id) + 1 } : undefined}
          >
            <button
              type="button"
              id={triggerId(filter.id)}
              className={`pill-trigger${filter.active ? " has-value" : ""}`}
              aria-expanded={open}
              aria-controls={menuId(filter.id)}
              onClick={() => toggleDropdown(filter.id)}
              onKeyDown={(event) => handleTriggerKeyDown(event, filter.id)}
            >
              <span className="pill-trigger-copy">
                <span className="pill-trigger-label">{filter.label}</span>
                <span className="pill-trigger-value" title={filter.valueLabel}>
                  {filter.valueLabel}
                </span>
              </span>
              {selectedCount !== undefined && (
                <span className="pill-count">{selectedCount}</span>
              )}
              <span className="pill-chevron" aria-hidden="true">
                <ChevronDown size={14} />
              </span>
            </button>

            <div
              id={menuId(filter.id)}
              className="pill-menu"
              role="group"
              aria-labelledby={triggerId(filter.id)}
              inert={!open}
              onKeyDown={handleMenuKeyDown}
            >
              <ul className="pill-menu-list">
                {filter.options.map((option) => {
                  const selected = option.value === filter.value;
                  const className = `pill-option${selected ? " is-selected" : ""}`;
                  const content = (
                    <>
                      <span className="pill-option-mark" aria-hidden="true">
                        {selected && <Check size={13} />}
                      </span>
                      <span className="pill-option-label">{option.label}</span>
                      {option.count !== undefined && (
                        <span className="pill-option-count">{option.count}</span>
                      )}
                    </>
                  );
                  return (
                    <li key={option.value}>
                      {option.href ? (
                        <Link
                          href={option.href}
                          className={className}
                          data-pill-option="true"
                          aria-current={selected ? "page" : undefined}
                          onClick={() => {
                            closeDropdown(filter.id);
                            focusTrigger(filter.id);
                          }}
                        >
                          {content}
                        </Link>
                      ) : (
                        <button
                          type="button"
                          className={className}
                          data-pill-option="true"
                          aria-pressed={selected}
                          onClick={() => selectOption(filter, option.value)}
                        >
                          {content}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        );
      })}
    </div>
  );
}
