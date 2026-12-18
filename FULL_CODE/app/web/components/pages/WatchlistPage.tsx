"use client";

import { useDashboard } from "@/components/DashboardContext";
import { WatchList } from "@/components/WatchList";
import { Info } from "@/components/icons";
import { IssueLink } from "@/components/IssueLink";
import { flagContextParts, weekLabel } from "@/lib/format";
import { storeNameLookup } from "@/lib/views";

export function WatchlistPage() {
  const d = useDashboard();
  if (!d.brief) return null;
  const brief = d.brief;
  const emerging = brief.emerging ?? [];
  const flags = d.flags;
  const flagsReady = d.flagsStatus === "ready";
  const storeNames = storeNameLookup(d.weeksData);

  const weekByStart = new Map(d.weeks.map((w) => [w.week_start, w]));
  const seasonFlags = [...flags].sort(
    (a, b) =>
      b.as_of_week_start.localeCompare(a.as_of_week_start) || b.confidence - a.confidence
  );
  const weeksWithFlags = new Set(flags.map((flag) => flag.as_of_week_start)).size;
  const storesFlagged = new Set(flags.map((flag) => flag.store_id)).size;

  return (
    <div className="page">
      <section className="lede">
        <div>
          <h2>
            Emerging Issue Detection <span>· {brief.region}</span>
          </h2>
          <p>
            {brief.week_label} · {emerging.length === 0 ? "clear this week" : `${emerging.length} active this week`} ·{" "}
            {flagsReady
              ? `${flags.length} flag${flags.length === 1 ? "" : "s"} this season`
              : d.flagsStatus === "error"
                ? "emerging issue flags unavailable"
                : "loading emerging issue flags…"}
          </p>
        </div>
      </section>

      <div className="content">
        <div className="col-main">
          {d.flagsStatus === "error" && (
            <section className="notice" style={{ marginBottom: 18, padding: "18px 20px" }}>
              <h3>Could not load emerging issue flags</h3>
              <p>{d.flagsError ?? "The flag ledger is unavailable right now."}</p>
              <div className="modal-actions" style={{ justifyContent: "flex-start", marginTop: 12 }}>
                <button type="button" className="btn btn-primary" onClick={d.retryFlags}>
                  Retry
                </button>
              </div>
            </section>
          )}

          <WatchList emerging={emerging} onOpenQuote={d.openQuote} title="Active this week" />

          <div className="list-head">
            <h3>Season ledger</h3>
            <span>
              {flagsReady
                ? `${flags.length} flag${flags.length === 1 ? "" : "s"} in ${brief.region} across ${d.weeks.length} weeks`
                : d.flagsStatus === "error"
                  ? "flags unavailable"
                  : "loading flags…"}
            </span>
          </div>

          <section className="side-card ledger-card" aria-busy={d.flagsStatus === "loading"}>
            {d.flagsStatus === "loading" ? (
              <p className="side-empty">
                <span className="ok">
                  <Info />
                </span>
                Loading this season&apos;s emerging issue flags…
              </p>
            ) : d.flagsStatus === "error" ? (
              <p className="side-empty">
                <span className="ok">
                  <Info />
                </span>
                The season ledger is unavailable until the flags load.
              </p>
            ) : seasonFlags.length === 0 ? (
              <p className="side-empty">
                <span className="ok">
                  <Info />
                </span>
                No emerging issue flags were recorded for {brief.region} this season.
              </p>
            ) : (
              <ul className="ledger-list">
                {seasonFlags.map((flag) => {
                  const flagWeek = weekByStart.get(flag.as_of_week_start);
                  const isCurrent = flag.as_of_week_start === d.week;
                  const evidence = Array.isArray(flag.evidence_feedback_ids)
                    ? flag.evidence_feedback_ids
                    : String(flag.evidence_feedback_ids || "")
                        .split(";")
                        .filter(Boolean);
                  const context = flagContextParts(flag);
                  return (
                    <li
                      key={`${flag.as_of_week_start}-${flag.store_id}-${flag.issue_type_id}`}
                      className={`ledger-row${isCurrent ? " is-current" : ""}`}
                    >
                      <div className="ledger-week">
                        <span className="ledger-wk">
                          {flagWeek ? `W${String(flagWeek.week_index).padStart(2, "0")}` : "—"}
                        </span>
                        <span className="ledger-date">
                          {flagWeek ? weekLabel(flagWeek.week_start, flagWeek.week_end) : flag.as_of_week_start}
                        </span>
                      </div>
                      <div className="ledger-main">
                        <b>
                          <span className="flag-pill">Flag</span>{" "}
                          <IssueLink
                            issueTypeId={flag.issue_type_id}
                            region={d.region}
                            week={flag.as_of_week_start}
                            title={`Open feedback for ${flag.issue_type ?? flag.issue_type_id}`}
                          >
                            {flag.issue_type ?? flag.issue_type_id}
                          </IssueLink>
                        </b>
                        <span className="ledger-store">
                          {flag.store_name ?? storeNames[flag.store_id] ?? flag.store_id}
                          {flag.owner_function ? ` · ${flag.owner_function}` : ""}
                        </span>
                        {context.length > 0 && (
                          <span className="ledger-context">{context.join(" · ")}</span>
                        )}
                        <details className="flag-ev">
                          <summary>
                            Evidence · {evidence.length} record{evidence.length === 1 ? "" : "s"} · same
                            store, week &amp; issue
                          </summary>
                          <div className="chips">
                            {evidence.map((id) => (
                              <button
                                key={id}
                                type="button"
                                className="chip"
                                onClick={() => d.openQuote(id)}
                                title="Open the source record"
                              >
                                {id}
                              </button>
                            ))}
                          </div>
                        </details>
                      </div>
                      <div className="ledger-side">
                        <span className="conf">{(flag.confidence * 100).toFixed(0)}%</span>
                        <button
                          type="button"
                          className="btn btn-secondary btn-xs"
                          onClick={() => d.setWeek(flag.as_of_week_start)}
                          disabled={isCurrent}
                        >
                          {isCurrent ? "Viewing" : "View week"}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <aside className="col-side">
          <section className="side-card">
            <div className="side-head">
              <h3>This season</h3>
              <span className="side-count">{d.weeks.length} weeks</span>
            </div>
            <table className="mini">
              <tbody>
                <tr>
                  <td>Emerging issue flags</td>
                  <td className="num">{flagsReady ? flags.length : "—"}</td>
                </tr>
                <tr>
                  <td>Weeks with a flag</td>
                  <td className="num">{flagsReady ? weeksWithFlags : "—"}</td>
                </tr>
                <tr>
                  <td>Stores flagged</td>
                  <td className="num">{flagsReady ? storesFlagged : "—"}</td>
                </tr>
                <tr>
                  <td>Active this week</td>
                  <td className="num">{emerging.length}</td>
                </tr>
              </tbody>
            </table>
            <p className="side-copy">
              A flag means a store-week deviates from what its usual volume and the chain-wide share would predict,
              backed by at least two records from that same store, that same week and that same issue type — using
              only feedback up to the week&apos;s Sunday.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
