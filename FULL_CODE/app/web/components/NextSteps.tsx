"use client";

import { parseRules } from "@/lib/rules";

export function NextSteps({ rule }: { rule: string }) {
  const rows = parseRules(rule);
  return (
    <section className="side-card">
      <div className="side-head">
        <h3>What happens next</h3>
      </div>

      <ul className="steps">
        {rows.map((r) => (
          <li key={r.key}>
            <span className={`dot-sev ${r.key}`} />
            <span className="what">{r.label}</span>
            <span className="then">{r.action}</span>
          </li>
        ))}
      </ul>

      <p className="caveat">A person reviews every escalation before anything is decided.</p>
    </section>
  );
}
