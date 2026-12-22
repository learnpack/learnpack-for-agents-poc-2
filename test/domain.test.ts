import { beforeAll, describe, expect, it } from "vitest";
import { allUnits, findUnit } from "../src/domain/content.js";
import { canRevealSolution, canSkip } from "../src/domain/gates.js";
import { gradeQuiz } from "../src/domain/grading.js";
import { computeProgress } from "../src/domain/progress.js";
import type { Evidence, Program, Unit } from "../src/domain/types.js";
import { PROGRAM, testContent } from "./helpers.js";

let program: Program;
beforeAll(async () => {
  program = await testContent().loadProgram(PROGRAM);
});

const unit = (slug: string) => findUnit(program, slug) as Unit;
let nextId = 1;
const ev = (unit_slug: string, kind: Evidence["kind"], extra: Partial<Evidence> = {}): Evidence => ({
  id: nextId++,
  learner_id: "x",
  unit_slug,
  kind,
  passed: null,
  score: null,
  detail: {},
  source: "mcp",
  created_at: `2026-09-${String(nextId).padStart(2, "0")}T00:00:00.000Z`,
  ...extra,
});

describe("content", () => {
  it("loads every unit from the real packages with a kind and without leaking answer keys", () => {
    const units = allUnits(program);
    expect(units).toHaveLength(24);
    for (const u of units) {
      expect(u.body.length).toBeGreaterThan(100);
      expect(u.body).not.toMatch(/- \[[xX ]\]|CORRECT:|INCORRECT:/);
    }
    expect(unit("variables").kind).toBe("quiz");
    expect(unit("nombrar-variables").kind).toBe("explain");
    expect(unit("cambiar-valores").kind).toBe("lesson");
    expect(unit("parametros").kind).toBe("ide");
    expect(unit("parametros").ide_url).toBe("https://codespaces.new/4GeeksAcademy/python-functions-programming-exercises");
  });

  it("applies audited content fixes on top of the original package", () => {
    const q2 = unit("variables").quiz[1];
    expect(q2.correct).toEqual([1, 3]);
    expect(q2.fix_note).toMatch(/also right/);
    expect(unit("tipos-de-datos").quiz[4].correct).toEqual([1, 3]);
  });
});

describe("gradeQuiz", () => {
  it("grades on the server against the pass ratio and reports wrong numbers only", () => {
    const quiz = unit("tipos-de-datos").quiz;
    const failed = gradeQuiz(quiz, { 1: 1, 2: 3, 3: 1, 4: 2, 5: 3 }, 0.8);
    expect(failed).toMatchObject({ correct: 3, total: 5, passed: false, wrong: [1, 3] });
    const passed = gradeQuiz(quiz, { 1: 2, 2: 3, 3: 2, 4: 2, 5: 1 }, 0.8);
    expect(passed).toMatchObject({ correct: 5, passed: true, wrong: [] });
  });

  it("never passes an incomplete submission", () => {
    expect(gradeQuiz(unit("variables").quiz, { 1: 2, 2: 3 }, 0.5)).toMatchObject({ passed: false, unanswered: [3] });
  });
});

describe("computeProgress", () => {
  it("derives per-module progress and locks modules with missing requirements", () => {
    const progress = computeProgress(program, [
      ...allUnits(program).filter((u) => u.module === "pensar-como-programador").map((u) =>
        u.kind === "explain" ? ev(u.slug, "explanation", { passed: true }) : ev(u.slug, "opened"),
      ),
      ev("variables", "quiz_attempt", { passed: false, score: 0.33 }),
    ]);
    const [m1, m2, m3] = progress.modules;
    expect(m1).toMatchObject({ status: "completed", percent: 100 });
    expect(m2).toMatchObject({ status: "in_progress", completed: 0 });
    expect(m2.units[0]).toMatchObject({ slug: "variables", status: "in_progress", failed_attempts: 1 });
    expect(m3).toMatchObject({ status: "not_started", recommended_before: ["guardar-informacion"] });
  });

  it("counts an explanation only when it passed, and a failed one as an attempt to retry", () => {
    const failed = computeProgress(program, [ev("nombrar-variables", "explanation", { passed: false })]);
    expect(failed.modules[1].units.find((u) => u.slug === "nombrar-variables")).toMatchObject({ status: "in_progress", failed_attempts: 1 });
    const passed = computeProgress(program, [ev("nombrar-variables", "explanation", { passed: false }), ev("nombrar-variables", "explanation", { passed: true })]);
    expect(passed.modules[1].units.find((u) => u.slug === "nombrar-variables")).toMatchObject({ status: "completed" });
  });

  it("does not count an opened quiz or explain unit as completed", () => {
    const progress = computeProgress(program, [ev("variables", "opened"), ev("nombrar-variables", "opened")]);
    expect(progress.completed).toBe(0);
  });
});

describe("gates", () => {
  it("locks quiz answers until two failed attempts", () => {
    const u = unit("variables");
    expect(canRevealSolution(u, [ev("variables", "quiz_attempt", { passed: false })])).toMatchObject({ allowed: false, code: "solution_locked", attempts_needed: 1 });
    expect(canRevealSolution(u, [ev("variables", "quiz_attempt", { passed: false }), ev("variables", "quiz_attempt", { passed: false })])).toEqual({ allowed: true });
  });

  it("only lets a mentor count evidence of learning as done; a lesson can be set aside", () => {
    expect(canSkip(unit("tipos-de-datos"))).toMatchObject({ allowed: false, code: "mentor_approval_required" });
    expect(canSkip(unit("hola-mundo"))).toMatchObject({ allowed: false, code: "mentor_approval_required" });
    expect(canSkip(unit("bucles"))).toEqual({ allowed: true });
  });
});
