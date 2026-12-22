import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LearningCore } from "../src/core/learning.js";
import { CONTENT_ROOT, FileContentSource } from "../src/domain/content.js";
import type { Program } from "../src/domain/types.js";
import { importLegacy } from "../src/registry/import-legacy.js";
import { RegistryContentSource } from "../src/registry/source.js";
import { Store } from "../src/store/store.js";
import { testContent } from "./helpers.js";

let dir = "";
let registry: RegistryContentSource;
const legacy = new FileContentSource();

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "lp-registry-source-"));
  await importLegacy({ contentRoot: CONTENT_ROOT, registryPath: join(dir, "r") });
  registry = new RegistryContentSource(join(dir, "r"));
}, 60_000);
afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));

/** What the registry adds on top of the legacy objects; content fixes compared as a set. */
function comparable(p: Program): unknown {
  const copy = structuredClone(p);
  copy.content_fixes.sort((a, b) => a.unit.localeCompare(b.unit) || a.question - b.question);
  for (const u of copy.modules.flatMap((m) => m.units)) {
    delete u.source;
    for (const q of u.quiz) delete q.id;
    for (const o of u.open) delete o.id;
  }
  return copy;
}

describe("registry content source", () => {
  it("lists the same programs as the legacy files", async () => {
    expect(await registry.listPrograms()).toEqual(await legacy.listPrograms());
  });

  it("builds every program exactly as the legacy files do", async () => {
    for (const slug of await legacy.listPrograms()) {
      expect(comparable(await registry.loadProgram(slug)), slug).toEqual(comparable(await legacy.loadProgram(slug)));
    }
  });

  it("the 4Geeks import on top leaves every legacy program as it was", async () => {
    const withoutRev = (p: Program) => {
      const copy = structuredClone(p);
      for (const u of copy.modules.flatMap((m) => m.units)) u.source!.registry_rev = "";
      return copy;
    };
    for (const slug of await legacy.listPrograms()) {
      expect(withoutRev(await testContent().loadProgram(slug)), slug).toEqual(withoutRev(await registry.loadProgram(slug)));
    }
  });

  it("says where each unit comes from, and every question has its own id", async () => {
    for (const slug of await registry.listPrograms()) {
      for (const unit of (await registry.loadProgram(slug)).modules.flatMap((m) => m.units)) {
        expect(unit.source, unit.slug).toMatchObject({ package: unit.ref.package, package_version: "1.0.0", activity_version: "1.0.0" });
        expect(unit.source!.registry_rev).toMatch(/^([0-9a-f]{40}|uncommitted)$/);
        const ids = [...unit.quiz, ...unit.open].map((q) => q.id);
        expect(ids.every(Boolean), unit.slug).toBe(true);
        expect(new Set(ids).size, unit.slug).toBe(ids.length);
      }
    }
  });
});

describe("evidence over the registry", () => {
  it("records the content version it was produced on", async () => {
    const core = new LearningCore(new Store(":memory:"), registry);
    await core.load(["fundamentos-programacion"]);
    core.store.upsertLearner({ id: "zoe", name: "Zoe", goal: "", locale: "es" });
    core.store.enroll("zoe", "fundamentos-programacion", new Date().toISOString());

    const { unit } = core.openUnit("zoe", "fundamentos-programacion", "variables", "web");
    const ref = `${unit.source!.package}@1.0.0/${unit.source!.activity}@1.0.0`;
    const [opened] = core.store.evidence("zoe", "fundamentos-programacion");
    expect(opened).toMatchObject({ kind: "opened", content_ref: ref, registry_rev: unit.source!.registry_rev });

    const { attempt_id } = core.startCheck("zoe", "fundamentos-programacion", "variables");
    const row = core.store.db.prepare("SELECT content_ref FROM check_attempts WHERE id = ?").get(attempt_id);
    expect(row?.content_ref).toBe(ref);
  });

  it("legacy content leaves the version empty", async () => {
    const core = new LearningCore(new Store(":memory:"), legacy);
    await core.load(["fundamentos-programacion"]);
    core.store.upsertLearner({ id: "zoe", name: "Zoe", goal: "", locale: "es" });
    core.store.enroll("zoe", "fundamentos-programacion", new Date().toISOString());
    core.openUnit("zoe", "fundamentos-programacion", "variables", "web");
    expect(core.store.evidence("zoe", "fundamentos-programacion")[0]).not.toHaveProperty("content_ref");
  });
});
