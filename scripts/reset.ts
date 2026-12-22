// Back to the demo's starting point (see reset-lib.ts): no database, a rebuilt registry, no Rigobot dev transcripts.
// Refuses while the server is running.
import { DEFAULT_DATA_PATHS, resetDemoData, ServerRunning } from "./reset-lib.js";

const origin = `http://localhost:${process.env.PORT ?? 3100}`;
try {
  const { registry, registryRev } = await resetDemoData({ origin });
  const transcripts = DEFAULT_DATA_PATHS.transcripts ? " and Rigobot's dev transcripts" : "";
  console.log(`reset: database${transcripts} removed; registry ${registry} rebuilt at ${registryRev?.slice(0, 12) ?? "?"}`);
} catch (err) {
  if (!(err instanceof ServerRunning)) throw err;
  console.error(err.message);
  process.exit(1);
}
