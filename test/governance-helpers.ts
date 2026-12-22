import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inject } from "vitest";
import { LearningCore } from "../src/core/learning.js";
import type { SearchIndex } from "../src/domain/search.js";
import { RegistryPublisher } from "../src/registry/publish.js";
import { RegistryRepo } from "../src/registry/repo.js";
import { RegistryContentSource } from "../src/registry/source.js";
import { SqliteSearchIndex } from "../src/store/search-index.js";
import { seed, seedContentDemo } from "../src/store/seed.js";
import { Store } from "../src/store/store.js";
import { NOW, PROGRAM } from "./helpers.js";

export const UNIVERSITY = "programacion-1";

const dirs: string[] = [];

/** Removes every registry copy made so far (call it from afterAll). */
export function cleanGovernanceCores(): void {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true, maxRetries: 5 });
}

/**
 * Both tenants with moment 2 seeded (cohorts, staff, delegation, signals), over a clone of the content-only test
 * registry: accepting commits to the clone, and the shared one (global setup) is never written. The demo's two
 * programs live in content/, so the 4Geeks slice would only make every copy, validation and reload slower.
 */
export async function governanceCore(opts: { searchIndex?: SearchIndex } = {}): Promise<{ core: LearningCore; root: string; repo: RegistryRepo }> {
  const parent = mkdtempSync(join(tmpdir(), "lp-governance-"));
  dirs.push(parent);
  const root = join(parent, "registry");
  cloneRegistry(inject("governanceRegistryPath"), root);
  const core = new LearningCore(new Store(":memory:"), new RegistryContentSource(root), () => NOW, opts.searchIndex ?? new SqliteSearchIndex());
  core.attachPublisher(new RegistryPublisher(root));
  await core.load([PROGRAM, UNIVERSITY]);
  const programs = [core.program(PROGRAM), core.program(UNIVERSITY)];
  seed(core, programs, NOW);
  seedContentDemo(core, programs, NOW);
  return { core, root, repo: new RegistryRepo(root) };
}

/**
 * A local clone shares git's objects with the shared registry (hard links: git never rewrites an object) and checks
 * out only the working tree, which takes a fraction of copying the folder. Byte for byte as committed, like the
 * importer wrote it; no remote, so nothing in a test can reach the shared one.
 */
function cloneRegistry(from: string, to: string): void {
  const git = (args: string[]) => execFileSync("git", args, { stdio: "ignore", windowsHide: true });
  git(["clone", "--quiet", "--local", "--config", "core.autocrlf=false", "--config", "core.longpaths=true", from, to]);
  git(["-C", to, "remote", "remove", "origin"]);
}
