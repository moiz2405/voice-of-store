export type NavKey =
  | "overview"
  | "issues"
  | "feedback"
  | "departments"
  | "stores"
  | "watchlist"
  | "action-center";

export type NavItem = {
  key: NavKey;
  label: string;
  href: string;
  blurb: string;
};

export const NAV_ITEMS: NavItem[] = [
  { key: "overview", label: "Overview", href: "/", blurb: "The week at a glance" },
  { key: "issues", label: "Issues", href: "/issues", blurb: "Ranked issues and evidence" },
  { key: "feedback", label: "Feedback", href: "/feedback", blurb: "Quotes from source records" },
  { key: "departments", label: "Departments", href: "/departments", blurb: "Where the work lands" },
  { key: "stores", label: "Stores", href: "/stores", blurb: "Stores mentioned and on watch" },
  { key: "watchlist", label: "Watchlist", href: "/watchlist", blurb: "Emerging store-level flags" },
  { key: "action-center", label: "Action Center", href: "/action-center", blurb: "Escalations and next steps" },
];

/** Append the shared region/week context to an in-app route. */
export function withContext(href: string, region: string, week: string): string {
  if (!region || !week) return href;
  const params = new URLSearchParams({ region, week });
  return `${href}?${params.toString()}`;
}

export function navItemForPath(pathname: string): NavItem {
  const normalized = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  return (
    NAV_ITEMS.find((item) =>
      item.href === "/" ? normalized === "/" : normalized === item.href || normalized.startsWith(`${item.href}/`)
    ) ?? NAV_ITEMS[0]
  );
}
