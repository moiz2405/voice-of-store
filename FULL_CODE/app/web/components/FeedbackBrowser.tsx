"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useDashboard } from "./DashboardContext";
import { ArrowUpRight, Info, MapPinIcon } from "./icons";
import { IssueLink } from "./IssueLink";
import { PillFilterNav } from "./PillFilterNav";
import { api } from "@/lib/api";
import { feedbackForIssue, withContext } from "@/lib/nav";
import type { FeedbackListRow } from "@/lib/types";
import { formatChannel } from "@/lib/views";

export type FeedbackMode = "mapped" | "unlocated";

type ListState = {
  key: string;
  rows: FeedbackListRow[];
  error: string | null;
};

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/**
 * Shared list UI for the two feedback pages:
 * - "mapped": feedback rows that carried a store_id in the source CSV.
 * - "unlocated": rows without a store_id whose store was located from the text.
 */
export function FeedbackBrowser({ mode }: { mode: FeedbackMode }) {
  const d = useDashboard();
  const brief = d.brief;
  const taxonomy = d.meta.taxonomy;
  const searchParams = useSearchParams();
  const groupId = useId();
  const issueParam = searchParams.get("issue") ?? "";
  const selectedIssue =
    issueParam && Object.prototype.hasOwnProperty.call(taxonomy, issueParam) ? issueParam : "";
  const [channel, setChannel] = useState("all");
  const [department, setDepartment] = useState("all");

  const isUnlocated = mode === "unlocated";
  const locatedBy = isUnlocated ? "text" : "store_id";
  const basePath = isUnlocated ? "/unlocated-feedback" : "/feedback";
  const requestKey = `${d.region}|${d.week}|${locatedBy}`;
  const [state, setState] = useState<ListState | null>(null);

  useEffect(() => {
    if (!d.region || !d.week) return;
    let alive = true;
    api
      .feedbackList({ region: d.region, week: d.week, locatedBy })
      .then((res) => {
        if (alive) setState({ key: requestKey, rows: res.rows, error: null });
      })
      .catch((e) => {
        if (alive) {
          setState({
            key: requestKey,
            rows: [],
            error: (e as Error).message || "Could not load feedback",
          });
        }
      });
    return () => {
      alive = false;
    };
  }, [d.region, d.week, locatedBy, requestKey]);

  // Page-scoped filters start fresh when the region or week changes.
  useEffect(() => {
    setChannel("all");
    setDepartment("all");
  }, [d.region, d.week, locatedBy]);

  const loading = state?.key !== requestKey;
  const rows = useMemo(() => (loading ? [] : state?.rows ?? []), [loading, state]);
  const error = loading ? null : state?.error ?? null;

  if (!brief) return null;

  const issueName = (id: string) => taxonomy[id]?.issue_type ?? id;

  const issueCounts = new Map<string, number>();
  for (const row of rows) {
    issueCounts.set(row.issue_type_id, (issueCounts.get(row.issue_type_id) ?? 0) + 1);
  }
  const issueOptions = Array.from(issueCounts.keys()).sort(
    (a, b) =>
      (issueCounts.get(b) ?? 0) - (issueCounts.get(a) ?? 0) ||
      issueName(a).localeCompare(issueName(b))
  );
  if (selectedIssue && !issueCounts.has(selectedIssue)) issueOptions.push(selectedIssue);

  // Department and channel counts describe the currently selected issue.
  const scopeCards = selectedIssue
    ? rows.filter((row) => row.issue_type_id === selectedIssue)
    : rows;

  const channels = new Map<string, number>();
  for (const row of scopeCards) {
    channels.set(row.channel, (channels.get(row.channel) ?? 0) + 1);
  }
  const activeChannel = channel !== "all" && channels.has(channel) ? channel : "all";

  const deptCounts = new Map<string, number>();
  for (const row of scopeCards) {
    deptCounts.set(row.owner_function, (deptCounts.get(row.owner_function) ?? 0) + 1);
  }
  const deptOrder: string[] = [];
  for (const r of brief.routing ?? []) {
    if (deptCounts.has(r.owner_function) && !deptOrder.includes(r.owner_function)) {
      deptOrder.push(r.owner_function);
    }
  }
  for (const owner of deptCounts.keys()) {
    if (!deptOrder.includes(owner)) deptOrder.push(owner);
  }
  const activeDepartment =
    department !== "all" && deptCounts.has(department) ? department : "all";

  const visible = scopeCards.filter(
    (row) =>
      (activeChannel === "all" || row.channel === activeChannel) &&
      (activeDepartment === "all" || row.owner_function === activeDepartment)
  );

  const groups = deptOrder
    .filter((owner) => activeDepartment === "all" || owner === activeDepartment)
    .map((owner) => ({
      owner,
      label: owner || "Unassigned",
      cards: visible.filter((row) => row.owner_function === owner),
    }))
    .filter((group) => group.cards.length > 0);

  const channelEntries = Array.from(channels.entries()).sort((a, b) => b[1] - a[1]);
  const issueFilterOptions = [
    {
      value: "",
      label: "All issues",
      count: rows.length,
      href: withContext(basePath, brief.region, brief.week_start),
    },
    ...issueOptions.map((id) => ({
      value: id,
      label: issueName(id),
      count: issueCounts.get(id) ?? 0,
      href: feedbackForIssue(id, brief.region, brief.week_start, basePath),
    })),
  ];
  const departmentFilterOptions = [
    { value: "all", label: "All departments", count: scopeCards.length },
    ...deptOrder.map((owner) => ({
      value: owner,
      label: owner || "Unassigned",
      count: deptCounts.get(owner) ?? 0,
    })),
  ];
  const channelFilterOptions = [
    { value: "all", label: "All channels", count: scopeCards.length },
    ...channelEntries.map(([key, count]) => ({
      value: key,
      label: formatChannel(key),
      count,
    })),
  ];

  const loadingLabel = isUnlocated ? "Loading unlocated feedback…" : "Loading feedback records…";

  return (
    <div className="page">
      <section className="lede">
        <div>
          <h2>
            {isUnlocated ? "Unlocated Feedback" : "Feedback"} <span>· {brief.region}</span>
          </h2>
          <p>
            {loading ? (
              `${brief.week_label} · ${loadingLabel}`
            ) : (
              <>
                {brief.week_label} · {plural(scopeCards.length, "feedback record")}
                {isUnlocated
                  ? ` located from text${selectedIssue ? ` · ${issueName(selectedIssue)}` : ""}`
                  : selectedIssue
                    ? ` for ${issueName(selectedIssue)}`
                    : " with a store ID"}{" "}
                · {plural(deptOrder.length, "department")} · {plural(channels.size, "channel")}
              </>
            )}
          </p>
        </div>
      </section>

      {isUnlocated && (
        <div className="located-banner" role="note">
          <span className="located-banner-icon" aria-hidden="true">
            <MapPinIcon size={15} />
          </span>
          <div className="located-banner-copy">
            <strong>Found by reading the statement</strong>
            <p>
              These feedback records had no store ID in the source CSV. Each store below was located
              from the text itself — a store locality or city named in the statement — and is listed
              here separately from the store-ID feedback.
            </p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="empty-state" aria-busy="true">
          <span className="ico">
            <Info />
          </span>
          <p>{loadingLabel}</p>
        </div>
      ) : error ? (
        <div className="empty-state">
          <span className="ico">
            <Info />
          </span>
          <p>Could not load feedback: {error}</p>
        </div>
      ) : rows.length === 0 ? (
        <div className="empty-state">
          <span className="ico">
            <Info />
          </span>
          <p>
            {isUnlocated
              ? "No feedback was located from text for this week."
              : "No feedback with a store ID was recorded for this week."}
          </p>
        </div>
      ) : (
        <>
          <PillFilterNav
            ariaLabel={isUnlocated ? "Filter unlocated feedback" : "Filter feedback"}
            filters={[
              {
                id: "issue",
                label: "Issue",
                value: selectedIssue,
                valueLabel: selectedIssue ? issueName(selectedIssue) : "All issues",
                active: selectedIssue !== "",
                options: issueFilterOptions,
              },
              {
                id: "department",
                label: "Department",
                value: activeDepartment,
                valueLabel: activeDepartment === "all" ? "All departments" : activeDepartment,
                active: activeDepartment !== "all",
                options: departmentFilterOptions,
                onSelect: setDepartment,
              },
              {
                id: "channel",
                label: "Channel",
                value: activeChannel,
                valueLabel: activeChannel === "all" ? "All channels" : formatChannel(activeChannel),
                active: activeChannel !== "all",
                options: channelFilterOptions,
                onSelect: setChannel,
              },
            ]}
          />

          {groups.length === 0 ? (
            <div className="empty-state">
              <span className="ico">
                <Info />
              </span>
              <p>No feedback records match these filters.</p>
            </div>
          ) : (
            groups.map((group, index) => {
              const headingId = `${groupId}-group-${index}`;
              return (
                <section key={group.owner} className="dept-group" aria-labelledby={headingId}>
                  <div className="list-head dept-group-head">
                    <h3 id={headingId}>{group.label}</h3>
                    <span>{plural(group.cards.length, "record")}</span>
                  </div>
                  <div className="quote-grid">
                    {group.cards.map((card) => (
                      <article
                        key={card.feedback_id}
                        className="quote-card"
                        role="button"
                        tabIndex={0}
                        onClick={() => d.openQuote(card.feedback_id)}
                        onKeyDown={(e) => {
                          if (e.target !== e.currentTarget) return;
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            d.openQuote(card.feedback_id);
                          }
                        }}
                        title="Open the source record"
                      >
                        <span className="quote-card-top">
                          <span className={`sev ${card.severity}`}>{card.severity}</span>
                          <span
                            className={`actionable-pill${card.actionable ? " is-on" : " is-off"}`}
                          >
                            {card.actionable ? "Actionable" : "Not actionable"}
                          </span>
                          <span className="quote-channel">{formatChannel(card.channel)}</span>
                        </span>
                        <IssueLink
                          className="quote-issue"
                          issueTypeId={card.issue_type_id}
                          basePath={basePath}
                          title={`Open feedback for ${card.issue_type}`}
                        >
                          {card.issue_type}
                        </IssueLink>
                        <span className="quote-text">“{card.text}”</span>
                        <span className="quote-meta">
                          <span>
                            {card.store_name || "Store not recorded"}
                            {isUnlocated && (
                              <span className="located-tag"> · located from text</span>
                            )}
                          </span>
                          <span className="mono">{card.feedback_id}</span>
                          <span className="quote-open">
                            Source record <ArrowUpRight />
                          </span>
                        </span>
                      </article>
                    ))}
                  </div>
                </section>
              );
            })
          )}

          <p className="page-caveat">
            {isUnlocated
              ? `Showing feedback records without a store ID whose store was located from the feedback text in ${brief.region}, week ${brief.week_index}${
                  selectedIssue ? `, filtered to ${issueName(selectedIssue)}` : ""
                }. Open any card to see its channel, timestamp, full text and source record.`
              : `Showing all feedback records with a store ID in ${brief.region}, week ${brief.week_index}${
                  selectedIssue ? `, filtered to ${issueName(selectedIssue)}` : ""
                }, grouped by owning department. Open any card to see its channel, timestamp, store and source record.`}
          </p>
        </>
      )}
    </div>
  );
}
