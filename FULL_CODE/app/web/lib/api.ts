/** Typed API client for the Voice-of-Store FastAPI backend. */
import type { Brief, FeedbackListRow, FeedbackRow, FlagRow, Meta, StoreDetail, StoreInfo, Summary } from "./types";

export const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://127.0.0.1:8000";

async function get<T>(path: string): Promise<T> {
  // Fetch ``path`` from the configured API base and return the parsed
  // JSON; throws with the API's ``detail`` on a non-OK response.
  const res = await fetch(`${API_BASE}${path}`, { cache: "no-store" });
  if (!res.ok) {
    const detail = await res.json().catch(() => ({}));
    throw new Error(detail.detail || `${res.status} ${res.statusText}`);
  }
  return (await res.json()) as T;
}

/** Typed wrappers over the FastAPI endpoints used by the dashboard. */
export const api = {
  meta: () => get<Meta>("/api/meta"),
  briefs: (region: string) =>
    get<{ region: string; weeks: Record<string, Brief> }>(
      `/api/briefs/${encodeURIComponent(region)}`
    ),
  summary: () => get<Summary>("/api/summary"),
  flags: (region?: string) =>
    get<{ count: number; flags: FlagRow[] }>(
      `/api/flags${region ? `?region=${encodeURIComponent(region)}` : ""}`
    ),
  stores: () => get<{ count: number; stores: StoreInfo[] }>("/api/stores"),
  storeDetail: (storeId: string) =>
    get<StoreDetail>(`/api/stores/${encodeURIComponent(storeId)}`),
  feedbackRow: (id: string) => get<FeedbackRow>(`/api/feedback/${encodeURIComponent(id)}`),
  feedbackList: (params: {
    region?: string;
    week?: string;
    locatedBy?: "store_id" | "text";
  } = {}) => {
    const query = new URLSearchParams();
    if (params.region) query.set("region", params.region);
    if (params.week) query.set("week", params.week);
    if (params.locatedBy) query.set("located_by", params.locatedBy);
    const qs = query.toString();
    return get<{ count: number; rows: FeedbackListRow[] }>(`/api/feedback${qs ? `?${qs}` : ""}`);
  },
};
