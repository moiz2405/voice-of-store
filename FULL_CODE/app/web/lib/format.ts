const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parts(iso: string) {
  const d = new Date(`${iso}T00:00:00Z`);
  return { day: d.getUTCDate(), month: d.getUTCMonth(), year: d.getUTCFullYear() };
}

/** "13–19 Jul 2026" / "29 Jun – 5 Jul 2026", computed in UTC from the calendar dates. */
export function weekLabel(start: string, end: string): string {
  const a = parts(start);
  const b = parts(end);
  if (a.month === b.month && a.year === b.year) {
    return `${a.day}\u2013${b.day} ${MONTHS[b.month]} ${b.year}`;
  }
  return `${a.day} ${MONTHS[a.month]} \u2013 ${b.day} ${MONTHS[b.month]} ${b.year}`;
}

export function signed(n: number): string {
  return `${n > 0 ? "+" : n < 0 ? "\u2212" : ""}${Math.abs(n)}`;
}

/** "27 Sep" — used for the as-of line. */
export function dayMonth(iso: string): string {
  const p = parts(iso);
  return `${p.day} ${MONTHS[p.month]}`;
}
