import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { stringify } from "yaml";
import type { IssueCode } from "../src/registry/issues.js";
import { bodyFor } from "../src/domain/content.js";
import { RegistryContentSource } from "../src/registry/source.js";
import { validateRegistry } from "../src/registry/validate.js";
import { cleanFixtures, edit, fixture } from "./registry-fixture.js";

afterEach(cleanFixtures);

const INTRO = "packages/demo/activities/intro/activity.yaml";
/** A 1×1 PNG. */
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==", "base64");

function put(root: string, rel: string, data: string | Buffer): void {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), data);
}

function codes(root: string): IssueCode[] {
  return validateRegistry(root).issues.map((i) => i.code);
}

describe("registry validators", () => {
  it("a well-formed registry has no issues", () => {
    const result = validateRegistry(fixture());
    expect(result.issues).toEqual([]);
    expect(result.ok).toBe(true);
  });

  const cases: [IssueCode, (root: string) => void][] = [
    ["schema_invalid", (r) => edit(r, "packages/demo/package.yaml", (d) => (d.version = "1.0"))],
    ["key_folder_mismatch", (r) => edit(r, "packages/demo/activities/intro/activity.yaml", (d) => (d.key = "introduction"))],
    ["duplicate_key", (r) => edit(r, "programs/demo-program/program.yaml", (d) => (d.modules[0].steps[1].key = "intro"))],
    ["alias_collision", (r) => edit(r, "packages/demo/activities/intro/activity.yaml", (d) => (d.aliases = ["quiz"]))],
    ["ref_unresolved", (r) => edit(r, "programs/demo-program/program.yaml", (d) => (d.modules[0].steps[0].ref = "demo@1.0.0/missing"))],
    ["pin_mismatch", (r) => edit(r, "programs/demo-program/program.yaml", (d) => (d.modules[0].steps[0].ref = "demo@2.0.0/intro"))],
    ["path_unknown_activity", (r) => edit(r, "packages/demo/package.yaml", (d) => d.path.push("ghost"))],
    ["requires_unknown_module", (r) => edit(r, "programs/demo-program/program.yaml", (d) => (d.modules[0].requires = ["ghost"]))],
    ["server_only_leak", (r) => writeFileSync(join(r, "packages/demo/activities/intro/content.es.md"), "# Intro\n\n1. Pick\n   - [x] A\n   - [ ] B\n")],
    ["question_without_key", (r) => edit(r, "packages/demo/activities/quiz/check.key.yaml", (d) => delete d.quiz.q1)],
    ["key_without_question", (r) => edit(r, "packages/demo/activities/quiz/check.key.yaml", (d) => (d.quiz.q9 = { correct: [1] }))],
    ["question_id_missing", (r) => edit(r, "packages/demo/activities/quiz/check.yaml", (d) => delete d.quiz[0].id)],
    ["translation_missing", (r) => rmSync(join(r, "packages/demo/activities/intro/content.es.md"))],
    ["translation_stale", (r) => writeFileSync(join(r, "packages/demo/activities/intro/content.en.md"), "# Intro\n\nHello, again.\n")],
    ["translation_shape_mismatch", (r) => edit(r, "packages/demo/activities/quiz/check.es.yaml", (d) => d.quiz[0].options.push("C"))],
    ["language_code_invalid", (r) => edit(r, "packages/demo/package.yaml", (d) => (d.languages = ["us", "es"]))],
    ["duplicate_metadata_source", (r) => writeFileSync(join(r, "packages/demo/learn.json"), "{}")],
    ["unknown_strategy", (r) => edit(r, "packages/demo/activities/quiz/layers/tutor.yaml", (d) => (d.strategies = ["guess_wildly"]))],
    ["provenance_missing", (r) => edit(r, "packages/demo/activities/intro/activity.yaml", (d) => delete d.provenance)],
    ["unknown_activity_kind", (r) => edit(r, "packages/demo/activities/intro/activity.yaml", (d) => (d.kind = "simulation"))],
    ["unknown_file", (r) => writeFileSync(join(r, "packages/demo/activities/intro/notes.txt"), "scratch")],
    ["asset_missing", (r) => writeFileSync(join(r, "packages/demo/activities/intro/content.es.md"), "# Intro\n\n![Un saludo](asset:ghost.png)\n")],
    ["asset_unused", (r) => put(r, "packages/demo/assets/unused.png", PNG)],
    [
      "image_alt_missing",
      (r) => {
        put(r, "packages/demo/assets/wave.png", PNG);
        writeFileSync(join(r, "packages/demo/activities/intro/content.es.md"), "# Intro\n\n![](asset:wave.png)\n");
      },
    ],
    ["exercise_entry_missing", (r) => edit(r, INTRO, (d) => Object.assign(d, { kind: "exercise", exercise: { assessment: "none", entry: "app.py" } }))],
    ["exercise_tests_missing", (r) => edit(r, INTRO, (d) => Object.assign(d, { kind: "exercise", exercise: { assessment: "tests", tests: ["test.py"] } }))],
    ["solution_in_files", (r) => put(r, "packages/demo/activities/intro/files/app.solution.hide.py", "print('done')\n")],
    ["server_only_leak", (r) => put(r, "packages/demo/activities/intro/files/README.md", "Compare with key/solution/app.py\n")],
    [
      "criteria_marker_missing",
      (r) => {
        edit(r, INTRO, (d) => (d.kind = "project"));
        put(r, "packages/demo/activities/intro/project.yaml", stringify({ delivery: { formats: ["url"] }, criteria: [{ id: "c1", text: { en: "Works" } }] }));
      },
    ],
    ["variant_unresolved", (r) => edit(r, INTRO, (d) => (d.variants = { set: "demo", items: [{ key: "ghost", uses: "demo@1.0.0/ghost" }] }))],
    ["variant_content_missing", (r) => edit(r, INTRO, (d) => (d.variants = { set: "demo", items: [{ key: "quiz", uses: "demo@1.0.0/quiz" }] }))],
  ];

  for (const [code, breakIt] of cases) {
    it(`reports ${code}`, () => {
      const root = fixture();
      breakIt(root);
      expect(codes(root)).toContain(code);
    });
  }

  it("checks the strategies the tutor will get, including the default for an activity's kind", () => {
    const root = fixture();
    edit(root, "strategies.yaml", (d) => delete d.connect_goal);
    expect(validateRegistry(root).issues).toContainEqual(expect.objectContaining({ code: "unknown_strategy", message: expect.stringContaining("connect_goal") }));
  });

  it("front-matter in markdown is metadata out of place", () => {
    const root = fixture();
    writeFileSync(join(root, "packages/demo/activities/quiz/content.es.md"), "---\ntitle: Quiz\n---\n# Quiz\n");
    expect(codes(root)).toContain("duplicate_metadata_source");
  });

  it("a v1.1 activity (image, exercise files, server-only solution and tests, project, variants) is valid", () => {
    const root = fixture();
    put(root, "packages/demo/assets/wave.png", PNG);
    writeFileSync(join(root, "packages/demo/activities/intro/content.es.md"), "# Intro\n\n![Una mano que saluda](asset:wave.png)\n\n<!-- variant -->\n\n<!-- criteria -->\n");
    edit(root, INTRO, (d) =>
      Object.assign(d, {
        kind: "project",
        exercise: { assessment: "tests", runtime: "python", entry: "app.py", tests: ["test.py"], framework: "pytest-learnpack" },
        variants: { set: "demo", items: [{ key: "quiz", uses: "demo@1.0.0/quiz" }] },
      }),
    );
    put(root, "packages/demo/activities/intro/project.yaml", stringify({ delivery: { formats: ["url"] }, criteria: [{ id: "c1", text: { en: "It runs" } }] }));
    put(root, "packages/demo/activities/intro/files/app.py", "print('hi')\n");
    put(root, "packages/demo/activities/intro/key/solution/app.py", "print('hello')\n");
    put(root, "packages/demo/activities/intro/key/tests/test.py", "def test_it(): pass\n");
    put(root, "packages/demo/activities/intro/key/solution.md", "Say hello.\n");
    put(root, "packages/demo/activities/intro/variants/quiz/content.en.md", "# For quiz takers\n");
    put(root, "packages/demo/activities/intro/layers/teacher.es.md", "# Para la clase\n");
    expect(validateRegistry(root).issues).toEqual([]);
  });

  it("warnings don't make a registry invalid; errors do", () => {
    const root = fixture();
    edit(root, "packages/demo/activities/intro/activity.yaml", (d) => (d.kind = "simulation"));
    expect(validateRegistry(root).ok).toBe(true);
    edit(root, "packages/demo/package.yaml", (d) => d.path.push("ghost"));
    expect(validateRegistry(root).ok).toBe(false);
  });
});

describe("v1.1 activities in the content source", () => {
  it("a project's brief lists its criteria where the marker is; the variant marker stays for the learner's choice; unknown minutes are 0", async () => {
    const root = fixture();
    writeFileSync(join(root, "packages/demo/activities/intro/content.es.md"), "# Intro\n\nHaz esto.\n\n<!-- variant -->\n\n## Criterios\n\n<!-- criteria -->\n");
    edit(root, INTRO, (d) => {
      d.kind = "project";
      delete d.minutes;
    });
    put(root, "packages/demo/activities/intro/project.yaml", stringify({ delivery: { formats: ["url"] }, criteria: [{ id: "c1", text: { en: "It runs", es: "Funciona" } }] }));
    const unit = (await new RegistryContentSource(root).loadProgram("demo-program")).modules[0].units[0];
    expect(unit.body).toBe("Haz esto.\n\n<!-- variant -->\n\n## Criterios\n\n- Funciona");
    expect(bodyFor(unit, {})).toBe("Haz esto.\n\n## Criterios\n\n- Funciona");
    expect(unit.kind).toBe("project");
    expect(unit.project?.criteria).toEqual([{ id: "c1", text: "Funciona" }]);
    expect(unit.minutes).toBe(0);
  });

  it("an exercise without tests is shown by what it asks (here, its quiz), not sent to the IDE", async () => {
    const root = fixture();
    edit(root, "packages/demo/activities/quiz/activity.yaml", (d) => Object.assign(d, { kind: "exercise", exercise: { assessment: "none" } }));
    const units = (await new RegistryContentSource(root).loadProgram("demo-program")).modules[0].units;
    expect(units[1].kind).toBe("quiz");
    expect(units[1].ide_url).toBeUndefined();
  });
});
