// Projects, practice (exercises not graded here yet) and optional steps: what completes them and what counts for progress.
import { describe, expect, it } from "vitest";
import { canRevealSolution, canSkip } from "../src/domain/gates.js";
import { nextSteps } from "../src/domain/next.js";
import { completes, computeProgress } from "../src/domain/progress.js";
import type { Evidence, EvidenceKind, Program, Unit } from "../src/domain/types.js";

const NOW = new Date("2026-10-05T12:00:00.000Z");

function unit(slug: string, kind: Unit["kind"], module: string, extra: Partial<Unit> = {}): Unit {
  return {
    slug,
    title: slug,
    module,
    kind,
    minutes: 0,
    objectives: [],
    ref: { package: "p", step: slug },
    source_title: slug,
    source_language: "en",
    body: "",
    body_language: "es",
    sections: [],
    quiz: [],
    open: [],
    playbook: { misconceptions: [], hints: [], rubric: [], strategies: [] },
    translations: {},
    ...extra,
  };
}

const program: Program = {
  slug: "demo",
  title: "Demo",
  summary: "",
  kind: "course",
  conversation_language: "es",
  pass_ratio: 0.8,
  strategies: {},
  content_fixes: [],
  modules: [
    { slug: "empresa", title: "Tu empresa", summary: "", requires: [], units: [unit("acme", "lesson", "empresa", { role: "optional" }), unit("globex", "lesson", "empresa", { role: "optional" })] },
    {
      slug: "build",
      title: "Build",
      summary: "",
      requires: [],
      units: [unit("client", "lesson", "build", { role: "optional" }), unit("try-it", "practice", "build"), unit("milestone", "project", "build")],
    },
  ],
};

let id = 0;
const ev = (unit_slug: string, kind: EvidenceKind, detail: Record<string, unknown> = {}): Evidence => ({
  id: ++id,
  learner_id: "ana",
  unit_slug,
  kind,
  passed: null,
  score: null,
  detail,
  source: "web",
  created_at: new Date(NOW.getTime() - 1000 * (100 - id)).toISOString(),
});

describe("projects, practice and optional steps", () => {
  it("a project completes when delivered; a practice when the learner says they did it; opening completes neither", () => {
    const [practice, project] = [program.modules[1].units[1], program.modules[1].units[2]];
    expect(completes(practice, ev("try-it", "opened"))).toBe(false);
    expect(completes(practice, ev("try-it", "self_reported"))).toBe(true);
    expect(completes(project, ev("milestone", "opened"))).toBe(false);
    expect(completes(project, ev("milestone", "delivered", { url: "https://github.com/ana/x", review: "pending" }))).toBe(true);
  });

  it("only required steps count; a module of options only is one step, done when any option is", () => {
    const start = computeProgress(program, []);
    expect(start.modules.map((m) => [m.slug, m.completed, m.total])).toEqual([
      ["empresa", 0, 1],
      ["build", 0, 2],
    ]);
    const evidence = [ev("acme", "opened"), ev("try-it", "self_reported"), ev("milestone", "delivered")];
    const done = computeProgress(program, evidence);
    expect(done.modules.map((m) => m.status)).toEqual(["completed", "completed"]);
    expect(done.percent).toBe(100);
    expect(done.modules[1].units.find((u) => u.slug === "client")).toMatchObject({ role: "optional", status: "not_started" });
  });

  it("what's next skips optional steps and asks for a project's delivery", () => {
    const evidence = [ev("acme", "opened"), ev("try-it", "self_reported")];
    const steps = nextSteps(program, computeProgress(program, evidence), evidence, NOW);
    expect(steps[0]).toMatchObject({ action: "deliver_project", unit: "milestone", priority: "required" });
    const fresh = nextSteps(program, computeProgress(program, []), [], NOW);
    expect(fresh[0]).toMatchObject({ action: "start_unit", unit: "acme" });
  });

  it("nothing to reveal in either; a practice can be set aside, a project needs a mentor", () => {
    const [practice, project] = [program.modules[1].units[1], program.modules[1].units[2]];
    expect(canRevealSolution(practice, [])).toMatchObject({ allowed: false, code: "nothing_to_reveal" });
    expect(canRevealSolution(project, [])).toMatchObject({ allowed: false, code: "nothing_to_reveal" });
    expect(canSkip(practice)).toEqual({ allowed: true });
    expect(canSkip(project)).toMatchObject({ allowed: false, code: "mentor_approval_required" });
  });
});
