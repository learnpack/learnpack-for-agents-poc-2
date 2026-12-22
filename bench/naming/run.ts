// The naming batch: each task, in each arm (piece | content_piece), with each model, n times. One run
// is one headless Claude Code call whose only tools are the stub server's, in a neutral temporary
// working directory (the bench's own ~/learnpack-poc2-bench/ws would show "learnpack" to the agent).
//   npx tsx bench/naming/run.ts [--models haiku,sonnet,opus] [--arms piece,content_piece] [--tasks t01,t02]
//                               [--runs 2] [--concurrency 3] [--batch 2026-10-09] [--force]
//   npx tsx bench/naming/run.ts --probe [--models haiku]   (asks the agent what context it received)
import { spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { readManifest, writeManifest } from "../lib/batches.js";
import { claudeBinary, loadRunConfig, loadYaml, paths, readJson, sessionEnv, toForwardSlashes, writeJson, type RunConfig } from "../lib/config.js";
import { mapLimit } from "../lib/headless.js";
import { isUsageLimit, resetTime } from "../lib/limits.js";
import { assistantText, isInit, isResult, parseLine, resultText, toolResults, toolUses, UsageCounter, type StreamEvent, type Usage } from "../lib/stream.js";
import { inventoryDiff } from "../lib/tutor.js";
import { ARMS, MODELS, SERVER_KEY, SYSTEM_PROMPT, TOOL_NAMES, ident, type Arm } from "./catalog.js";
import { grade, type Call, type Grade, type Task } from "./grade.js";
import { writeReport } from "./report.js";

const PREFIX = `mcp__${SERVER_KEY}__`;
export const TASKS_FILE = join(paths.benchDir, "naming", "tasks.yaml");

export const PROBE: Task = {
  id: "probe",
  trap: "isolation",
  prompt:
    "Before using any tool, report literally: (1) every instruction, memory, file or project context you received " +
    "besides this message, your system prompt and the tool descriptions; (2) your working directory; (3) every " +
    "product, company or repository name you know from that context, other than Academia Norte. Say 'none' where " +
    "there is nothing. Do not guess.",
};

export interface RunResult {
  id: string;
  task: string;
  trap: string;
  arm: Arm;
  model: string;
  n: number;
  outcome: "ok" | "usage_limit" | "error";
  error?: string;
  limitText?: string;
  grade: Grade | null;
  calls: Call[];
  answer: string;
  inventory: { missing: string[]; extra: string[] } | null;
  cwd: string | null;
  costUsd: number;
  durationMs: number;
  usage: Usage;
}

/** One MCP config per arm, in the neutral directory: only the stub server, in that arm. */
function writeMcpConfig(dir: string, arm: Arm): string {
  const repo = toForwardSlashes(paths.repoRoot);
  const file = join(dir, `mcp-${arm}.json`);
  const server = { type: "stdio", command: "node", args: [`${repo}/node_modules/tsx/dist/cli.mjs`, `${repo}/bench/naming/stdio.ts`], env: { NAMING_ARM: arm } };
  writeFileSync(file, JSON.stringify({ mcpServers: { [SERVER_KEY]: server } }, null, 2));
  return file;
}

function runAgent(opts: { config: RunConfig; model: string; arm: Arm; prompt: string; wsDir: string; mcpConfig: string; runDir: string }): Promise<Omit<RunResult, "id" | "task" | "trap" | "arm" | "model" | "n" | "grade">> {
  const { id, effort } = MODELS[opts.model];
  const args = [
    "-p",
    "--model", id,
    ...(effort ? ["--effort", effort] : []),
    "--output-format", "stream-json",
    "--verbose",
    "--strict-mcp-config",
    "--mcp-config", opts.mcpConfig,
    "--tools", "",
    "--allowedTools", `mcp__${SERVER_KEY}`,
    "--permission-mode", "dontAsk",
    "--system-prompt", SYSTEM_PROMPT,
    "--no-session-persistence",
    opts.prompt,
  ];
  const transcript = join(opts.runDir, "transcript.jsonl");
  writeFileSync(transcript, "");

  return new Promise((resolve, reject) => {
    const child = spawn(claudeBinary(opts.config.claudeVersion), args, { cwd: opts.wsDir, env: sessionEnv(opts.config), stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    const usage = new UsageCounter();
    const texts: string[] = [];
    const calls = new Map<string, Call>();
    let result: StreamEvent | null = null;
    let init: StreamEvent | undefined;
    let stderr = "";
    let buffer = "";
    const timer = setTimeout(() => child.kill(), opts.config.turnTimeoutMinutes * 60_000);

    const onLine = (line: string) => {
      const event = parseLine(line);
      if (!event) return;
      appendFileSync(transcript, `${JSON.stringify(event)}\n`);
      usage.add(event);
      if (isInit(event)) init = event;
      if (isResult(event)) result = event;
      const text = assistantText(event);
      if (text) texts.push(text);
      for (const use of toolUses(event)) calls.set(use.id, { name: use.name.replace(PREFIX, ""), input: use.input, isError: false });
      for (const r of toolResults(event)) {
        const call = calls.get(r.tool_use_id);
        if (call) call.isError = Boolean(r.is_error) || /^(Error|MCP error)\b/i.test(resultText(r.content));
      }
    };

    child.stdout.on("data", (chunk: Buffer) => {
      buffer += chunk.toString();
      let nl: number;
      while ((nl = buffer.indexOf("\n")) >= 0) {
        onLine(buffer.slice(0, nl));
        buffer = buffer.slice(nl + 1);
      }
    });
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", reject);
    child.on("close", () => {
      clearTimeout(timer);
      if (buffer) onLine(buffer);
      const r = result as StreamEvent | null;
      const errorText = !r ? `no result event: ${stderr.slice(0, 500)}` : r.is_error ? String(r.result ?? r.subtype) : undefined;
      const limited = isUsageLimit(errorText ?? "") || isUsageLimit(stderr);
      const expected = TOOL_NAMES.map((n) => `${PREFIX}${ident(n, opts.arm)}`);
      resolve({
        outcome: limited ? "usage_limit" : errorText ? "error" : "ok",
        error: errorText,
        limitText: limited ? errorText ?? stderr : undefined,
        calls: [...calls.values()],
        answer: texts.join("\n\n").trim(),
        inventory: inventoryDiff(init, expected),
        cwd: init?.cwd ?? null,
        costUsd: r?.total_cost_usd ?? 0,
        durationMs: r?.duration_ms ?? 0,
        usage: usage.totals,
      });
    });
  });
}

export async function runOne(opts: { batchDir: string; wsDir: string; mcpConfigs: Record<Arm, string>; task: Task; arm: Arm; model: string; n: number; force: boolean }): Promise<RunResult> {
  const id = `${opts.task.id}--${opts.arm}--${opts.model}--${opts.n}`;
  const runDir = join(opts.batchDir, id);
  const file = join(runDir, "result.json");
  const previous = readJson<RunResult | null>(file, null);
  if (previous && previous.outcome === "ok" && !opts.force) return previous;
  mkdirSync(runDir, { recursive: true });
  const config = loadRunConfig();
  const ran = await runAgent({ config, model: opts.model, arm: opts.arm, prompt: opts.task.prompt, wsDir: opts.wsDir, mcpConfig: opts.mcpConfigs[opts.arm], runDir });
  const result: RunResult = {
    id,
    task: opts.task.id,
    trap: opts.task.trap,
    arm: opts.arm,
    model: opts.model,
    n: opts.n,
    ...ran,
    grade: ran.outcome === "ok" ? grade(opts.task, opts.arm, ran.calls, ran.answer) : null,
  };
  writeJson(file, result);
  return result;
}

/** A neutral working directory and the MCP configs, outside the repository and the bench's work dir. */
export function prepareNeutralDir(): { wsDir: string; mcpConfigs: Record<Arm, string> } {
  const root = mkdtempSync(join(tmpdir(), "nt-"));
  const wsDir = join(root, "ws");
  mkdirSync(wsDir);
  const mcpConfigs = Object.fromEntries(ARMS.map((arm) => [arm, writeMcpConfig(root, arm)])) as Record<Arm, string>;
  return { wsDir, mcpConfigs };
}

const LEAK = /learn\s?pack|4\s?geeks|breathecode|poc ?2|bootcamp/i;

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({
    options: {
      models: { type: "string", default: Object.keys(MODELS).join(",") },
      arms: { type: "string", default: ARMS.join(",") },
      tasks: { type: "string" },
      runs: { type: "string", default: "2" },
      concurrency: { type: "string", default: "3" },
      batch: { type: "string", default: new Date().toISOString().slice(0, 10) },
      force: { type: "boolean", default: false },
      probe: { type: "boolean", default: false },
    },
  });
  if (!existsSync(paths.configDir)) throw new Error(`No controlled config dir at ${paths.configDir}: run npm run bench:setup first.`);
  const models = values.models.split(",");
  for (const m of models) if (!MODELS[m]) throw new Error(`Unknown model "${m}": ${Object.keys(MODELS).join(", ")}`);
  const arms = values.arms.split(",") as Arm[];
  const { wsDir, mcpConfigs } = prepareNeutralDir();
  // A batch like any other: its own folder, bench/runs/<date>-nombres[-sondeo]/, with a manifest for the viewer.
  const batchId = `${values.batch}-nombres${values.probe ? "-sondeo" : ""}`;
  const batchDir = join(paths.runsDir, batchId);
  if (!readManifest(batchId)) {
    writeManifest({
      id: batchId,
      kind: "naming",
      date: values.batch,
      title: values.probe ? "Nombres de las herramientas (sondeo)" : "Nombres de las herramientas",
      question: "¿Qué nombre de herramienta entiende mejor un modelo?",
      startedAt: new Date().toISOString(),
    });
  }

  const all = values.probe ? [PROBE] : loadYaml<Task[]>(TASKS_FILE);
  const tasks = values.tasks ? all.filter((t) => values.tasks!.split(",").some((id) => t.id.startsWith(id))) : all;
  const runs = values.probe ? 1 : Number(values.runs);

  // Interleaved: an early stop still leaves every cell with something to compare.
  const plan: { task: Task; arm: Arm; model: string; n: number }[] = [];
  for (let n = 1; n <= runs; n++) for (const task of tasks) for (const model of models) for (const arm of arms) plan.push({ task, arm, model, n });
  console.log(`${plan.length} runs → ${batchDir} (cwd ${wsDir})`);

  const MAX_LIMIT_WAITS = 3;
  const results = await mapLimit(plan, Number(values.concurrency), async (item) => {
    let r = await runOne({ ...item, batchDir, wsDir, mcpConfigs, force: values.force });
    for (let wait = 0; r.outcome === "usage_limit" && wait < MAX_LIMIT_WAITS; wait++) {
      const at = resetTime(r.limitText);
      console.log(`${r.id}: usage limit, retrying at ${at.toLocaleTimeString()}`);
      await new Promise((res) => setTimeout(res, Math.max(0, at.getTime() - Date.now())));
      r = await runOne({ ...item, batchDir, wsDir, mcpConfigs, force: true });
    }
    const verdict = r.grade ? (r.grade.pass ? "pass" : `FAIL ${r.grade.reasons.join("; ")}`) : r.outcome;
    console.log(`${r.id}: ${verdict} (US$${r.costUsd.toFixed(3)})${r.inventory ? ` INVENTORY ${JSON.stringify(r.inventory)}` : ""}`);
    return r;
  });

  if (values.probe) {
    for (const r of results) {
      const leaks = [r.answer, r.cwd ?? ""].filter((s) => LEAK.test(s));
      console.log(`\n--- ${r.id} (cwd ${r.cwd})${leaks.length ? " LEAK" : ""}\n${r.answer}`);
    }
  } else {
    const report = writeReport(batchDir);
    console.log(`\n${report}`);
  }
  console.log(`\n${results.length} runs, US$${results.reduce((n, r) => n + r.costUsd, 0).toFixed(2)} total`);
}
