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
};

export const NAV_ITEMS: NavItem[] = [
  { key: "overview", label: "Overview", href: "/" },
  { key: "issues", label: "Issues", href: "/issues" },
  { key: "feedback", label: "Feedback", href: "/feedback" },
  { key: "departments", label: "Departments", href: "/departments" },
  { key: "stores", label: "Stores", href: "/stores" },
  { key: "watchlist", label: "Watchlist", href: "/watchlist" },
  { key: "action-center", label: "Action Center", href: "/action-center" },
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
