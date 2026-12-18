export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Split an ISO date ("2026-07-13") into UTC date parts. */
export function isoParts(iso: string) {
  const d = new Date(`${iso}T00:00:00Z`);
  return { day: d.getUTCDate(), month: d.getUTCMonth(), year: d.getUTCFullYear() };
}

/** "13–19 Jul 2026" / "29 Jun – 5 Jul 2026", computed in UTC from the calendar dates. */
export function weekLabel(start: string, end: string): string {
  const a = isoParts(start);
  const b = isoParts(end);
  if (a.month === b.month && a.year === b.year) {
    return `${a.day}\u2013${b.day} ${MONTHS[b.month]} ${b.year}`;
  }
  return `${a.day} ${MONTHS[a.month]} \u2013 ${b.day} ${MONTHS[b.month]} ${b.year}`;
}

/** "27 Sep" — used for the as-of line. */
export function dayMonth(iso: string): string {
  const p = isoParts(iso);
  return `${p.day} ${MONTHS[p.month]}`;
}

/** Timestamp exactly as recorded in the pack (no viewer-timezone conversion). */
export function sourceTimestamp(iso: string): string {
  return iso.replace("T", " ");
}

export type FlagContext = {
  issue_count?: number;
  store_week_volume?: number;
  local_share?: number;
  chain_share?: number;
  lift?: number;
  prior_2w_count?: number;
};

/** Human-readable causal context for an emerging-issue flag. */
export function flagContextParts(flag: FlagContext): string[] {
  const parts: string[] = [];
  if (
    flag.issue_count !== undefined &&
    flag.store_week_volume !== undefined &&
    flag.local_share !== undefined
  ) {
    parts.push(
      `${flag.issue_count}/${flag.store_week_volume} store reports (${(flag.local_share * 100).toFixed(1)}%)`
    );
  }
  if (flag.chain_share !== undefined && flag.lift !== undefined) {
    parts.push(
      `chain ${(flag.chain_share * 100).toFixed(1)}% · ${flag.lift.toFixed(1)}× lift`
    );
  }
  if (flag.prior_2w_count !== undefined) {
    parts.push(`prior 2 wks ${flag.prior_2w_count}`);
  }
  return parts;
}
