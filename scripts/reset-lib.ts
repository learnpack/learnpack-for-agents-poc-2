// Back to the demo's starting point, shared by `npm run reset` and `npm run demo -- --reset`: no database (the next
// start migrates and seeds it), a registry rebuilt from content/ and the 4Geeks slice (versions accepted while
// rehearsing go with it), and none of Rigobot's dev transcripts. DB_PATH and REGISTRY_PATH are honoured, so a
// rehearsal can reset its own copies.
import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DEFAULT_REGISTRY_PATH, ensureRegistry, type EnsureResult } from "../src/registry/ensure.js";

export interface DemoDataPaths {
  db: string;
  registry: string;
  /** Rigobot's dev transcripts (RIGOBOT_DEV_TRANSCRIPTS=1), Rigobot's own files; null: leave them alone. */
  transcripts: string | null;
}

/**
 * Where Rigobot keeps its dev transcripts, as its router reads it: RIGOBOT_TRANSCRIPTS_DIR, else data/rigobot/transcripts.
 * The default only goes with the default data: a reset over another DB_PATH or REGISTRY_PATH (a rehearsal's copies)
 * never deletes the real data/'s transcripts.
 */
export function transcriptsDir(env: NodeJS.ProcessEnv = process.env): string | null {
  if (env.RIGOBOT_TRANSCRIPTS_DIR) return env.RIGOBOT_TRANSCRIPTS_DIR;
  if (env.DB_PATH || env.REGISTRY_PATH) return null;
  return fileURLToPath(new URL("../data/rigobot/transcripts", import.meta.url));
}

export const DEFAULT_DATA_PATHS: DemoDataPaths = {
  db: process.env.DB_PATH ?? fileURLToPath(new URL("../data/learnpack.db", import.meta.url)),
  registry: DEFAULT_REGISTRY_PATH,
  transcripts: transcriptsDir(),
};

export class ServerRunning extends Error {
  constructor(readonly url: string) {
    const port = new URL(url).port || "80";
    super(
      `A server is running at ${url}: stop it (Ctrl+C in its window) and reset again. While it is open, the database can't be deleted.\n` +
        `If you can't find its window, in PowerShell: Get-NetTCPConnection -LocalPort ${port} -State Listen | % { Stop-Process -Id $_.OwningProcess }`,
    );
  }
}

/** Whether a LearnPack server answers at this origin. */
export async function serverAt(origin: string): Promise<boolean> {
  try {
    return (await fetch(`${origin}/health`, { signal: AbortSignal.timeout(3000) })).ok;
  } catch {
    return false;
  }
}

/**
 * Resets the demo's data. Refuses while a server is running on `origin` (it holds the database open, and it would
 * keep serving the old registry): throws ServerRunning.
 */
export async function resetDemoData(
  opts: { paths?: DemoDataPaths; origin?: string; ensure?: (path: string, opts: { force: true }) => Promise<EnsureResult> } = {},
): Promise<{ registryRev: string | null; registry: string }> {
  const paths = opts.paths ?? DEFAULT_DATA_PATHS;
  if (opts.origin && (await serverAt(opts.origin))) throw new ServerRunning(opts.origin);
  for (const suffix of ["", "-wal", "-shm"]) rmSync(`${paths.db}${suffix}`, { force: true, maxRetries: 5 });
  if (paths.transcripts) rmSync(paths.transcripts, { recursive: true, force: true, maxRetries: 5 });
  const result = await (opts.ensure ?? ensureRegistry)(paths.registry, { force: true });
  const rev = (result.fourgeeks ?? result.import)?.rev ?? null;
  return { registryRev: rev, registry: result.path };
}
