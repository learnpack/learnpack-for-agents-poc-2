// A small registry that passes every validator, for tests that break or change one thing at a time.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { parse, stringify } from "yaml";
import { sourceHash } from "../src/registry/schema.js";

const dirs: string[] = [];

/** Removes every fixture created so far (call it from afterEach/afterAll). */
export function cleanFixtures(): void {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true, maxRetries: 5 });
}

const provenance = { origin: "authored" };
const INTRO_EN = "# Intro\n\nHello.\n";
const QUIZ_EN = "# Quiz\n\nAnswer this.\n\n<!-- check: o1 -->\n";
const QUIZ_CHECK = stringify({ quiz: [{ id: "q1", prompt: "Pick A", options: ["A", "B"] }], open: [{ id: "o1", prompt: "Explain" }] });

/** A small registry that passes every validator; each test breaks one thing. */
export function fixture(): string {
  const root = mkdtempSync(join(tmpdir(), "lp-registry-test-"));
  dirs.push(root);
  const put = (rel: string, data: unknown) => {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), typeof data === "string" ? data : stringify(data));
  };
  put("registry.yaml", { format: 1, languages: ["en", "es"] });
  const strategy = (title: string) => ({ title, why: "Because", look_for: [] });
  put("strategies.yaml", { predict_first: strategy("Predict"), diagnose_prior: strategy("Diagnose"), connect_goal: strategy("Connect"), worked_example: strategy("Worked example") });
  put("packages/demo/package.yaml", {
    key: "demo",
    version: "1.0.0",
    title: { en: "Demo" },
    slug: "demo",
    aliases: [],
    source_language: "en",
    languages: ["en", "es"],
    path: ["intro", "quiz"],
    provenance,
  });
  put("packages/demo/objectives.yaml", [{ id: "say-hello", text: { es: "Saludar" }, provenance }]);
  put("packages/demo/activities/intro/activity.yaml", {
    key: "intro",
    kind: "lesson",
    version: "1.0.0",
    title: { en: "Intro" },
    minutes: 5,
    objectives: ["say-hello"],
    translations: { es: { translated_from: sourceHash("en", INTRO_EN, null) } },
    provenance,
  });
  put("packages/demo/activities/intro/content.en.md", INTRO_EN);
  put("packages/demo/activities/intro/content.es.md", "# Intro\n\nHola.\n");
  put("packages/demo/activities/quiz/activity.yaml", {
    key: "quiz",
    kind: "check",
    version: "1.0.0",
    title: { en: "Quiz" },
    minutes: 5,
    translations: { es: { translated_from: sourceHash("en", QUIZ_EN, QUIZ_CHECK) } },
    provenance,
  });
  put("packages/demo/activities/quiz/content.en.md", QUIZ_EN);
  put("packages/demo/activities/quiz/content.es.md", "# Quiz\n\nResponde.\n\n<!-- check: o1 -->\n");
  put("packages/demo/activities/quiz/check.yaml", QUIZ_CHECK);
  put("packages/demo/activities/quiz/check.es.yaml", { quiz: [{ id: "q1", prompt: "Elige A", options: ["A", "B"] }], open: [{ id: "o1", prompt: "Explica" }] });
  put("packages/demo/activities/quiz/check.key.yaml", { quiz: { q1: { correct: [1] } }, open: { o1: { rubric: "Mentions A", examples: [] } } });
  put("packages/demo/activities/quiz/layers/tutor.yaml", { strategies: ["predict_first"], provenance });
  put("programs/demo-program/program.yaml", {
    key: "demo-program",
    slug: "demo-program",
    aliases: [],
    title: "Demo",
    summary: "A demo program",
    kind: "course",
    conversation_language: "es",
    pass_ratio: 0.8,
    modules: [
      {
        key: "first",
        title: "First",
        summary: "",
        requires: [],
        steps: [
          { key: "intro", ref: "demo@1.0.0/intro", role: "required" },
          { key: "quiz", ref: "demo@1.0.0/quiz", role: "required" },
        ],
      },
    ],
    provenance,
  });
  return root;
}

export function edit(root: string, rel: string, change: (data: any) => void): void {
  const file = join(root, rel);
  const data = parse(readFileSync(file, "utf-8"));
  change(data);
  writeFileSync(file, stringify(data));
}
