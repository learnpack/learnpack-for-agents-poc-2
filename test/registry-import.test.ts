import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { stringify } from "yaml";
import { CONTENT_ROOT } from "../src/domain/content.js";
import { ensureRegistry } from "../src/registry/ensure.js";
import { activityKey, importLegacy } from "../src/registry/import-legacy.js";
import { RegistryRepo } from "../src/registry/repo.js";
import { validateRegistry } from "../src/registry/validate.js";

const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true, maxRetries: 5 });
});
function tmp(name: string): string {
  const d = mkdtempSync(join(tmpdir(), `lp-${name}-`));
  dirs.push(d);
  return d;
}

/** A legacy content/ tree with one program over one package. */
function legacyTree(steps: Record<string, string>, unitSteps: string[]): string {
  const root = tmp("legacy");
  const put = (rel: string, text: string) => {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), text);
  };
  put("strategies.yaml", stringify({ diagnose_prior: { title: "D", why: "W", look_for: [] }, connect_goal: { title: "C", why: "W", look_for: [] } }));
  put("packages/pkg/learn.json", JSON.stringify({ title: { en: "Package" } }));
  for (const [step, readme] of Object.entries(steps)) put(`packages/pkg/exercises/${step}/README.md`, readme);
  put(
    "programs/prog.yaml",
    stringify({
      slug: "prog",
      title: "Programa",
      summary: "",
      conversation_language: "en",
      pass_ratio: 0.8,
      modules: [
        {
          slug: "first",
          title: "First",
          summary: "",
          units: unitSteps.map((step, i) => ({ slug: `unit-${i + 1}`, title: `Unit ${i + 1}`, ref: { package: "pkg", step }, minutes: 5, objectives: ["Say hello"] })),
        },
      ],
    }),
  );
  return root;
}

describe("legacy importer", () => {
  it("activity keys drop the numeric prefix and become kebab-case", () => {
    expect(activityKey("03.0-storing-ideas-with-variables")).toBe("storing-ideas-with-variables");
    expect(activityKey("02.1-Access_and_retrieve")).toBe("access-and-retrieve");
    expect(activityKey("01-Hello-World")).toBe("hello-world");
    expect(activityKey("000-welcome")).toBe("welcome");
  });

  it("imports the real content with no errors, one commit and a tag per package", { timeout: 60_000 }, async () => {
    const out = join(tmp("registry"), "r");
    const result = await importLegacy({ contentRoot: CONTENT_ROOT, registryPath: out });
    const { ok, model } = validateRegistry(out);
    expect(ok).toBe(true);
    // programacion-1 shares no activity with fundamentos-programacion: every step is the university's own copy.
    expect(model.programs.size).toBe(10);
    expect([...model.packages.values()].reduce((n, p) => n + p.activities.size, 0)).toBe(189);
    expect(result.skipped).toEqual([]);
    // The copy has its own ids and says where it comes from.
    const copy = model.packages.get("universidad-demo-tipos-de-datos")!;
    expect(copy.meta.provenance?.derived_from).toEqual({ package: "introduction-to-programming-mastering-the-art-of-k", version: "1.0.0" });
    expect(copy.activities.get("different-kinds-of-information")!.meta.provenance?.derived_from).toEqual({
      package: "introduction-to-programming-mastering-the-art-of-k",
      version: "1.0.0",
      activity: "different-kinds-of-information",
      activity_version: "1.0.0",
    });
    if (RegistryRepo.available()) {
      const repo = new RegistryRepo(out);
      expect(repo.rev()).toBe(result.rev);
      expect(repo.tags()).toHaveLength(12);
    }
  });

  it("the same input gives the same commit", { timeout: 60_000 }, async () => {
    if (!RegistryRepo.available()) return;
    const a = await importLegacy({ contentRoot: CONTENT_ROOT, registryPath: join(tmp("registry"), "a") });
    const b = await importLegacy({ contentRoot: CONTENT_ROOT, registryPath: join(tmp("registry"), "b") });
    expect(a.rev).toBe(b.rev);
    expect(a.digest).toBe(b.digest);
  });

  it("two legacy steps that become the same key get a suffix, and say so", { timeout: 30_000 }, async () => {
    const root = legacyTree({ "01-hello": "# Hello\n\nOne.\n", "02-hello": "# Hello again\n\nTwo.\n" }, ["01-hello", "02-hello"]);
    const out = join(tmp("registry"), "r");
    const result = await importLegacy({ contentRoot: root, registryPath: out, commit: false });
    const pkg = validateRegistry(out).model.packages.get("pkg")!;
    expect(pkg.meta.path).toEqual(["hello", "hello-2"]);
    expect(result.warnings.map((w) => w.code)).toContain("key_collision_renamed");
  });

  it("refuses legacy content that doesn't load", async () => {
    const root = legacyTree({ "01-hello": "# Hello\n\nOne.\n" }, ["01-hello", "02-missing"]);
    await expect(importLegacy({ contentRoot: root, registryPath: join(tmp("registry"), "r"), commit: false })).rejects.toThrow();
  });
});

describe("ensureRegistry", () => {
  it("rebuilds a registry built by another importer version, unless someone else committed to it", async () => {
    const content = legacyTree({ "01-hello": "# Hello\n\nOne.\n" }, ["01-hello"]);
    const path = join(tmp("ensure"), "registry");
    expect((await ensureRegistry(path, { contentRoot: content, importsRoot: null })).created).toBe(true);
    expect((await ensureRegistry(path, { contentRoot: content, importsRoot: null })).created).toBe(false);

    const older = () => writeFileSync(join(path, "registry.yaml"), readFileSync(join(path, "registry.yaml"), "utf-8").replace(/version: \d+/, "version: 0"));
    older();
    expect((await ensureRegistry(path, { contentRoot: content, importsRoot: null })).created).toBe(true);

    older();
    new RegistryRepo(path).commitAll("a person's edit", { name: "Dev", email: "dev@example.com" }, "2026-10-05T00:00:00Z");
    expect(await ensureRegistry(path, { contentRoot: content, importsRoot: null })).toMatchObject({ created: false, stale: true });
  });

  it("keeps a registry whose only person's commit is on an open proposal's branch", async () => {
    const content = legacyTree({ "01-hello": "# Hello\n\nOne.\n" }, ["01-hello"]);
    const path = join(tmp("ensure-proposal"), "registry");
    await ensureRegistry(path, { contentRoot: content, importsRoot: null });
    const repo = new RegistryRepo(path);
    const dir = tmp("ensure-worktree");
    const worktree = repo.addWorktree(join(dir, "w"), "proposal/p1", repo.rev());
    writeFileSync(join(dir, "w", "proposal-note.txt"), "a person's proposal\n");
    worktree.commitAll("[Proposal] p1", { name: "Inés", email: "ines@universidad-demo.staff.learnpack.local" }, "2026-10-05T00:00:00Z");
    repo.removeWorktree(join(dir, "w"));

    writeFileSync(join(path, "registry.yaml"), readFileSync(join(path, "registry.yaml"), "utf-8").replace(/version: \d+/, "version: 0"));
    expect(await ensureRegistry(path, { contentRoot: content, importsRoot: null })).toMatchObject({ created: false, stale: true });
    expect(new RegistryRepo(path).branches()).toContain("proposal/p1");
  });
});
