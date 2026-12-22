import { LearningCore } from "../../src/core/learning.js";
import { DEFAULT_REGISTRY_PATH, ensureRegistry } from "../../src/registry/ensure.js";
import { RegistryContentSource } from "../../src/registry/source.js";
import { seed } from "../../src/store/seed.js";
import { Store } from "../../src/store/store.js";

/**
 * A core over the run's own database file, with every program of the registry, as boot() loads them. The stdio
 * server the tutor talks to opens the same file in its own process; the bench uses this one to seed, act as the
 * card host and read the outcome.
 */
export async function openRunCore(dbPath: string): Promise<LearningCore> {
  return (await openCore(dbPath)).core;
}

async function openCore(dbPath: string): Promise<{ core: LearningCore; programs: string[] }> {
  // Built here, before any tutor process starts, so the stdio servers only ever read it.
  const { path } = await ensureRegistry(DEFAULT_REGISTRY_PATH);
  const content = new RegistryContentSource(path);
  const core = new LearningCore(new Store(dbPath), content);
  const programs = await content.listPrograms();
  await core.load(programs);
  return { core, programs };
}

/**
 * Seeds the tenants, their policies and the demo learners, and issues the learner's session token when the run
 * needs one: the scenario starts from the 4Geeks button, or the tutor lives inside the platform (Rigobot).
 */
export async function prepareRunDb(dbPath: string, run: { learner: string; program: string }, withToken: boolean, unit?: string): Promise<{ token: string | null }> {
  const { core, programs } = await openCore(dbPath);
  try {
    seed(core, programs.map((slug) => core.program(slug)));
    const token = withToken ? core.createSessionToken(run.learner, run.program, unit ?? null) : null;
    return { token };
  } finally {
    core.store.db.close();
  }
}
