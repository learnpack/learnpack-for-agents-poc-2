import { inject } from "vitest";
import { LearningCore } from "../src/core/learning.js";
import { RegistryContentSource } from "../src/registry/source.js";
import { seed } from "../src/store/seed.js";
import { Store } from "../src/store/store.js";

export const PROGRAM = "fundamentos-programacion";
export const NOW = new Date("2026-10-01T12:00:00.000Z");

let content: RegistryContentSource | undefined;

/** The platform's content: the registry built from content/ by the global setup, read once per test file. */
export function testContent(): RegistryContentSource {
  content ??= new RegistryContentSource(inject("registryPath"));
  return content;
}

/** A fresh in-memory core with the real program and the seeded learners. */
export async function seededCore(): Promise<LearningCore> {
  const core = new LearningCore(new Store(":memory:"), testContent(), () => NOW);
  await core.load([PROGRAM]);
  seed(core, [core.program(PROGRAM)], NOW);
  return core;
}

/** Answer keys look like `correct: [2]`, `rubric`, `examples`; a per-question `correct: true|false` is a result, not a key. */
export function answerKeys(value: unknown, path = "$"): string[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => answerKeys(v, `${path}[${i}]`));
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([k, v]) => {
    const here = `${path}.${k}`;
    if ((k === "correct" && Array.isArray(v)) || k === "rubric" || k === "examples" || k === "fix_note" || k === "grading" || k === "ideas" || k === "sample") return [here];
    return answerKeys(v, here);
  });
}
