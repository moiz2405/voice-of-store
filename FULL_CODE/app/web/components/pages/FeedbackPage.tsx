"use client";

import { useState } from "react";
import { useDashboard } from "@/components/DashboardContext";
import { ArrowUpRight, Info } from "@/components/icons";
import { collectQuotes, formatChannel } from "@/lib/views";

export function FeedbackPage() {
  const d = useDashboard();
  const [channel, setChannel] = useState("all");
  if (!d.brief) return null;
  const brief = d.brief;
  const quotes = collectQuotes(brief);

  const channels = new Map<string, number>();
  for (const quote of quotes) {
    channels.set(quote.channel, (channels.get(quote.channel) ?? 0) + 1);
  }
  const activeChannel = channel !== "all" && channels.has(channel) ? channel : "all";
  const visible = activeChannel === "all" ? quotes : quotes.filter((q) => q.channel === activeChannel);

  return (
    <div className="page">
      <section className="lede">
        <div>
          <h2>
            Feedback <span>· {brief.region}</span>
          </h2>
          <p>
            {brief.week_label} · {quotes.length} quote{quotes.length === 1 ? "" : "s"} cited by this week&apos;s top
            issues · {channels.size} channel{channels.size === 1 ? "" : "s"}
          </p>
        </div>
      </section>

      {quotes.length === 0 ? (
        <div className="empty-state">
          <span className="ico">
            <Info />
          </span>
          <p>No evidence quotes were attached to this week&apos;s top issues.</p>
        </div>
      ) : (
        <>
          <div className="filter-row" role="group" aria-label="Filter feedback by channel">
            <button
              type="button"
              className={`filter-chip${activeChannel === "all" ? " is-active" : ""}`}
              onClick={() => setChannel("all")}
              aria-pressed={activeChannel === "all"}
            >
              All <span className="filter-count">{quotes.length}</span>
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

          <div className="quote-grid">
            {visible.map((quote) => (
              <button
                key={quote.feedback_id}
                type="button"
                className="quote-card"
                onClick={() => d.openQuote(quote.feedback_id)}
                title="Open the source record"
              >
                <span className="quote-card-top">
                  <span className={`sev ${quote.issue.severity}`}>{quote.issue.severity}</span>
                  {quote.actionable !== undefined && (
                    <span className={`actionable-pill${quote.actionable ? " is-on" : " is-off"}`}>
                      {quote.actionable ? "Actionable" : "Not actionable"}
                    </span>
                  )}
                  <span className="quote-channel">{formatChannel(quote.channel)}</span>
                </span>
                <span className="quote-issue">{quote.issue.issue_type}</span>
                <span className="quote-text">“{quote.text}”</span>
                <span className="quote-meta">
                  <span>{quote.store_name || "Store not recorded"}</span>
                  <span className="mono">{quote.feedback_id}</span>
                  <span className="quote-open">
                    Source record <ArrowUpRight />
                  </span>
                </span>
              </button>
            ))}
          </div>
          <p className="page-caveat">
            Showing quotes cited in the top-5 issues for {brief.region}, week {brief.week_index}. Open any quote to see
            its channel, timestamp, store and raw text.
          </p>
        </>
      )}
    </div>
  );
}
