"use client";

import { createContext, useContext } from "react";
import type { Brief, FlagRow, FlagsStatus, Issue, Meta, Summary, Week } from "@/lib/types";

export type DashboardContextValue = {
  meta: Meta;
  summary: Summary | null;
  region: string;
  week: string;
  weeks: Week[];
  weekIndex: number;
  brief: Brief | null;
  weeksData: Record<string, Brief> | undefined;
  flags: FlagRow[];
  flagsStatus: FlagsStatus;
  flagsError: string | null;
  retryFlags: () => void;
  flagsByWeek: Record<string, number>;
  totalFlags: number;
  setRegion: (region: string) => void;
  setWeek: (week: string) => void;
  stepWeek: (delta: number) => void;
  openDetail: (issue: Issue) => void;
  openQuote: (id: string) => void;
};

export const DashboardContext = createContext<DashboardContextValue | null>(null);

export function useDashboard(): DashboardContextValue {
  const value = useContext(DashboardContext);
  if (!value) throw new Error("useDashboard must be used inside AppShell");
  return value;
}
