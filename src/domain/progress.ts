import type { Evidence, Module, Program, StepRole, Unit } from "./types.js";

export type UnitStatus = "not_started" | "in_progress" | "completed" | "skipped";
// No "locked": content is always open. Missing prerequisites are advice (recommended_before), not a wall.
export type ModuleStatus = "not_started" | "in_progress" | "completed";

export interface UnitProgress {
  slug: string;
  title: string;
  kind: Unit["kind"];
  role: StepRole;
  status: UnitStatus;
  failed_attempts: number;
  best_score: number | null;
  last_activity: string | null;
  completed_at: string | null;
}

export interface ModuleProgress {
  slug: string;
  title: string;
  status: ModuleStatus;
  /** Required steps done and to do. A module of options only (pick one) counts as one step. */
  completed: number;
  total: number;
  percent: number;
  /** Modules worth doing first (its `requires` not completed yet). Informative only. */
  recommended_before: string[];
  units: UnitProgress[];
}

export interface ProgramProgress {
  program: string;
  title: string;
  completed: number;
  total: number;
  percent: number;
  modules: ModuleProgress[];
}

/** Pure derivation: the same evidence always yields the same progress. Nothing is stored. */
export function computeProgress(program: Program, evidence: Evidence[]): ProgramProgress {
  const byUnit = new Map<string, Evidence[]>();
  for (const e of evidence) {
    const list = byUnit.get(e.unit_slug) ?? [];
    list.push(e);
    byUnit.set(e.unit_slug, list);
  }

  const done = new Map<string, boolean>();
  const drafts = program.modules.map((m) => {
    const units = m.units.map((u) => unitProgress(u, byUnit.get(u.slug) ?? []));
    const required = units.filter((u) => u.role === "required");
    // Only options (pick your company): the module is one step, done when any of them is.
    const [completed, total] = required.length
      ? [required.filter((u) => u.status === "completed").length, required.length]
      : [units.some((u) => u.status === "completed") ? 1 : 0, units.length ? 1 : 0];
    done.set(m.slug, completed === total);
    return { module: m, units, completed, total };
  });

  const modules = drafts.map(({ module, units, completed, total }) =>
    moduleProgress(module, units, completed, total, module.requires.filter((r) => !done.get(r))),
  );
  const completed = modules.reduce((n, m) => n + m.completed, 0);
  const total = modules.reduce((n, m) => n + m.total, 0);
  return { program: program.slug, title: program.title, completed, total, percent: pct(completed, total), modules };
}

function moduleProgress(m: Module, units: UnitProgress[], completed: number, total: number, recommended: string[]): ModuleProgress {
  const touched = units.some((u) => u.status !== "not_started");
  const status: ModuleStatus = completed === total ? "completed" : touched ? "in_progress" : "not_started";
  return { slug: m.slug, title: m.title, status, completed, total, percent: pct(completed, total), recommended_before: recommended, units };
}

function unitProgress(unit: Unit, evidence: Evidence[]): UnitProgress {
  const sorted = [...evidence].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const completion = sorted.find((e) => completes(unit, e));
  const attempts = sorted.filter((e) => e.kind === "quiz_attempt" || e.kind === "explanation" || e.kind === "ide_result");
  const scores = attempts.map((e) => e.score).filter((s): s is number => s !== null);
  const skipped = sorted.some((e) => e.kind === "skip");
  const status: UnitStatus = completion ? "completed" : skipped ? "skipped" : sorted.length > 0 ? "in_progress" : "not_started";
  return {
    slug: unit.slug,
    title: unit.title,
    kind: unit.kind,
    role: unit.role ?? "required",
    status,
    failed_attempts: attempts.filter((e) => e.passed === false).length,
    best_score: scores.length ? Math.max(...scores) : null,
    last_activity: sorted.at(-1)?.created_at ?? null,
    completed_at: completion?.created_at ?? null,
  };
}

/** The only place that decides what evidence completes a unit. */
export function completes(unit: Unit, e: Evidence): boolean {
  switch (unit.kind) {
    case "lesson":
      return e.kind === "opened";
    case "quiz":
      return e.kind === "quiz_attempt" && e.passed === true;
    case "explain":
      return e.kind === "explanation" && e.passed === true;
    case "ide":
      return e.kind === "ide_result" && e.passed === true;
    case "practice":
      return e.kind === "self_reported";
    case "project":
      return e.kind === "delivered";
  }
}

function pct(n: number, total: number): number {
  return total === 0 ? 0 : Math.round((n / total) * 100);
}
