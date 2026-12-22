// What a batch runs, decided before it spends anything: its variants, the cells that can run, and what stops it.
import { armOf, runSetupIssue, variantIssue, type Scenario, type Variant } from "./scenario.js";
import { rigobotEnvIssue } from "./tutor-rigobot.js";

export interface PlannedRun {
  scenario: string;
  variant: string;
  n: number;
}

/** The variants named, or every one but Rigobot's: those cost real money and need a key, so only when asked for. */
export function batchVariants(all: Record<string, Variant>, named?: string[]): string[] {
  return named ?? Object.keys(all).filter((id) => armOf(all[id]) !== "rigobot");
}

/** The first reason a batch can't start (a variant that can't run, no model key for Rigobot), or null. */
export function batchIssue(ids: string[], all: Record<string, Variant>, env: NodeJS.ProcessEnv = process.env): string | null {
  for (const id of ids) {
    const variant = all[id];
    const issue = !variant ? `Unknown variant "${id}" (see bench/variants.yaml)` : (variantIssue(variant) ?? (armOf(variant) === "rigobot" ? rigobotEnvIssue(env) : null));
    if (issue) return issue;
  }
  return null;
}

/**
 * Every run, interleaved (A-v1, A-v2, B-v1…) so an early stop still leaves every cell with something to compare,
 * and the cells that can't run (a scenario without a learner at a variant's tenant, say), each once, with why.
 */
export function batchPlan(scenarios: Scenario[], variants: Variant[], runs: number): { plan: PlannedRun[]; skipped: { scenario: string; variant: string; issue: string }[] } {
  const skipped: { scenario: string; variant: string; issue: string }[] = [];
  const cells: { scenario: string; variant: string }[] = [];
  for (const scenario of scenarios) {
    for (const variant of variants) {
      const issue = runSetupIssue(scenario, variant);
      if (issue) skipped.push({ scenario: scenario.id, variant: variant.id, issue });
      else cells.push({ scenario: scenario.id, variant: variant.id });
    }
  }
  const plan: PlannedRun[] = [];
  for (let n = 1; n <= runs; n++) for (const cell of cells) plan.push({ ...cell, n });
  return { plan, skipped };
}
