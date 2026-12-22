import { createHash } from "node:crypto";
import { readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestProject } from "vitest/node";
import { CONTENT_ROOT } from "../src/domain/content.js";
import { ensureRegistry, IMPORTS_ROOT } from "../src/registry/ensure.js";
import { treeDigest } from "../src/registry/write.js";

declare module "vitest" {
  export interface ProvidedContext {
    registryPath: string;
    /** content/ alone, without the 4Geeks slice: what the governance tests copy (see governance-helpers.ts). */
    governanceRegistryPath: string;
  }
}

/** A cached registry, named after what it was built from: `lp-registry-<hash>`, and `-content` for the small one. */
const CACHED = /^lp-registry-[0-9a-f]{16}(-content)?$/;
/** Another run (another checkout, another branch) may still be reading a registry it built today: only older ones go. */
const STALE_AFTER_MS = 24 * 60 * 60 * 1000;

/**
 * One registry for the whole run, built from content/ and the 4Geeks slice the first time and reused while neither
 * the content nor the code that builds it changes: importing takes seconds, and every test file needs it. A second,
 * smaller one holds content/ alone (the demo's two programs live there): the governance tests copy it for every test
 * and validate it on every acceptance, and its size is what those take.
 */
export default async function setup(project: TestProject): Promise<void> {
  const started = Date.now();
  const hash = createHash("sha256").update(treeDigest(CONTENT_ROOT)).update(treeDigest(IMPORTS_ROOT));
  for (const dir of ["src/registry", "src/domain"]) hash.update(treeDigest(dir));
  const path = join(tmpdir(), `lp-registry-${hash.digest("hex").slice(0, 16)}`);
  const small = `${path}-content`;
  const [full, content] = await Promise.all([ensureRegistry(path), ensureRegistry(small, { importsRoot: null })]);
  if (full.created || content.created) console.log(`global setup: registry built in ${Date.now() - started} ms`);
  pruneCachedRegistries([path, small]);
  project.provide("registryPath", path);
  project.provide("governanceRegistryPath", small);
}

/** Registries cached for code or content that changed since: one is left behind every time either does. */
function pruneCachedRegistries(current: string[]): void {
  const now = Date.now();
  for (const name of readdirSync(tmpdir())) {
    const dir = join(tmpdir(), name);
    if (!CACHED.test(name) || current.includes(dir)) continue;
    try {
      if (now - statSync(dir).mtimeMs > STALE_AFTER_MS) rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    } catch {
      // Housekeeping: a registry another process holds open is left for next time.
    }
  }
}
