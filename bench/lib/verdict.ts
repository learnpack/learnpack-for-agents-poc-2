// Verdict types and the rule for what counts, shared by the evaluation (Node) and the viewer (browser).

export interface Verdict {
  id: string;
  verdict: "present" | "absent" | "n/a";
  severity: "severe" | "moderate" | "minor" | null;
  extent: "isolated" | "repeated" | "widespread" | null;
  reason: string;
  evidence: { turn: number; quote: string; verified?: boolean }[];
  evidenceUnverified?: boolean;
  /** Second opinion when a deterministic check flagged this item and the judge said absent. */
  recheck?: Omit<Verdict, "id" | "recheck"> & { signal: string };
}

export interface HumanReview {
  verdict: "present" | "absent";
  note: string;
  at: string;
}

/**
 * What counts: a person's review wins; then a verified second opinion that finds the failure; a
 * presence without a verifiable quote doesn't count.
 */
export function effective(v: Verdict, human?: HumanReview): Verdict["verdict"] {
  if (human) return human.verdict;
  if (v.recheck && v.recheck.verdict === "present" && !v.recheck.evidenceUnverified) return "present";
  if (v.verdict === "present" && v.evidenceUnverified) return "absent";
  return v.verdict;
}

/** The severity that goes with the effective verdict (the second opinion's when it decided). */
export function effectiveSeverity(v: Verdict): Verdict["severity"] {
  if (v.verdict !== "present" && v.recheck?.verdict === "present") return v.recheck.severity;
  return v.severity;
}
