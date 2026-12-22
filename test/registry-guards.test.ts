// Guards for known content problems that a validator alone doesn't show.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, inject, it } from "vitest";
import { findUnit } from "../src/domain/content.js";
import { gradeQuiz } from "../src/domain/grading.js";
import { RegistryContentSource } from "../src/registry/source.js";
import { cleanFixtures, edit, fixture } from "./registry-fixture.js";

afterEach(cleanFixtures);

describe("content guards", () => {
  it("answers follow the question id, not its position: reordering questions keeps grading right", async () => {
    const root = fixture();
    const q2 = { id: "q2", prompt: "Pick B", options: ["A", "B"] };
    edit(root, "packages/demo/activities/quiz/check.yaml", (d) => d.quiz.push(q2));
    edit(root, "packages/demo/activities/quiz/check.es.yaml", (d) => d.quiz.push({ ...q2, prompt: "Elige B" }));
    edit(root, "packages/demo/activities/quiz/check.key.yaml", (d) => (d.quiz.q2 = { correct: [2] }));

    const before = findUnit(await new RegistryContentSource(root).loadProgram("demo-program"), "quiz")!;
    expect(before.quiz.map((q) => q.id)).toEqual(["q1", "q2"]);
    expect(gradeQuiz(before.quiz, { 1: 1, 2: 2 }, 1).passed).toBe(true);

    for (const file of ["check.yaml", "check.es.yaml"]) edit(root, `packages/demo/activities/quiz/${file}`, (d) => d.quiz.reverse());
    const after = findUnit(await new RegistryContentSource(root).loadProgram("demo-program"), "quiz")!;
    expect(after.quiz.map((q) => q.id)).toEqual(["q2", "q1"]);
    expect(gradeQuiz(after.quiz, { 1: 2, 2: 1 }, 1).passed).toBe(true);
    expect(gradeQuiz(after.quiz, { 1: 1, 2: 2 }, 1).passed).toBe(false);
  });

  it("no learner-facing file in the imported registry carries an answer", () => {
    const root = inject("registryPath");
    const learnerFacing = walk(join(root, "packages")).filter((f) => /[\\/](content\.[a-z]{2}\.md|check(\.[a-z]{2})?\.yaml)$/.test(f));
    expect(learnerFacing.length).toBeGreaterThan(300);
    for (const file of learnerFacing) {
      const text = readFileSync(file, "utf-8");
      expect(text, file).not.toMatch(/^\s*[-*]\s+\[[xX]\]/m);
      expect(text, file).not.toMatch(/^\s*(correct|also_accept|rubric|grading):/m);
      expect(text, file).not.toMatch(/```question|eval="/);
    }
  });

  it("no learner-facing file of the 4Geeks slice holds a solution, a test or a pointer to one", () => {
    const root = inject("registryPath");
    const all = walk(join(root, "packages")).map((f) => f.slice(root.length + 1).replace(/\\/g, "/"));
    const starters = all.filter((f) => /\/activities\/[^/]+\/files\//.test(f));
    expect(starters.length).toBeGreaterThan(100);
    for (const f of starters) expect(f).not.toMatch(/(\.hide\.|solution)/i);
    const facing = all.filter((f) => /\/(project\.yaml|variants\/.+\.md|files\/.+\.(py|ts|js|md|txt))$/.test(f));
    for (const f of facing) expect(readFileSync(join(root, f), "utf-8"), f).not.toMatch(/key\/(solution|tests)\/|solution\.hide\.|^\s*[-*]\s+\[[xX]\]/m);
    expect(all.filter((f) => /\/key\/tests\//.test(f)).length).toBeGreaterThan(100);
  });

  it("a registry with errors refuses to start instead of serving half the content", async () => {
    const root = fixture();
    edit(root, "programs/demo-program/program.yaml", (d) => (d.modules[0].steps[0].ref = "demo@1.0.0/missing"));
    await expect(new RegistryContentSource(root).listPrograms()).rejects.toThrow(/ref_unresolved/);
  });
});

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}
