"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useDashboard } from "@/components/DashboardContext";
import { ArrowUpRight, Info } from "@/components/icons";
import { IssueLink } from "@/components/IssueLink";
import { api } from "@/lib/api";
import { feedbackForIssue, withContext } from "@/lib/nav";
import type { Severity } from "@/lib/types";
import { collectQuotes, formatChannel, storeNameLookup } from "@/lib/views";

type FeedbackCard = {
  feedback_id: string;
  channel: string;
  text: string;
  store_name: string;
  issue_type_id: string;
  issue_type: string;
  owner_function: string;
  severity?: Severity;
  actionable?: number;
};

export function FeedbackPage() {
  const d = useDashboard();
  const searchParams = useSearchParams();
  const issueParam = searchParams.get("issue") ?? "";
  const selectedIssue =
    issueParam && Object.prototype.hasOwnProperty.call(d.meta.taxonomy, issueParam) ? issueParam : "";
  const [channel, setChannel] = useState("all");
  const [department, setDepartment] = useState("all");

  const brief = d.brief;
  const taxonomy = d.meta.taxonomy;
  const quotes = useMemo(() => (brief ? collectQuotes(brief) : []), [brief]);
  const issueQuotes = useMemo<FeedbackCard[]>(
    () =>
      quotes.map((q) => ({
        feedback_id: q.feedback_id,
        channel: q.channel,
        text: q.text,
        store_name: q.store_name,
        issue_type_id: q.issue.issue_type_id,
        issue_type: q.issue.issue_type,
        owner_function: q.issue.owner_function,
        severity: q.severity ?? q.issue.severity,
        actionable: q.actionable,
      })),
    [quotes]
  );

  // Top-5 issue quotes are attached to the brief. When the selected issue only
  // appears as an emerging-issue flag, load its cited evidence records so the
  // link still lands on feedback for that issue.
  const hasTopQuotes =
    selectedIssue !== "" && issueQuotes.some((card) => card.issue_type_id === selectedIssue);
  const emergingForIssue = useMemo(
    () =>
      brief && selectedIssue && !hasTopQuotes
        ? (brief.emerging ?? []).filter((e) => e.issue_type_id === selectedIssue)
        : [],
    [brief, selectedIssue, hasTopQuotes]
  );
  const evidenceKey = useMemo(() => {
    const ids: string[] = [];
    for (const e of emergingForIssue) {
      for (const id of e.evidence_feedback_ids ?? []) {
        if (!ids.includes(id)) ids.push(id);
      }
    }
    return ids.join("|");
  }, [emergingForIssue]);
  const [evidenceState, setEvidenceState] = useState<{
    key: string;
    cards: FeedbackCard[];
  } | null>(null);
  const [evidenceLoading, setEvidenceLoading] = useState(false);
  const storeNames = useMemo(() => storeNameLookup(d.weeksData), [d.weeksData]);

  useEffect(() => {
    if (!selectedIssue || !evidenceKey) {
      setEvidenceState(null);
      setEvidenceLoading(false);
      return;
    }
    let alive = true;
    setEvidenceLoading(true);
    const ids = evidenceKey.split("|").filter(Boolean);
    Promise.all(
      ids.map((id) =>
        api
          .feedbackRow(id)
          .then((row): FeedbackCard => {
            const typeId = row.issue_type_id ?? selectedIssue;
            const info = taxonomy[typeId];
            return {
              feedback_id: row.feedback_id,
              channel: row.channel,
              text: row.text,
              store_name: (row.store_id && storeNames[row.store_id]) || "",
              issue_type_id: typeId,
              issue_type: row.issue_type ?? info?.issue_type ?? typeId,
              owner_function: row.owner_function ?? info?.owner_function ?? "",
              severity: row.severity,
              actionable: row.actionable,
            };
          })
          .catch(() => null)
      )
    ).then((results) => {
      if (!alive) return;
      setEvidenceState({
        key: evidenceKey,
        cards: results.filter((card): card is FeedbackCard => card !== null),
      });
      setEvidenceLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [evidenceKey, selectedIssue, taxonomy, storeNames]);

  if (!brief) return null;

  const issueName = (id: string) => taxonomy[id]?.issue_type ?? id;

  const evidenceCards = evidenceState?.key === evidenceKey ? evidenceState.cards : [];
  const cards: FeedbackCard[] = [...issueQuotes];
  const seenIds = new Set(cards.map((card) => card.feedback_id));
  for (const card of evidenceCards) {
    if (!seenIds.has(card.feedback_id)) {
      seenIds.add(card.feedback_id);
      cards.push(card);
    }
  }
  const usesEmergingEvidence = selectedIssue !== "" && !hasTopQuotes && evidenceKey !== "";
  const loadingEvidence =
    usesEmergingEvidence && (evidenceLoading || evidenceState?.key !== evidenceKey);

  const issueCounts = new Map<string, number>();
  for (const card of cards) {
    issueCounts.set(card.issue_type_id, (issueCounts.get(card.issue_type_id) ?? 0) + 1);
  }
  const issueOptions = Array.from(issueCounts.keys()).sort(
    (a, b) =>
      (issueCounts.get(b) ?? 0) - (issueCounts.get(a) ?? 0) ||
      issueName(a).localeCompare(issueName(b))
  );
  if (selectedIssue && !issueCounts.has(selectedIssue)) issueOptions.push(selectedIssue);

  // Department and channel counts describe the currently selected issue.
  const scopeCards = selectedIssue
    ? cards.filter((card) => card.issue_type_id === selectedIssue)
    : cards;

  const channels = new Map<string, number>();
  for (const card of scopeCards) {
    channels.set(card.channel, (channels.get(card.channel) ?? 0) + 1);
  }
  const activeChannel = channel !== "all" && channels.has(channel) ? channel : "all";

  // Cards are owned by the department responsible for their issue.
  const deptCounts = new Map<string, number>();
  for (const card of scopeCards) {
    const owner = card.owner_function;
    deptCounts.set(owner, (deptCounts.get(owner) ?? 0) + 1);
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
    (card) =>
      (activeChannel === "all" || card.channel === activeChannel) &&
      (activeDepartment === "all" || card.owner_function === activeDepartment)
  );

  const groups = deptOrder
    .filter((owner) => activeDepartment === "all" || owner === activeDepartment)
    .map((owner) => ({
      owner,
      cards: visible.filter((card) => card.owner_function === owner),
    }))
    .filter((group) => group.cards.length > 0);

  return (
    <div className="page">
      <section className="lede">
        <div>
          <h2>
            Feedback <span>· {brief.region}</span>
          </h2>
          <p>
            {brief.week_label} ·{" "}
            {loadingEvidence ? (
              `loading feedback records for ${issueName(selectedIssue)}…`
            ) : (
              <>
                {usesEmergingEvidence
                  ? `${scopeCards.length} feedback record${scopeCards.length === 1 ? "" : "s"} citing ${issueName(
                      selectedIssue
                    )} (emerging-issue evidence)`
                  : selectedIssue
                    ? `${scopeCards.length} quote${scopeCards.length === 1 ? "" : "s"} for ${issueName(selectedIssue)}`
                    : `${scopeCards.length} quote${scopeCards.length === 1 ? "" : "s"} cited by this week's top issues`}{" "}
                · {deptOrder.length} department{deptOrder.length === 1 ? "" : "s"} · {channels.size} channel
                {channels.size === 1 ? "" : "s"}
              </>
            )}
          </p>
        </div>
      </section>

      {issueQuotes.length === 0 && selectedIssue === "" ? (
        <div className="empty-state">
          <span className="ico">
            <Info />
          </span>
          <p>No evidence quotes were attached to this week&apos;s top issues.</p>
        </div>
      ) : (
        <>
          <div className="filter-stack">
            <div className="filter-row" role="group" aria-label="Filter feedback by issue">
              <span className="filter-label">Issue</span>
              <Link
                href={withContext("/feedback", brief.region, brief.week_start)}
                className={`filter-chip${selectedIssue === "" ? " is-active" : ""}`}
                aria-current={selectedIssue === "" ? "page" : undefined}
              >
                All issues <span className="filter-count">{cards.length}</span>
              </Link>
              {issueOptions.map((id) => (
                <Link
                  key={id}
                  href={feedbackForIssue(id, brief.region, brief.week_start)}
                  className={`filter-chip issue-chip${selectedIssue === id ? " is-active" : ""}`}
                  aria-current={selectedIssue === id ? "page" : undefined}
                  title={issueName(id)}
                >
                  {issueName(id)} <span className="filter-count">{issueCounts.get(id) ?? 0}</span>
                </Link>
              ))}
            </div>

            <div className="filter-row" role="group" aria-label="Filter feedback by department">
              <span className="filter-label">Department</span>
              <button
                type="button"
                className={`filter-chip${activeDepartment === "all" ? " is-active" : ""}`}
                onClick={() => setDepartment("all")}
                aria-pressed={activeDepartment === "all"}
              >
                All departments <span className="filter-count">{scopeCards.length}</span>
              </button>
              {deptOrder.map((owner) => (
                <button
                  key={owner}
                  type="button"
                  className={`filter-chip${activeDepartment === owner ? " is-active" : ""}`}
                  onClick={() => setDepartment(owner)}
                  aria-pressed={activeDepartment === owner}
                >
                  {owner} <span className="filter-count">{deptCounts.get(owner)}</span>
                </button>
              ))}
            </div>

            <div className="filter-row" role="group" aria-label="Filter feedback by channel">
              <span className="filter-label">Channel</span>
              <button
                type="button"
                className={`filter-chip${activeChannel === "all" ? " is-active" : ""}`}
                onClick={() => setChannel("all")}
                aria-pressed={activeChannel === "all"}
              >
                All channels <span className="filter-count">{scopeCards.length}</span>
              </button>
              {Array.from(channels.entries())
                .sort((a, b) => b[1] - a[1])
                .map(([key, count]) => (
                  <button
                    key={key}
                    type="button"
                    className={`filter-chip${activeChannel === key ? " is-active" : ""}`}
                    onClick={() => setChannel(key)}
                    aria-pressed={activeChannel === key}
                  >
                    {formatChannel(key)} <span className="filter-count">{count}</span>
                  </button>
                ))}
            </div>
          </div>

          {loadingEvidence ? (
            <div className="empty-state">
              <span className="ico">
                <Info />
              </span>
              <p>Loading feedback records for {issueName(selectedIssue)}…</p>
            </div>
          ) : groups.length === 0 ? (
            <div className="empty-state">
              <span className="ico">
                <Info />
              </span>
              <p>No feedback quotes match these filters.</p>
            </div>
          ) : (
            groups.map((group, index) => (
              <section
                key={group.owner}
                className="dept-group"
                aria-labelledby={`dept-group-${index}`}
              >
                <div className="list-head dept-group-head">
                  <h3 id={`dept-group-${index}`}>{group.owner}</h3>
                  <span>
                    {group.cards.length} quote{group.cards.length === 1 ? "" : "s"}
                  </span>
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
                        {card.severity && <span className={`sev ${card.severity}`}>{card.severity}</span>}
                        {card.actionable !== undefined && (
                          <span className={`actionable-pill${card.actionable ? " is-on" : " is-off"}`}>
                            {card.actionable ? "Actionable" : "Not actionable"}
                          </span>
                        )}
                        <span className="quote-channel">{formatChannel(card.channel)}</span>
                      </span>
                      <IssueLink
                        className="quote-issue"
                        issueTypeId={card.issue_type_id}
                        title={`Open feedback for ${card.issue_type}`}
                      >
                        {card.issue_type}
                      </IssueLink>
                      <span className="quote-text">“{card.text}”</span>
                      <span className="quote-meta">
                        <span>{card.store_name || "Store not recorded"}</span>
                        <span className="mono">{card.feedback_id}</span>
                        <span className="quote-open">
                          Source record <ArrowUpRight />
                        </span>
                      </span>
                    </article>
                  ))}
                </div>
              </section>
            ))
          )}
          <p className="page-caveat">
            {usesEmergingEvidence
              ? `Showing the emerging-issue evidence records for ${issueName(selectedIssue)} in ${brief.region}, week ${brief.week_index}, grouped by owning department. Open any record to see its channel, timestamp, store and raw text.`
              : selectedIssue
                ? `Showing quotes cited for ${issueName(selectedIssue)} in ${brief.region}, week ${brief.week_index}, grouped by owning department. Open any quote to see its channel, timestamp, store and raw text.`
                : `Showing quotes cited in the top-5 issues for ${brief.region}, week ${brief.week_index}, grouped by owning department. Open any quote to see its channel, timestamp, store and raw text.`}
          </p>
        </>
      )}
    </div>
  );
}
