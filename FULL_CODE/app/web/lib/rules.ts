export type EscalationRow = { key: string; label: string; action: string };

const SEV_KEYS = ["critical", "high", "medium", "low"];

/** Turn the policy sentence ("critical -> ...; high -> ...") into readable rows. */
export function parseRules(rule: string): EscalationRow[] {
  return (rule ?? "")
    .split(";")
    .map((chunk) => chunk.trim())
    .map((chunk) => {
      const [left, right] = chunk.split("->").map((s) => s.trim());
      if (!right) return null;
      const key = left.toLowerCase();
      return { key, label: left, action: right.replace(/\.$/, "") };
    })
    .filter((r): r is EscalationRow => Boolean(r))
    .filter((r) => SEV_KEYS.includes(r.key));
}

/** The escalation action for one severity, if the policy defines it. */
export function actionForSeverity(rule: string, severity: string): string {
  return parseRules(rule).find((r) => r.key === severity)?.action ?? "";
}
