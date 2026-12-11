"use client";

const SEV_KEYS = ["critical", "high", "medium", "low"];

/** Turns the policy sentence into four readable rows. */
function parseRules(rule: string) {
  return rule
    .split(";")
    .map((chunk) => chunk.trim())
    .map((chunk) => {
      const [left, right] = chunk.split("->").map((s) => s.trim());
      if (!right) return null;
      const key = left.toLowerCase();
      return { key, label: left, action: right.replace(/\.$/, "") };
    })
    .filter((r): r is { key: string; label: string; action: string } => Boolean(r))
    .filter((r) => SEV_KEYS.includes(r.key));
}

export function NextSteps({ rule, onOpenMethod }: { rule: string; onOpenMethod: () => void }) {
  const rows = parseRules(rule);
  return (
    <section className="side-card">
      <div className="side-head">
        <h3>What happens next</h3>
        <button className="link" onClick={onOpenMethod}>
          Policy
        </button>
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
