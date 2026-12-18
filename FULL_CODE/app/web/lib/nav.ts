export type NavKey =
  | "overview"
  | "issues"
  | "feedback"
  | "unlocated-feedback"
  | "departments"
  | "stores"
  | "store-search"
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
  { key: "unlocated-feedback", label: "Unlocated Feedback", href: "/unlocated-feedback" },
  { key: "departments", label: "Departments", href: "/departments" },
  { key: "stores", label: "Stores", href: "/stores" },
  { key: "store-search", label: "Store Search", href: "/store-search" },
  { key: "watchlist", label: "Emerging Issue Detection", href: "/watchlist" },
  { key: "action-center", label: "Action Center", href: "/action-center" },
];

/** Append the shared region/week context to an in-app route. */
export function withContext(href: string, region: string, week: string): string {
  if (!region || !week) return href;
  const params = new URLSearchParams({ region, week });
  return `${href}?${params.toString()}`;
}

/** Link to a feedback page filtered to one issue type, keeping region/week context. */
export function feedbackForIssue(
  issueTypeId: string,
  region: string,
  week: string,
  basePath: string = "/feedback"
): string {
  const params = new URLSearchParams();
  if (region) params.set("region", region);
  if (week) params.set("week", week);
  if (issueTypeId) params.set("issue", issueTypeId);
  const query = params.toString();
  return query ? `${basePath}?${query}` : basePath;
}

export function navItemForPath(pathname: string): NavItem {
  const normalized = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  // The store detail route is part of the Store Search section.
  if (normalized === "/store-search" || normalized.startsWith("/store/")) {
    return NAV_ITEMS.find((item) => item.key === "store-search") ?? NAV_ITEMS[0];
  }
  return (
    NAV_ITEMS.find((item) =>
      item.href === "/" ? normalized === "/" : normalized === item.href || normalized.startsWith(`${item.href}/`)
    ) ?? NAV_ITEMS[0]
  );
}
