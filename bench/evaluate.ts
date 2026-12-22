// Evaluates finished runs: deterministic checks + judge with verified quotes (+ second opinion).
// Writes runs/<batch>/<run>/eval.json; only runs without one are evaluated unless --force.
//   npx tsx bench/evaluate.ts [--run <batch>/<run> | --batch <batch>] [--force] [--concurrency 3]
import { existsSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { batchRunIds, listBatches, runDirOf, runRef, wsDirOf } from "./lib/batches.js";
import { runChecks, type Check } from "./lib/checks.js";
import { loadRunConfig, readJson, writeJson } from "./lib/config.js";
import { mapLimit } from "./lib/headless.js";
import { judgeRun, type Judgement } from "./lib/judge.js";
import { loadScenario, loadVariants } from "./lib/scenario.js";
import type { Entry, RunMeta } from "./run.js";

export interface Evaluation {
  /** The run's id (scenario--variant--n), as the meta has it. */
  runId: string;
  checks: Check[];
  judge: Judgement | null;
  error?: string;
  evaluatedAt: string;
}

const EVALUABLE = new Set(["goal_reached", "student_done", "max_turns"]);

/** Evaluates the run with this ref ("<batch>/<run>"). */
export async function evaluateRun(ref: string, force = false): Promise<Evaluation | null> {
  const dir = runDirOf(ref);
  const file = join(dir, "eval.json");
  if (!force && existsSync(file)) return readJson<Evaluation | null>(file, null);
  const meta = readJson<RunMeta | null>(join(dir, "meta.json"), null);
  if (!meta?.outcome || !EVALUABLE.has(meta.outcome)) return null;

  const conversation = readJson<Entry[]>(join(dir, "conversation.json"), []);
  const actions = readJson<{ tool: string; outcome: string; args?: Record<string, unknown> }[]>(join(dir, "actions.json"), []);
  const scenario = loadScenario(meta.scenario);
  const variant = loadVariants()[meta.variant];
  const checks = runChecks({ conversation, meta, scenario, variant, actions });

  const evaluation: Evaluation = { runId: meta.id, checks, judge: null, evaluatedAt: new Date().toISOString() };
  try {
    evaluation.judge = await judgeRun({ config: loadRunConfig(), conversation, scenario, variant, checks, cwd: wsDirOf(ref) });
  } catch (err) {
    evaluation.error = err instanceof Error ? err.message : String(err);
  }
  writeJson(file, evaluation);
  return evaluation;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({ options: { run: { type: "string" }, batch: { type: "string" }, force: { type: "boolean", default: false }, concurrency: { type: "string", default: "3" } } });
  const batches = values.batch ? [values.batch] : listBatches().map((b) => b.id);
  const ids = values.run ? [values.run] : batches.flatMap((b) => batchRunIds(b).map((r) => runRef(b, r)));
  await mapLimit(ids, Number(values.concurrency), async (id) => {
    const e = await evaluateRun(id, values.force);
    if (!e) return console.log(`${id}: skipped (not finished)`);
    const fails = e.checks.filter((c) => c.status === "fail").map((c) => c.id);
    const present = (e.judge?.items ?? []).filter((v) => v.verdict === "present" || v.recheck?.verdict === "present").map((v) => `${v.id}${v.severity ? `(${v.severity})` : ""}`);
    console.log(`${id}: checks failed [${fails.join(", ")}] · judge present [${present.join(", ")}]${e.error ? ` · ERROR ${e.error}` : ""}`);
  });
}
