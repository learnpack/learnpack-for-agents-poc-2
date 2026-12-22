import { fileURLToPath } from "node:url";
import { LearningCore } from "./core/learning.js";
import { FileContentSource, type ContentSource } from "./domain/content.js";
import { DEFAULT_REGISTRY_PATH, ensureRegistry } from "./registry/ensure.js";
import { RegistryPublisher } from "./registry/publish.js";
import { RegistryRepo } from "./registry/repo.js";
import { RegistryContentSource } from "./registry/source.js";
import { seed, seedContentDemo } from "./store/seed.js";
import { Store } from "./store/store.js";

const DB_PATH = process.env.DB_PATH ?? fileURLToPath(new URL("../data/learnpack.db", import.meta.url));

/**
 * Ephemeral-compute start: nothing on the process matters. Every start connects to the durable
 * store, runs idempotent migrations, reads content from the registry (built from content/ and imports/ when it
 * doesn't exist yet) and seeds only what is missing. Kill the process at any point and the next
 * start resumes from the same state. `CONTENT_SOURCE=legacy` reads content/ directly, as before.
 */
export async function boot(): Promise<LearningCore> {
  const started = Date.now();
  const store = new Store(DB_PATH);
  const content = await contentSource();
  const core = new LearningCore(store, content);
  // Accepted proposals are written to the registry's git history (a registry without git can't take them).
  if (content instanceof RegistryContentSource && RegistryRepo.revOf(content.root) !== "uncommitted") core.attachPublisher(new RegistryPublisher(content.root));
  const slugs = await content.listPrograms();
  await core.load(slugs);
  const programs = slugs.map((s) => core.program(s));
  const created = seed(core, programs);
  if (created.length > 0) console.log(`seed: ${created.join(", ")}`);
  // Moment 2: the cohorts behind the usage signals, the staff, 4Geeks' delegation, and the signals themselves.
  const cohorts = seedContentDemo(core, programs);
  if (cohorts.length > 0) console.log(`seed: ${cohorts.length} cohort learner(s) for the usage signals`);
  console.log(`boot: ${slugs.length} program(s) loaded, db ${DB_PATH} (${Date.now() - started} ms)`);
  return core;
}

async function contentSource(): Promise<ContentSource> {
  if (process.env.CONTENT_SOURCE === "legacy") {
    console.log("content: content/ (legacy files)");
    return new FileContentSource();
  }
  const { path, created } = await ensureRegistry(DEFAULT_REGISTRY_PATH);
  console.log(`content: registry ${path}${created ? " (built from content/ and the 4Geeks slice)" : ""}`);
  return new RegistryContentSource(path);
}
