import type { Brief, FeedbackRow, Meta, Summary } from "./types";

export const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://127.0.0.1:8000";

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, { cache: "no-store" });
  if (!res.ok) {
    const detail = await res.json().catch(() => ({}));
    throw new Error(detail.detail || `${res.status} ${res.statusText}`);
  }
  return (await res.json()) as T;
}

export const api = {
  meta: () => get<Meta>("/api/meta"),
  brief: (region: string, week?: string) =>
    get<Brief>(`/api/brief/${encodeURIComponent(region)}${week ? `?week=${week}` : ""}`),
  summary: () => get<Summary>("/api/summary"),
  feedbackRow: (id: string) => get<FeedbackRow>(`/api/feedback/${encodeURIComponent(id)}`),
};
