// A batch of runs: scenarios × variants × n, a few at a time, in the batch's own folder (bench/runs/<batch>/) with its
// manifest. Running it again resumes it: finished runs are kept. Runs cut by a usage limit wait for the reset and
// start again. Rigobot's variants run only when --variants names them. Write the hypothesis in bench/LOG.md first,
// under a "## " heading, and pass that heading as --log: the viewer shows that section with the batch.
//   npx tsx bench/batch.ts --name politica-y-rigobot --title "Política y Rigobot" --question "¿…?" --log "Batch 3 · …"
//     --scenarios retomar-quiz,impaciente --variants v4,v3 [--runs 1] [--concurrency 2] [--force]
//   npx tsx bench/batch.ts --batch 2026-10-11-politica-y-rigobot ...   (resumes that batch)
import "../src/env.js";
import { parseArgs } from "node:util";
import { evaluateRun } from "./evaluate.js";
import { join } from "node:path";
import { batchDir, batchRunIds, newBatchId, readManifest, runRef, writeManifest, type BatchManifest } from "./lib/batches.js";
import { readJson } from "./lib/config.js";
import { mapLimit } from "./lib/headless.js";
import { resetTime } from "./lib/limits.js";
import { batchIssue, batchPlan, batchVariants } from "./lib/plan.js";
import { listScenarios, loadScenario, loadVariants, runIdFor } from "./lib/scenario.js";
import { gitHead } from "./lib/versions.js";
import { runOne, type RunMeta } from "./run.js";

const { values } = parseArgs({
  options: {
    batch: { type: "string" },
    name: { type: "string" },
    title: { type: "string" },
    question: { type: "string" },
    log: { type: "string" },
    compares: { type: "string" },
    scenarios: { type: "string" },
    variants: { type: "string" },
    runs: { type: "string", default: "1" },
    concurrency: { type: "string", default: "2" },
    force: { type: "boolean", default: false },
    "no-eval": { type: "boolean", default: false },
  },
});

const scenarios = values.scenarios ? values.scenarios.split(",") : listScenarios();
const allVariants = loadVariants();
// Rigobot's variants only when named: they spend real money and need a key.
const variants = batchVariants(allVariants, values.variants?.split(","));

// A variant that can't run is a mistake in variants.yaml (or the environment): stop before spending anything.
const issue = batchIssue(variants, allVariants);
if (issue) {
  console.error(issue);
  process.exit(2);
}

// Every batch is named from the start: a new one needs a name and a title; an existing one is resumed.
const batch = values.batch ?? (values.name ? newBatchId(values.name) : null);
if (!batch) {
  console.error("Name the batch: --name <short-name> --title \"…\" (a new one), or --batch <id> (resume one).");
  process.exit(2);
}
const existing = readManifest(batch);
if (!existing && !values.title) {
  console.error(`A new batch needs a --title (and its --question, and --log with its heading in bench/LOG.md).`);
  process.exit(2);
}
const manifest: BatchManifest = {
  ...(existing ?? { id: batch, kind: "runs" as const, date: batch.slice(0, 10), title: values.title!, question: values.question ?? "" }),
  ...(values.title ? { title: values.title } : {}),
  ...(values.question ? { question: values.question } : {}),
  ...(values.log ? { log: values.log } : {}),
  ...(values.compares ? { compares: values.compares } : {}),
  variants: [...new Set([...(existing?.variants ?? []), ...variants])],
  scenarios: [...new Set([...(existing?.scenarios ?? []), ...scenarios])],
  n: Math.max(existing?.n ?? 0, Number(values.runs)),
  commit: gitHead(),
  startedAt: existing?.startedAt ?? new Date().toISOString(),
};
writeManifest(manifest);
console.log(`batch ${batch}`);

// A scenario without a learner at a variant's tenant just has no such cell.
const { plan, skipped } = batchPlan(
  scenarios.map(loadScenario),
  variants.map((id) => allVariants[id]),
  Number(values.runs),
);
for (const s of skipped) console.log(`skip ${s.scenario} × ${s.variant}: ${s.issue}`);

const MAX_LIMIT_WAITS = 3;

const outcomes = await mapLimit(plan, Number(values.concurrency), async (item): Promise<RunMeta | null> => {
  let meta: RunMeta;
  try {
    meta = await runOne({ ...item, batch, force: values.force });
  } catch (err) {
    // What stops one run before it starts stops only that run: the others are already going.
    console.error(`${runRef(batch, runIdFor(item.scenario, item.variant, item.n))}: did not start: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
  for (let wait = 0; meta.outcome === "usage_limit" && wait < MAX_LIMIT_WAITS; wait++) {
    const at = resetTime(meta.limitText);
    console.log(`${meta.id}: usage limit, retrying at ${at.toLocaleTimeString()}`);
    await new Promise((r) => setTimeout(r, Math.max(0, at.getTime() - Date.now())));
    meta = await runOne({ ...item, batch, force: true });
  }
  console.log(`${meta.id}: ${meta.outcome} (${meta.turns} turns, US$${(meta.totals.tutorCostUsd + meta.totals.studentCostUsd).toFixed(2)})`);
  if (!values["no-eval"]) {
    const e = await evaluateRun(runRef(batch, meta.id), values.force);
    if (e) console.log(`${meta.id}: evaluated${e.error ? ` with error: ${e.error}` : ""}`);
  }
  return meta;
});

const results = outcomes.filter((m): m is RunMeta => m !== null);
const cost = results.reduce((n, m) => n + m.totals.tutorCostUsd + m.totals.studentCostUsd, 0);
console.log(`\n${results.length} runs${results.length < plan.length ? ` (${plan.length - results.length} did not start)` : ""}, US$${cost.toFixed(2)} total`);
for (const m of results) console.log(`  ${m.outcome?.padEnd(18)} ${m.id}`);

// What the batch cost: every run in its folder (a resumed batch keeps its earlier runs), tutor and student.
const all = batchRunIds(batch).map((id) => readJson<RunMeta | null>(join(batchDir(batch), id, "meta.json"), null));
const batchCost = all.reduce((n, m) => n + (m ? m.totals.tutorCostUsd + m.totals.studentCostUsd : 0), 0);
writeManifest({ ...manifest, costUsd: Number(batchCost.toFixed(4)), endedAt: new Date().toISOString() });
