// MeasureImpact: what Assessment answers when Content asks whom a change would affect.
// Aggregated per Delivery, no verdicts and no identities. Two population figures go with it: learners with
// evidence on the piece, and completions lost: those the re-judged verdicts would withdraw under the effective
// assessment.completionWithdrawal. The POC neither re-judges nor declares that point, so it runs on the neutral
// default (keep) and the figure is 0 by policy, not by measurement: computeProgress reads stored verdicts, never the
// key, so comparing progress before and after cannot see a withdrawal. A non-zero value is a bug, not a result.
import { gradeQuiz } from "./grading.js";
import { POLICY_POINTS } from "./policy.js";
import { computeProgress } from "./progress.js";
import type { Evidence, Program, QuizQuestion } from "./types.js";

/**
 * Whether Assessment may re-run learner submissions for an ImpactReport (aggregate only). Assessment's point,
 * lockable by the tenant; without it the report isn't made and a person accepts without one.
 */
export const IMPACT_MEASUREMENT = POLICY_POINTS.declare<boolean>({
  name: "assessment.impactMeasurement",
  meaning: "Whether Assessment may re-run learner submissions for an ImpactReport (aggregated, no verdicts, no identities).",
  default: true,
  layers: ["tenant"],
  lockable: true,
  deliveryAdjustable: false,
});

/** One Delivery's figures: how many who passed would fail with the new key, and how many who failed would pass. */
export interface DeliveryImpact {
  delivery: string;
  passes_that_would_fail: number;
  fails_that_would_pass: number;
}

export interface ImpactReport {
  piece: string;
  content_ref: string | null;
  deliveries: DeliveryImpact[];
  /** Learners with any evidence on the piece (population figure, assumption). */
  learners_with_evidence: number;
  /** Completions the change would withdraw under the effective policy: 0 in the POC (neutral default, keep). */
  completions_lost: number;
}

export interface ImpactInput {
  piece: string;
  /** The program the piece is in, as it is now, and the unit's slug in it. */
  program: Program;
  unit: string;
  /** The version evidence was judged on: only attempts on it are graded again. */
  contentRef: string | null;
  /** The quiz after the change (keys merged, as grading reads them). */
  after: QuizQuestion[];
  /** Each learner of the tenant in this program, with their Delivery and their evidence in the program. */
  learners: { delivery: string; evidence: Evidence[] }[];
}

export class CompletionsLostError extends Error {}

/** Grades the stored answers again with the new key and compares progress before and after, per learner. */
export function measureImpact(input: ImpactInput): ImpactReport {
  const unit = input.program.modules.flatMap((m) => m.units).find((u) => u.slug === input.unit);
  if (!unit) throw new Error(`Unit "${input.unit}" is not in "${input.program.slug}".`);
  const after: Program = {
    ...input.program,
    modules: input.program.modules.map((m) => ({ ...m, units: m.units.map((u) => (u.slug === unit.slug ? { ...u, quiz: input.after } : u)) })),
  };

  const deliveries = new Map<string, DeliveryImpact>();
  let withEvidence = 0;
  let lost = 0;
  for (const { delivery, evidence } of input.learners) {
    const own = evidence.filter((e) => e.unit_slug === unit.slug);
    if (own.length) withEvidence++;
    const d = deliveries.get(delivery) ?? { delivery, passes_that_would_fail: 0, fails_that_would_pass: 0 };
    deliveries.set(delivery, d);
    let wouldFail = false;
    let wouldPass = false;
    for (const e of own) {
      if (e.kind !== "quiz_attempt" || e.passed === null || (input.contentRef && e.content_ref !== input.contentRef)) continue;
      const answers = e.detail.answers as Record<string, number> | undefined;
      if (!answers) continue;
      const regraded = gradeQuiz(input.after, Object.fromEntries(Object.entries(answers).map(([k, v]) => [Number(k), Number(v)])), input.program.pass_ratio);
      if (e.passed && !regraded.passed) wouldFail = true;
      if (!e.passed && regraded.passed) wouldPass = true;
    }
    if (wouldFail) d.passes_that_would_fail++;
    if (wouldPass) d.fails_that_would_pass++;

    const done = (p: Program) =>
      new Set(
        computeProgress(p, evidence)
          .modules.flatMap((m) => m.units)
          .filter((u) => u.status === "completed")
          .map((u) => u.slug),
      );
    const now = done(after);
    lost += [...done(input.program)].filter((slug) => !now.has(slug)).length;
  }
  if (lost !== 0) throw new CompletionsLostError(`A change would withdraw ${lost} completion(s); the POC withdraws none (assessment.completionWithdrawal: keep).`);
  return {
    piece: input.piece,
    content_ref: input.contentRef,
    deliveries: [...deliveries.values()].sort((a, b) => a.delivery.localeCompare(b.delivery)),
    learners_with_evidence: withEvidence,
    completions_lost: lost,
  };
}
