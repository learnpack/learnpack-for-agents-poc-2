import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { FOURGEEKS_IMPORTER_VERSION, import4geeks } from "../src/registry/import-4geeks.js";
import { RegistryRepo } from "../src/registry/repo.js";
import { RegistryContentSource } from "../src/registry/source.js";
import { validateRegistry } from "../src/registry/validate.js";
import { cleanFixtures, fixture } from "./registry-fixture.js";

const SOURCES = "test/fixtures/4geeks";
afterEach(cleanFixtures);

/** A small committed registry, as the legacy importer leaves it, with the 4Geeks fixture sources on top. */
async function imported(): Promise<{ root: string; result: Awaited<ReturnType<typeof import4geeks>> }> {
  const root = fixture();
  const repo = new RegistryRepo(root);
  repo.init();
  repo.commitAll("base", { name: "LearnPack importer", email: "importer@learnpack.invalid" }, "2026-10-03T00:00:00Z");
  const result = await import4geeks({ sourceRoot: SOURCES, registryPath: root });
  return { root, result };
}

const read = (root: string, rel: string) => readFileSync(join(root, rel), "utf-8");
const yaml = (root: string, rel: string) => parse(read(root, rel));

describe("4Geeks importer", () => {
  it("adds the slice's packages and programs to a registry that stays valid", async () => {
    const { root, result } = await imported();
    expect(result.packages).toEqual(["demo-companies", "demo-lessons", "demo-projects", "mini-creator", "py-exercises"]);
    expect(result.programs).toEqual(["demo-ai"]);
    expect(validateRegistry(root).ok).toBe(true);
    expect(yaml(root, "registry.yaml").importers["4geeks"]).toMatchObject({ version: FOURGEEKS_IMPORTER_VERSION });
    expect(new RegistryRepo(root).tags()).toContain("mini-creator@1.0.0");
  });

  it("a Creator package: generated, its image an asset with no invented alt, its solution server-only", async () => {
    const { root } = await imported();
    const pkg = "packages/mini-creator";
    expect(yaml(root, `${pkg}/package.yaml`).path).toEqual(["intro", "quiz", "code"]);
    expect(yaml(root, `${pkg}/package.yaml`).provenance).toMatchObject({ origin: "generated", generated_by: "learnpack-creator", external: { asset_id: 11 } });
    const intro = read(root, `${pkg}/activities/intro/content.en.md`);
    expect(intro).toContain("# Intro\n");
    expect(intro).toContain("![](asset:abc123.png)");
    expect(intro).toContain("- Read the intro"); // a task, not a quiz option
    expect(existsSync(join(root, `${pkg}/assets/abc123.png`))).toBe(true);
    expect(existsSync(join(root, `${pkg}/assets/unused.png`))).toBe(false);
    expect(yaml(root, `${pkg}/activities/intro/activity.yaml`)).toMatchObject({ kind: "lesson", minutes: 3, objectives: ["intro"] });
    expect(yaml(root, `${pkg}/objectives.yaml`)[0]).toMatchObject({ id: "intro", text: { en: "Explain what the course is about.", es: "Explicar de qué trata el curso." } });

    expect(yaml(root, `${pkg}/activities/quiz/check.key.yaml`).quiz).toEqual({ q1: { correct: [2] }, q2: { correct: [1] } });
    expect(yaml(root, `${pkg}/activities/quiz/check.es.yaml`).quiz[0].prompt).toBe("¿Qué recupera RAG?");
    expect(read(root, `${pkg}/activities/quiz/content.en.md`)).not.toContain("Rigo");

    expect(yaml(root, `${pkg}/activities/code/activity.yaml`).exercise).toEqual({ assessment: "none", runtime: "python", entry: "app.py" });
    expect(read(root, `${pkg}/activities/code/files/app.py`)).toContain("pass");
    expect(read(root, `${pkg}/activities/code/key/solution/app.py`)).toContain("return 'hi'");
  });

  it("a classic package: tests and solutions move to key/; a Spanish quiz that marks another answer is dropped", async () => {
    const { root, result } = await imported();
    const pkg = "packages/py-exercises";
    expect(yaml(root, `${pkg}/package.yaml`)).toMatchObject({ title: { en: "Python exercises", es: "Ejercicios de Python" }, ide: { repository: "https://github.com/demo-org/py-exercises" } });
    expect(yaml(root, `${pkg}/package.yaml`).provenance.source).toMatchObject({ repo: "https://github.com/demo-org/py-exercises", sha: "1111111111111111111111111111111111111111" });
    const hello = yaml(root, `${pkg}/activities/hello/activity.yaml`);
    expect(hello.exercise).toEqual({ assessment: "tests", runtime: "python", entry: "app.py", tests: ["test.py"], framework: "pytest-learnpack" });
    expect(hello.title).toEqual({ en: "Hello", es: "Hola" });
    expect(hello.minutes).toBeUndefined();
    expect(read(root, `${pkg}/activities/hello/content.en.md`)).toContain("▶ [Video](https://www.youtube.com/watch?v=abc)");
    expect(existsSync(join(root, `${pkg}/activities/hello/key/tests/test.py`))).toBe(true);
    expect(read(root, `${pkg}/activities/hello/key/solution/app.py`)).toBe("print('hello')\n");

    expect(yaml(root, `${pkg}/activities/practice/activity.yaml`)).toMatchObject({ kind: "exercise", exercise: { assessment: "none" } });
    expect(existsSync(join(root, `${pkg}/activities/practice/check.yaml`))).toBe(true);
    expect(existsSync(join(root, `${pkg}/activities/practice/check.es.yaml`))).toBe(false);
    expect(result.findings).toContainEqual(expect.objectContaining({ code: "translation_answer_mismatch", path: "learnpack-packages/py-exercises/exercises/02-practice" }));
  });

  it("a project: criteria with ids, tasks as bullets, solution and classroom example kept from learners, a variant per company", async () => {
    const { root } = await imported();
    const dir = "packages/demo-projects/activities/demo-project";
    const es = read(root, `${dir}/content.es.md`);
    expect(es).toContain("<!-- variant -->");
    expect(es).toContain("<!-- criteria -->");
    expect(es).toContain("- Escribe la función");
    expect(es).not.toMatch(/\[ \]|@someone|CONTEXT-company/);
    expect(yaml(root, `${dir}/project.yaml`)).toEqual({
      template_url: "https://github.com/demo-org/monorepo",
      delivery: { formats: ["url"] },
      criteria: [
        { id: "c1", text: { en: "It runs", es: "Funciona" } },
        { id: "c2", text: { en: "It is tested", es: "Tiene tests" } },
      ],
    });
    expect(read(root, `${dir}/key/solution.md`)).toContain("reference answer");
    expect(read(root, `${dir}/layers/teacher.es.md`)).toContain("Para instructores");
    expect(yaml(root, `${dir}/activity.yaml`).variants).toEqual({ set: "demo-companies", items: [{ key: "acme", uses: "demo-companies@1.0.0/acme" }] });
    expect(read(root, `${dir}/variants/acme/content.es.md`)).toContain("Acme vende yunques");
    expect(read(root, "packages/demo-companies/activities/acme/files/acme-policies.en.md")).toContain("No refunds");
  });

  it("composes the program from the syllabus day and the macro's patch, with the CSV's objective and the teacher's notes", async () => {
    const { root } = await imported();
    const program = yaml(root, "programs/demo-ai/program.yaml");
    expect(program.modules.map((m: { key: string }) => m.key)).toEqual(["empresa", "basics"]);
    const basics = program.modules[1];
    expect(basics).toMatchObject({ title: "Lo básico", summary: "Lo básico.", objectives: [{ id: "construir-lo-basico", text: { es: "Construir lo básico" } }] });
    expect(basics.steps.map((s: { key: string; role: string }) => `${s.key}:${s.role}`)).toEqual([
      "py-lesson:required",
      "intro:required",
      "quiz:required",
      "code:required",
      "welcome:optional",
      "hello:optional",
      "practice:optional",
      "demo-project:required",
    ]);
    expect(program.modules[0].steps[0]).toEqual({ key: "acme", ref: "demo-companies@1.0.0/acme", role: "optional" });
    const teacher = read(root, "programs/demo-ai/teacher/basics.md");
    expect(teacher).toContain("Pregúntales por qué.");
    expect(teacher).toContain("Pensar en pasos,\nuno por uno");
  });

  it("a reading: front-matter title, Spanish under another name, plain fences, video as a link", async () => {
    const { root, result } = await imported();
    const dir = "packages/demo-lessons/activities/py-lesson";
    expect(yaml(root, `${dir}/activity.yaml`).title).toEqual({ en: "Python lists", es: "Listas en Python" });
    const en = read(root, `${dir}/content.en.md`);
    expect(en).toContain("```py\nprint([1, 2])");
    expect(en).toContain("[▶ Video](https://www.youtube.com/watch?v=xyz123)");
    expect(result.findings).toContainEqual(expect.objectContaining({ code: "translation_file_renamed" }));
  });

  it("reports what's wrong in the sources instead of stopping", async () => {
    const { result } = await imported();
    const codes = new Set(result.findings.map((f) => f.code));
    for (const code of [
      "missing_in_sample",
      "link_by_title",
      "language_in_slug",
      "image_alt_generator_prompt",
      "solution_visible",
      "exercise_without_tests",
      "generator_metadata",
      "platform_cta_in_content",
      "default_as_data",
      "language_code_us",
      "slug_folder_mismatch",
      "checkbox_as_task",
      "context_link_to_folder",
      "csv_skill_label",
      "step_number_in_title",
      "asset_unused_in_source",
    ] as const) {
      expect(codes, code).toContain(code);
    }
  });

  it("shows each kind for what it is: tested exercises in the IDE, the rest as practice, projects to deliver", async () => {
    const { root } = await imported();
    const units = (await new RegistryContentSource(root).loadProgram("demo-ai")).modules[1].units;
    const kind = Object.fromEntries(units.map((u) => [u.slug, u.kind]));
    expect(kind).toMatchObject({ "py-lesson": "lesson", intro: "lesson", quiz: "quiz", code: "practice", hello: "ide", practice: "quiz", "demo-project": "project" });
    const project = units.find((u) => u.slug === "demo-project")!;
    expect(project.project).toEqual({ template_url: "https://github.com/demo-org/monorepo", delivery: { formats: ["url"] }, criteria: [{ id: "c1", text: "Funciona" }, { id: "c2", text: "Tiene tests" }] });
    expect(project.variants).toEqual({ set: "demo-companies", options: [{ key: "acme", title: "Acme", body: "Acme vende yunques." }] });
    expect(units.find((u) => u.slug === "code")!.exercise).toEqual({ assessment: "none", runtime: "python", entry: "app.py", files: [{ path: "app.py", text: "def greet():\n    pass\n" }] });
    expect(units.find((u) => u.slug === "welcome")!.role).toBe("optional");
    expect(units.find((u) => u.slug === "intro")!.role).toBeUndefined();
    expect(units.find((u) => u.slug === "hello")!.ide_url).toBe("https://codespaces.new/demo-org/py-exercises");
    expect(units.find((u) => u.slug === "demo-project")!.body).toContain("- Funciona\n- Tiene tests");
    expect(units.find((u) => u.slug === "intro")!.ref).toEqual({ package: "mini-creator", step: "intro" });
  });

  it("same input, same commit; and never overwrites what's there", async () => {
    const a = await imported();
    const b = await imported();
    expect(a.result.rev).toBe(b.result.rev);
    await expect(import4geeks({ sourceRoot: SOURCES, registryPath: a.root })).rejects.toThrow(/already in the registry/);
  });
});
