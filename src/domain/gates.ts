import type { Evidence, Unit } from "./types.js";

/** Decisions the chat agent can't take on its own. `allowed: false` becomes an MCP actionRequired. */
export type GateDecision =
  | { allowed: true }
  | { allowed: false; code: "solution_locked" | "mentor_approval_required" | "nothing_to_reveal"; reason: string; attempts_needed?: number };

export const FAILED_ATTEMPTS_BEFORE_SOLUTION = 2;

export function canRevealSolution(unit: Unit, evidence: Evidence[]): GateDecision {
  if (unit.kind === "lesson" || unit.kind === "ide" || unit.kind === "practice" || unit.kind === "project") {
    return { allowed: false, code: "nothing_to_reveal", reason: "This unit has no answers to reveal." };
  }
  const failed = evidence.filter((e) => e.unit_slug === unit.slug && e.kind === "quiz_attempt" && e.passed === false).length;
  if (unit.kind === "quiz" && failed < FAILED_ATTEMPTS_BEFORE_SOLUTION) {
    return {
      allowed: false,
      code: "solution_locked",
      reason: `Answers are shown after ${FAILED_ATTEMPTS_BEFORE_SOLUTION} failed attempts (${failed} so far).`,
      attempts_needed: FAILED_ATTEMPTS_BEFORE_SOLUTION - failed,
    };
  }
  if (unit.kind === "explain" && !evidence.some((e) => e.unit_slug === unit.slug && e.kind === "explanation")) {
    return { allowed: false, code: "solution_locked", reason: "Example answers are shown after you submit your own explanation." };
  }
  return { allowed: true };
}

/**
 * Skipping means "count it as done without showing it", not "let me in": every unit is always open.
 * A lesson or a practice not graded here can be set aside; anything that is evidence of learning (a check, an
 * explanation, passing tests, a delivered project) counts towards a certificate, so only a mentor can waive it.
 */
export function canSkip(unit: Unit): GateDecision {
  // A practice the platform doesn't grade is the learner's word either way ("Lo hice" or set aside).
  if (unit.kind !== "lesson" && unit.kind !== "practice") {
    return {
      allowed: false,
      code: "mentor_approval_required",
      reason: "This unit shows what you learned and counts for the certificate: a mentor decides whether to count it as done without showing it. You can open it and go on whenever you want.",
    };
  }
  return { allowed: true };
}
