"use client";

import { useDashboard } from "@/components/DashboardContext";
import { TeamBar } from "@/components/TeamBar";
import { NextSteps } from "@/components/NextSteps";
import { ArrowUpRight } from "@/components/icons";
import { IssueLink } from "@/components/IssueLink";
import { buildDepartments } from "@/lib/views";

export function DepartmentsPage() {
  const d = useDashboard();
  if (!d.brief) return null;
  const brief = d.brief;
  const departments = buildDepartments(brief, d.meta);
  const totalRouted = departments.reduce((sum, dept) => sum + dept.count, 0);

  return (
    <div className="page">
      <section className="lede">
        <div>
          <h2>
            Departments <span>· {brief.region}</span>
          </h2>
          <p>
            {brief.week_label} · {totalRouted.toLocaleString()} routed records across {departments.length}{" "}
            department{departments.length === 1 ? "" : "s"}
          </p>
        </div>
      </section>

      <div className="content">
        <div className="col-main">
          <div className="dept-list">
            {departments.map((dept) => (
              <article className="dept-card" key={dept.owner_function}>
                <div className="dept-head">
                  <div>
                    <span className="section-eyebrow">Owning function</span>
                    <h3>{dept.owner_function}</h3>
                  </div>
                  <div className="dept-total">
                    <b>{dept.count.toLocaleString()}</b>
                    <span>
                      routed · {(dept.share * 100).toFixed(1)}%
                    </span>
                  </div>
                </div>

                <div className="meter dept-meter" aria-hidden="true">
                  <i style={{ width: `${Math.max(2, dept.share * 100)}%` }} />
                </div>

                <div className="dept-body">
                  <div>
                    <h4 className="mini-head">Top issues owned this week</h4>
                    {dept.issues.length === 0 ? (
                      <p className="muted-line">No top-5 issue is owned by this function this week.</p>
                    ) : (
                      <div className="dept-issues">
                        {dept.issues.map((issue) => (
                          <div
                            key={issue.issue_type_id}
                            className="dept-issue"
                            role="button"
                            tabIndex={0}
                            onClick={() => d.openDetail(issue)}
                            onKeyDown={(e) => {
                              if (e.target !== e.currentTarget) return;
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                d.openDetail(issue);
                              }
                            }}
                          >
                            <IssueLink
                              className="dept-issue-title"
                              issueTypeId={issue.issue_type_id}
                              title={`Open feedback for ${issue.issue_type}`}
                            >
                              {issue.issue_type}
                            </IssueLink>
                            <span className="dept-issue-meta">
                              <span className={`sev ${issue.severity}`}>{issue.severity}</span>
                              {issue.count} report{issue.count === 1 ? "" : "s"} · {issue.actionable_count ?? 0}{" "}
                              actionable
                            </span>
                            <span className="dept-issue-go">
                              <ArrowUpRight />
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="dept-side-info">
                    <div>
                      <span className="k">Emerging issue flags</span>
                      <b>{dept.emerging.length}</b>
                    </div>
                    <div>
                      <span className="k">Issue types in taxonomy</span>
                      <b>{dept.taxonomyTypes}</b>
                    </div>
                  </div>
                </div>

                {dept.emerging.length > 0 && (
                  <p className="dept-alert">
                    <span className="watch-pill">Emerging issue</span>
                    <span>
                      {dept.emerging.map((flag, index) => (
                        <span key={`${flag.store_id}-${flag.issue_type_id}`}>
                          {index > 0 ? "; " : ""}
                          {flag.store_name} —{" "}
                          <IssueLink issueTypeId={flag.issue_type_id} title={`Open feedback for ${flag.issue_type}`}>
                            {flag.issue_type}
                          </IssueLink>
                          {flag.lift !== undefined ? ` (${flag.lift.toFixed(1)}× chain share)` : ""}
                        </span>
                      ))}
                    </span>
                  </p>
                )}
              </article>
            ))}
          </div>
        </div>

        <aside className="col-side">
          <TeamBar routing={brief.routing ?? []} />
          <NextSteps rule={d.meta.escalation_rule ?? ""} />
          <p className="caveat">
            Routing counts cover all actionable records this week; issue cards show the top five ranked issues.
          </p>
        </aside>
      </div>
    </div>
  );
}
