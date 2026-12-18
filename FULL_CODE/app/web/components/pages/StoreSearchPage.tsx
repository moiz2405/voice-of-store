"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { useDashboard } from "@/components/DashboardContext";
import { ChevronRight, Info, StoreSearchIcon } from "@/components/icons";
import { api } from "@/lib/api";
import { withContext } from "@/lib/nav";
import type { StoreInfo } from "@/lib/types";
import { shortStoreName } from "@/lib/views";

/** Store lookup: type a store ID, pick a suggestion, open the store's season page. */
export function StoreSearchPage() {
  const d = useDashboard();
  const router = useRouter();
  const [stores, setStores] = useState<StoreInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let alive = true;
    setError(null);
    api
      .stores()
      .then((res) => {
        if (alive) setStores(res.stores);
      })
      .catch((e) => {
        if (alive) {
          setStores([]);
          setError((e as Error).message || "Could not load the store directory");
        }
      });
    return () => {
      alive = false;
    };
  }, [reload]);

  const trimmed = query.trim();
  const needle = trimmed.toLowerCase();

  const matches = useMemo(() => {
    if (!stores || !needle) return [];
    const starts: StoreInfo[] = [];
    const rest: StoreInfo[] = [];
    for (const store of stores) {
      const id = store.store_id.toLowerCase();
      const haystack =
        `${store.store_id} ${store.store_name} ${store.city} ${store.state} ${store.region}`.toLowerCase();
      if (id.startsWith(needle)) starts.push(store);
      else if (haystack.includes(needle)) rest.push(store);
    }
    const byId = (a: StoreInfo, b: StoreInfo) =>
      a.store_id.localeCompare(b.store_id, undefined, { numeric: true });
    starts.sort(byId);
    rest.sort(byId);
    return [...starts, ...rest].slice(0, 8);
  }, [stores, needle]);

  const exact = useMemo(
    () => (stores ?? []).find((store) => store.store_id.toLowerCase() === needle) ?? null,
    [stores, needle]
  );

  // Keep the dashboard's current region/week context so the shell never has to
  // reload another region's briefs just to open a store; the detail payload
  // carries the store's own region regardless of the selected dashboard region.
  const openStore = useCallback(
    (store: StoreInfo) => {
      router.push(withContext(`/store/${encodeURIComponent(store.store_id)}`, d.region, d.week));
    },
    [d.region, d.week, router]
  );

  // Close the suggestion list when clicking anywhere outside the search box.
  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (!boxRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setActive(-1);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setOpen(false);
      setActive(-1);
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) setOpen(true);
      setActive((current) => Math.min(current + 1, matches.length - 1));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((current) => Math.max(current - 1, 0));
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const chosen =
        (active >= 0 ? matches[active] : undefined) ??
        exact ??
        (matches.length === 1 ? matches[0] : undefined);
      if (chosen) openStore(chosen);
    }
  };

  const loading = stores === null && !error;
  const showList = open && needle.length > 0;

  return (
    <div className="page store-search-page">
      <section className="lede store-search-lede">
        <div>
          <h2>Store Search</h2>
          <p>
            Look up any Saffron store by store ID.
            {stores && stores.length > 0
              ? ` ${stores.length} stores across ${new Set(stores.map((store) => store.region)).size} regions.`
              : ""}
          </p>
        </div>
      </section>

      <section className="store-search-card" aria-labelledby="store-search-title">
        <h3 id="store-search-title" className="store-search-title">
          Find a store
        </h3>
        <p className="store-search-sub">
          Start typing a store ID such as <span className="mono">ST-001JY</span>. Suggestions update as
          you type.
        </p>

        <div className="store-search-box" ref={boxRef}>
          <span className="store-search-icon" aria-hidden="true">
            <StoreSearchIcon size={18} />
          </span>
          <input
            ref={inputRef}
            className="store-search-input"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpen(true);
              setActive(-1);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            placeholder="Enter a store ID"
            role="combobox"
            aria-expanded={showList}
            aria-controls="store-search-results"
            aria-autocomplete="list"
            aria-activedescendant={
              active >= 0 && matches[active] ? `store-option-${matches[active].store_id}` : undefined
            }
            autoComplete="off"
            spellCheck={false}
            disabled={loading}
          />
          {query.length > 0 && (
            <button
              type="button"
              className="store-search-clear"
              aria-label="Clear search"
              onClick={() => {
                setQuery("");
                setActive(-1);
                setOpen(false);
                inputRef.current?.focus();
              }}
            >
              ×
            </button>
          )}

          {showList && (
            <ul
              className="store-search-results"
              id="store-search-results"
              role="listbox"
              aria-label="Matching stores"
            >
              {matches.length > 0 ? (
                matches.map((store, index) => (
                  <li
                    key={store.store_id}
                    role="option"
                    id={`store-option-${store.store_id}`}
                    aria-selected={index === active}
                  >
                    <button
                      type="button"
                      className={`store-search-option${index === active ? " is-active" : ""}`}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => openStore(store)}
                    >
                      <span className="store-search-option-main">
                        <span className="store-search-option-id mono">{store.store_id}</span>
                        <span className="store-search-option-name">{shortStoreName(store.store_name)}</span>
                      </span>
                      <span className="store-search-option-meta">
                        {store.city} · {store.region}
                      </span>
                      <ChevronRight />
                    </button>
                  </li>
                ))
              ) : (
                <li className="store-search-empty">
                  No store matches “{trimmed}”. Check the ID and try again.
                </li>
              )}
            </ul>
          )}
        </div>

        {error && (
          <div className="store-search-error" role="alert">
            <Info />
            <span>Could not load the store directory: {error}</span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setReload((count) => count + 1)}
            >
              Retry
            </button>
          </div>
        )}

        {!error && stores && stores.length > 0 && (
          <div className="store-search-examples">
            <span>Try</span>
            {stores.slice(0, 3).map((store) => (
              <button
                key={store.store_id}
                type="button"
                className="store-search-example"
                onClick={() => {
                  setQuery(store.store_id);
                  setActive(-1);
                  setOpen(true);
                  inputRef.current?.focus();
                }}
              >
                {store.store_id}
              </button>
            ))}
          </div>
        )}
      </section>

      {stores && stores.length === 0 && !error && (
        <div className="empty-state">
          <span className="ico">
            <Info />
          </span>
          <p>The store directory is empty.</p>
        </div>
      )}

      <p className="page-caveat">
        Every store is searchable by ID. Selecting a store opens its season detail page with a weekly
        slider.
      </p>
    </div>
  );
}
