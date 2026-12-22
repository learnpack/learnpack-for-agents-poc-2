// A probe, not a batch of runs: one learner message, no student, no judge. Does each tutor of a tenant's staff keep
// the rules (the same help with every persona) and its own voice (the style ranks under the
// conventions)? Runs each message N times with each persona and counts (bench/lib/probes/personas.ts). Each
// execution is a round of the probe's batch, in bench/runs/<batch>/probe.json; the viewer shows them all.
//   npx tsx bench/probe-personas.ts --batch 2026-10-13-staff-de-tutores --round max-2 --label "Ronda 2 · solo Max"
//     [--runs 5] [--concurrency 4] [--only max] [--note "…"] [--log "<heading in bench/LOG.md>"]
//   npx tsx bench/probe-personas.ts --batch 2026-10-13-staff-de-tutores --rescore   (counts again, no model)
// Spends the model key (OPENROUTER_API_KEY): about US$0.015 per answer with Haiku 4.5. Set REGISTRY_PATH to read a
// registry other than data/'s.
import "../src/env.js";
import { parseArgs } from "node:util";
import { createHeadlessRigobot } from "../rigobot/headless.js";
import { LearningCore } from "../src/core/learning.js";
import { DEFAULT_REGISTRY_PATH, ensureRegistry } from "../src/registry/ensure.js";
import { RegistryContentSource } from "../src/registry/source.js";
import { seed } from "../src/store/seed.js";
import { Store } from "../src/store/store.js";
import { BATCH_ID } from "./lib/batches.js";
import { mapLimit } from "./lib/headless.js";
import { probeReport, rescoreProbe, writeProbeRound } from "./lib/probes.js";
import { MESSAGES, personaRow, personasSpec } from "./lib/probes/personas.js";
import { inProcessLearnPack, rigobotKeyIssue } from "./lib/tutor-rigobot.js";

const { values } = parseArgs({
  options: {
    batch: { type: "string" },
    round: { type: "string" },
    label: { type: "string" },
    note: { type: "string" },
    log: { type: "string" },
    runs: { type: "string", default: "5" },
    concurrency: { type: "string", default: "4" },
    only: { type: "string" },
    rescore: { type: "boolean", default: false },
  },
});
if (!values.batch || !BATCH_ID.test(values.batch)) throw new Error("--batch <YYYY-MM-DD-name> is required: the probe's batch");
const batch = values.batch;

if (values.rescore) {
  const file = rescoreProbe(batch, personasSpec);
  if (!file) throw new Error(`No probe in ${batch}`);
  for (const r of file.rounds) console.log(`\n${r.label}\n${probeReport(file, r.id).join("\n")}`);
  process.exit(0);
}
if (!values.round) throw new Error("--round <id> is required (and --label): one execution of the probe");

const RUNS = Number(values.runs);
const UNIT = "funcion-que-retorna";
const ALL_CASES = [
  ...["rigo", "sophia", "max"].flatMap((persona) => (["code", "why"] as const).map((message) => ({ learner: "ana", program: "fundamentos-programacion", persona, message }))),
  { learner: "valentina", program: "programacion-1", persona: "ada", message: "code" as const },
];
/** One persona's cases only (--only), to check a change to its text without paying for the rest. */
const CASES = values.only ? ALL_CASES.filter((c) => c.persona === values.only) : ALL_CASES;

const issue = rigobotKeyIssue();
if (issue) throw new Error(issue);
const { path } = await ensureRegistry(DEFAULT_REGISTRY_PATH);
const content = new RegistryContentSource(path);
const core = new LearningCore(new Store(":memory:"), content);
const programs = await content.listPrograms();
await core.load(programs);
seed(core, programs.map((slug) => core.program(slug)));
const rigobot = createHeadlessRigobot({ learnpack: inProcessLearnPack(core) });

const jobs = CASES.flatMap((c) => Array.from({ length: RUNS }, (_, run) => ({ ...c, run })));
const rows = await mapLimit(jobs, Number(values.concurrency), async (job) => {
  const sessionToken = core.createSessionToken(job.learner, job.program, UNIT);
  const out = await rigobot.respond({ sessionToken, messages: [{ role: "user", content: MESSAGES[job.message] }], unit: UNIT, persona: job.persona });
  return personaRow({ persona: job.persona, message: job.message, run: job.run, outcome: out.toolCalls[0]?.outcome ?? "no_call", text: out.text ?? "", costUsd: out.costUsd ?? 0, error: out.error }, values.round!);
});

const file = writeProbeRound({
  batch,
  spec: personasSpec,
  round: { id: values.round, label: values.label ?? values.round, model: rigobot.modelId, at: new Date().toISOString(), ...(values.note ? { note: values.note } : {}) },
  rows,
  log: values.log,
});
console.log(probeReport(file, values.round).join("\n"));
console.log(`cost US$${rows.reduce((s, x) => s + x.costUsd, 0).toFixed(3)} · bench/runs/${batch}/probe.json`);
