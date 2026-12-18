import type { Brief, Emerging, Issue, Meta, Quote, Severity } from "./types";

export const SEVERITY_ORDER: Severity[] = ["critical", "high", "medium", "low"];
export const SEVERITY_LABEL: Record<Severity, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};

/** Drop the leading "Saffron " from a store name or format. */
export function shortStoreName(name: string): string {
  return name.replace(/^Saffron\s+/, "");
}

/** Replace underscores in channel names with spaces (e.g. staff_shift_note -> staff shift note). */
export function formatChannel(channel: string): string {
  return channel.replace(/_/g, " ");
}

/** Week labels for a trailing weekly history ending at weekIndex. */
export function historyLabels(history: number[], weekIndex: number): string[] {
  return history.map((_, i) => `W${weekIndex - (history.length - 1 - i)}`);
}

export type QuoteWithIssue = Quote & { issue: Issue };

/** Every distinct quote cited by this week's top issues, in rank order. */
export function collectQuotes(brief: Brief): QuoteWithIssue[] {
  const seen = new Set<string>();
  const out: QuoteWithIssue[] = [];
  for (const issue of brief.top_issues ?? []) {
    for (const quote of issue.quotes ?? []) {
      if (seen.has(quote.feedback_id)) continue;
      seen.add(quote.feedback_id);
      out.push({ ...quote, issue });
    }
  }
  return out;
}

/** Find a store's display format from the region's cached briefs. */
function findFormat(weeksData: Record<string, Brief> | undefined, storeId: string): string {
  if (!weeksData) return "";
  for (const w of Object.values(weeksData)) {
    for (const issue of w.top_issues ?? []) {
      for (const s of issue.affected_stores ?? []) {
        if (s.store_id === storeId) return s.format;
      }
    }
  }
  return "";
}

export type StoreAggregate = {
  store_id: string;
  store_name: string;
  format: string;
  count: number;
  issues: Array<{ issue: Issue; count: number }>;
  emerging: Emerging[];
};

/** Aggregate the stores named in this week's top issues and emerging-issue flags. */
export function aggregateStores(brief: Brief, weeksData?: Record<string, Brief>): StoreAggregate[] {
  const map = new Map<string, StoreAggregate>();

  for (const issue of brief.top_issues ?? []) {
    for (const store of issue.affected_stores ?? []) {
      let entry = map.get(store.store_id);
      if (!entry) {
        entry = {
          store_id: store.store_id,
          store_name: store.store_name,
          format: store.format || findFormat(weeksData, store.store_id),
          count: 0,
          issues: [],
          emerging: [],
        };
        map.set(store.store_id, entry);
      }
      entry.count += store.count;
      entry.issues.push({ issue, count: store.count });
    }
  }

  for (const flag of brief.emerging ?? []) {
    let entry = map.get(flag.store_id);
    if (!entry) {
      entry = {
        store_id: flag.store_id,
        store_name: flag.store_name,
        format: findFormat(weeksData, flag.store_id),
        count: 0,
        issues: [],
        emerging: [],
      };
      map.set(flag.store_id, entry);
    }
    entry.emerging.push(flag);
  }

  return Array.from(map.values()).sort(
    (a, b) =>
      b.emerging.length - a.emerging.length ||
      b.count - a.count ||
      a.store_name.localeCompare(b.store_name)
  );
}

/** Build a store_id -> store_name map from the region's cached weeks. */
export function storeNameLookup(weeksData?: Record<string, Brief>): Record<string, string> {
  const lookup: Record<string, string> = {};
  if (!weeksData) return lookup;
  for (const w of Object.values(weeksData)) {
    for (const e of w.emerging ?? []) lookup[e.store_id] = e.store_name;
  }
  return lookup;
}

export type DepartmentView = {
  owner_function: string;
  count: number;
  share: number;
  issues: Issue[];
  emerging: Emerging[];
  taxonomyTypes: number;
};

/** Combine routing counts with the issues and flags each department owns. */
export function buildDepartments(brief: Brief, meta: Meta): DepartmentView[] {
  const routing = [...(brief.routing ?? [])];
  const known = new Set(routing.map((r) => r.owner_function));

  for (const issue of brief.top_issues ?? []) {
    if (!known.has(issue.owner_function)) {
      routing.push({ owner_function: issue.owner_function, count: 0 });
      known.add(issue.owner_function);
    }
  }
  for (const flag of brief.emerging ?? []) {
    if (!known.has(flag.owner_function)) {
      routing.push({ owner_function: flag.owner_function, count: 0 });
      known.add(flag.owner_function);
    }
  }

  const total = routing.reduce((sum, r) => sum + r.count, 0) || 1;
  const taxonomyCounts: Record<string, number> = {};
  for (const entry of Object.values(meta.taxonomy ?? {})) {
    taxonomyCounts[entry.owner_function] = (taxonomyCounts[entry.owner_function] ?? 0) + 1;
  }

  return routing.map((r) => ({
    owner_function: r.owner_function,
    count: r.count,
    share: r.count / total,
    issues: (brief.top_issues ?? []).filter((i) => i.owner_function === r.owner_function),
    emerging: (brief.emerging ?? []).filter((e) => e.owner_function === r.owner_function),
    taxonomyTypes: taxonomyCounts[r.owner_function] ?? 0,
  }));
}
