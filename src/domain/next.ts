import { allUnits } from "./content.js";
import type { ProgramProgress, UnitProgress } from "./progress.js";
import type { Evidence, Program, Unit } from "./types.js";

export type Priority = "required" | "recommended" | "optional";

export type StepAction = "retry_check" | "continue_unit" | "start_unit" | "open_ide" | "deliver_project" | "review" | "see_progress" | "program_completed";

/** A pedagogical decision, independent of any interface. The MCP adapter turns these into next_actions. */
export interface Step {
  action: StepAction;
  priority: Priority;
  reason: string;
  unit?: string;
  module?: string;
}

export const REVIEW_AFTER_DAYS = 7;
/** What a spaced review can bring back: something the learner answered or solved, not a reading or a delivery. */
const REVIEWABLE = new Set<Unit["kind"]>(["quiz", "explain", "ide"]);

/**
 * Decides what comes next from progress and evidence:
 * - required: finish a failed check, or the next unit of the current module;
 * - recommended: a spaced review of something completed a while ago;
 * - optional: look at the progress map.
 */
export function nextSteps(program: Program, progress: ProgramProgress, evidence: Evidence[], now: Date): Step[] {
  const steps: Step[] = [];
  const current = progress.modules.find((m) => m.status === "in_progress" || m.status === "not_started");

  if (!current) {
    steps.push({ action: "program_completed", priority: "required", reason: "You completed every available module." });
  } else {
    // Required steps first; a module of options only (pick one) offers its options.
    const required = current.units.filter((u) => u.role === "required");
    const candidates = required.length ? required : current.units;
    const failed = candidates.find((u) => u.status === "in_progress" && u.failed_attempts > 0);
    const pending = failed ?? candidates.find((u) => u.status === "in_progress" || u.status === "not_started");
    if (pending) steps.push(stepFor(program, pending, current.slug, evidence));
  }

  const review = spacedReview(program, progress, now);
  if (review) steps.push(review);

  steps.push({ action: "see_progress", priority: "optional", reason: "See the program map, modules and achievements." });
  return steps;
}

function stepFor(program: Program, u: UnitProgress, module: string, evidence: Evidence[]): Step {
  const unit = allUnits(program).find((x) => x.slug === u.slug) as Unit;
  if (u.failed_attempts > 0) {
    if (unit.kind === "explain") {
      return { action: "retry_check", priority: "required", unit: u.slug, module, reason: `"${u.title}" has an explanation that hasn't passed: the feedback says what is missing.` };
    }
    const last = evidence
      .filter((e) => e.unit_slug === u.slug && e.kind === "quiz_attempt")
      .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    const score = last?.detail as { correct?: number; total?: number } | undefined;
    const detail = score?.total ? ` (last attempt: ${score.correct}/${score.total})` : "";
    return { action: "retry_check", priority: "required", unit: u.slug, module, reason: `"${u.title}" has a check that hasn't passed${detail}.` };
  }
  if (unit.kind === "ide") {
    return { action: "open_ide", priority: "required", unit: u.slug, module, reason: `"${u.title}" is an exercise with tests: it is done in the LearnPack IDE.` };
  }
  if (unit.kind === "project") {
    return { action: "deliver_project", priority: "required", unit: u.slug, module, reason: `"${u.title}" is a project: submit it with the link to your repository.` };
  }
  return {
    action: u.status === "in_progress" ? "continue_unit" : "start_unit",
    priority: "required",
    unit: u.slug,
    module,
    reason: u.status === "in_progress" ? `Continue "${u.title}", which you left halfway.` : `Start "${u.title}".`,
  };
}

function spacedReview(program: Program, progress: ProgramProgress, now: Date): Step | undefined {
  const cutoff = new Date(now.getTime() - REVIEW_AFTER_DAYS * 86_400_000).toISOString();
  const candidates = progress.modules
    .flatMap((m) => m.units.map((u) => ({ u, module: m.slug })))
    .filter(({ u }) => u.status === "completed" && REVIEWABLE.has(u.kind) && u.completed_at !== null && u.completed_at < cutoff)
    .sort((a, b) => (a.u.completed_at ?? "").localeCompare(b.u.completed_at ?? ""));
  const oldest = candidates[0];
  if (!oldest) return undefined;
  const days = Math.floor((now.getTime() - Date.parse(oldest.u.completed_at as string)) / 86_400_000);
  return {
    action: "review",
    priority: "recommended",
    unit: oldest.u.slug,
    module: oldest.module,
    reason: `Spaced review: "${oldest.u.title}" was completed ${days} days ago.`,
  };
}
