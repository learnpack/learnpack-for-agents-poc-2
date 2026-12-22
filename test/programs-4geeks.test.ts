// The 4Geeks slice (imports/4geeks/) in the registry every test uses: imported on top of the legacy content,
// loadable, and safe to open before the platform shows it to anyone.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, inject, it } from "vitest";
import { LearningCore } from "../src/core/learning.js";
import { allUnits } from "../src/domain/content.js";
import { unitDetail } from "../src/http/dto.js";
import { RegistryRepo } from "../src/registry/repo.js";
import { seed } from "../src/store/seed.js";
import { Store } from "../src/store/store.js";
import { NOW, PROGRAM, testContent } from "./helpers.js";

const NEW = ["ai-engineering", "ai-fluency"];

async function coreWith(programs: string[]): Promise<LearningCore> {
  const core = new LearningCore(new Store(":memory:"), testContent(), () => NOW);
  await core.load(programs);
  seed(core, programs.map((p) => core.program(p)), NOW);
  return core;
}

describe("the 4Geeks programs", () => {
  it("are imported on top of the legacy content, in a commit and tags of their own", async () => {
    const programs = await testContent().listPrograms();
    expect(programs).toEqual(expect.arrayContaining(NEW));
    expect(programs).toHaveLength(12);
    const repo = new RegistryRepo(inject("registryPath"));
    expect(repo.authorEmails()).toEqual(["importer-4geeks@learnpack.invalid", "importer@learnpack.invalid"]);
    expect(repo.tags()).toEqual(expect.arrayContaining(["retrieval-augmented-generation-rag@1.0.0", "ai-engineering-companies@1.0.0", "python-lessons@1.0.0"]));
  });

  it("Ana is enrolled in them, and her main program is still the bootcamp with a cohort", async () => {
    const core = await coreWith(await testContent().listPrograms());
    expect(core.programsOf("ana")).toEqual(expect.arrayContaining(NEW));
    expect(core.primaryProgram("ana")).toBe(PROGRAM);
    for (const learner of ["leo", "sofia"]) for (const p of NEW) expect(core.programsOf(learner)).not.toContain(p);
    expect(core.snapshot("ana", "ai-engineering").progress.modules[0]).toMatchObject({ slug: "tu-empresa", status: "completed", completed: 1, total: 1 });
  });

  it("every unit opens, can be completed by something the platform has, and shows no image it can't serve", async () => {
    const core = await coreWith([PROGRAM, ...NEW]);
    for (const program of NEW) {
      core.store.enroll("ana", program);
      for (const unit of allUnits(core.program(program))) {
        const { snapshot } = core.openUnit("ana", program, unit.slug, "web");
        const shown = JSON.stringify(unitDetail(snapshot, unit, { saved: [], proposed: [] }));
        expect(shown, unit.slug).not.toContain("asset:");
        expect(["lesson", "quiz", "explain", "ide", "practice", "project"], unit.slug).toContain(unit.kind);
        if (unit.kind === "ide") expect(unit.ide_url, unit.slug).toMatch(/^https:\/\/codespaces\.new\//);
      }
    }
  });

  it("a learner picks their company once, and every milestone shows that company's context", async () => {
    const core = await coreWith([PROGRAM, ...NEW]);
    core.store.enroll("ana", "ai-engineering");
    const show = () => {
      const unit = core.unit("ai-engineering", "ai-eng-milestone-rag-knowledge-base");
      return unitDetail(core.snapshot("ana", "ai-engineering"), unit, { saved: [], proposed: [] }).unit.content;
    };
    expect(show()).not.toContain("brasaland_knowledge");
    expect(() => core.choose("ana", "ai-engineering", "ai-engineering-companies", "acme")).toThrow(/not an option/);
    expect(core.choose("ana", "ai-engineering", "ai-engineering-companies", "brasaland")).toEqual({ "ai-engineering-companies": "brasaland" });
    expect(show()).toContain("brasaland_knowledge");
    core.choose("ana", "ai-engineering", "ai-engineering-companies", "nexova");
    expect(show()).toContain("nexova_knowledge");
    expect(show()).not.toContain("brasaland_knowledge");
  });

  it("a project completes when its link is delivered (review pending); a practice when the learner says they did it", async () => {
    const core = await coreWith([PROGRAM, ...NEW]);
    core.store.enroll("ana", "ai-engineering");
    const project = "ai-eng-milestone-rag-knowledge-base";
    expect(() => core.deliverProject("ana", "ai-engineering", project, "javascript:alert(1)", "web")).toThrow(/link to your work/);
    const { snapshot } = core.deliverProject("ana", "ai-engineering", project, "https://github.com/ana/rag", "web");
    const status = (s: typeof snapshot, slug: string) => s.progress.modules.flatMap((m) => m.units).find((u) => u.slug === slug)!.status;
    expect(status(snapshot, project)).toBe("completed");
    expect(snapshot.evidence.at(-1)).toMatchObject({ kind: "delivered", detail: { url: "https://github.com/ana/rag", review: "pending" } });

    const practice = allUnits(core.program("ai-engineering")).find((u) => u.kind === "practice")!;
    expect(() => core.reportPractice("ana", "ai-engineering", project, "web")).toThrow(/checked another way/);
    expect(status(core.reportPractice("ana", "ai-engineering", practice.slug, "web").snapshot, practice.slug)).toBe("completed");
  });

  it("an optional step (BreatheCode's mandatory: false) doesn't count for its module", async () => {
    const core = await coreWith([PROGRAM, ...NEW]);
    core.store.enroll("ana", "ai-engineering");
    const module = core.snapshot("ana", "ai-engineering").progress.modules.find((m) => m.slug === "agentic-engineering")!;
    const optional = module.units.filter((u) => u.role === "optional");
    expect(optional.length).toBeGreaterThan(0);
    expect(module.total).toBe(module.units.length - optional.length);
  });

  it("keeps solutions, tests and the teacher's material off what a learner sees", async () => {
    const core = await coreWith([PROGRAM, ...NEW]);
    core.store.enroll("ana", "ai-engineering");
    const activity = join(inject("registryPath"), "packages", "ai-engineering-projects", "activities", "ai-eng-milestone-rag-knowledge-base");
    const secret = (file: string) => readFileSync(join(activity, file), "utf-8").split("\n").find((l) => l.trim().length > 40)!.trim();
    const { unit, snapshot } = core.openUnit("ana", "ai-engineering", "ai-eng-milestone-rag-knowledge-base", "web");
    const shown = JSON.stringify(unitDetail(snapshot, unit, { saved: [], proposed: [] }));
    expect(shown).toContain("Milestone — RAG & Knowledge Base");
    for (const file of ["key/solution.md", "layers/teacher.es.md", "variants/brasaland/content.es.md", "variants/brasaland/content.en.md"]) expect(shown, file).not.toContain(secret(file));

    const exercise = core.unit("ai-engineering", "hello-world");
    const { package: pkg, activity: key } = exercise.source!;
    const solution = readFileSync(join(inject("registryPath"), "packages", pkg, "activities", key, "key", "solution", "app.py"), "utf-8");
    expect(JSON.stringify(exercise)).not.toContain(solution.trim());
  });
});
