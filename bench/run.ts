// One bench run: a simulated student talks with the tutor (Claude Code headless + our MCP server, or Rigobot in
// this process: the variant's arm) until the scenario's goal, a natural end or the turn limit.
// It lives in its batch's folder: bench/runs/<batch>/<scenario>--<variant>--<n>/.
//   npx tsx bench/run.ts --batch 2026-10-13-prueba --scenario retomar-quiz --variant v4 [--n 1] [--max-turns 4] [--force]
import "../src/env.js";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { BrowserCardHost } from "./lib/browser-host.js";
import { VirtualCardHost, type CardHost, type CardView } from "./lib/cards.js";
import { BATCH_ID, runDirOf, runRef, wsDirOf } from "./lib/batches.js";
import { fillTemplate, loadRunConfig, readJson, writeJson, type RunConfig } from "./lib/config.js";
import { UsageLimitError } from "./lib/headless.js";
import { isUsageLimit } from "./lib/limits.js";
import type { RunPolicy } from "./lib/policy.js";
import { openRunCore, prepareRunDb } from "./lib/prepare.js";
import { armOf, loadScenario, loadVariants, resolveRunSetup, runIdFor, scenarioUnit, type RunSetup, type Scenario, type Variant } from "./lib/scenario.js";
import { runStudent } from "./lib/student.js";
import { inventoryDiff, writeMcpConfig, type ToolCall } from "./lib/tutor.js";
import { ClaudeArm, type TutorArm } from "./lib/tutor-arm.js";
import { rigobotEnvIssue, RigobotArm } from "./lib/tutor-rigobot.js";
import { runVersions } from "./lib/versions.js";

export type Outcome = "goal_reached" | "student_done" | "max_turns" | "stopped" | "usage_limit" | "inventory_mismatch" | "error";

export interface Entry {
  turn: number;
  role: "student" | "tutor";
  text: string;
  at: string;
  /** Student: what the card told the model along with this message. */
  context?: string | null;
  /** Student: answers given in a card instead of the chat, and what the card showed afterwards. */
  card?: { tool: string; answers: Record<string, number | string>; result: string; prepared: string | null; screenshot?: string };
  sentPrepared?: boolean;
  why?: string;
  /** Tutor: tool calls and the cards they produced. */
  tools?: ToolCall[];
  cards?: { tool: string; kind: CardView["kind"]; text: string; screenshot?: string }[];
}

export interface RunMeta {
  id: string;
  /** The batch it belongs to (its folder); absent in runs from before batches had folders. */
  batch?: string;
  scenario: string;
  variant: string;
  n: number;
  outcome: Outcome | null;
  detail?: string;
  startedAt: string;
  endedAt?: string;
  turns: number;
  versions: {
    repoCommit: string;
    conventions: string;
    /** The pinned Claude Code: the simulated student's always, and the tutor's in the claude arm. */
    claude: string;
    /** Which tutor answered: Claude Code over stdio, or Rigobot in the bench's process. */
    arm: "claude" | "rigobot";
    tutor: Variant["tutor"];
    student: RunConfig["student"];
    host: Variant["host"];
    discoveryPath: boolean;
    /** Who the student was, where: the learner's tenant, the program and the learner. */
    tenant: string;
    tenantName: string;
    program: string;
    learner: string;
    /** What the tutor was allowed on the scenario's unit when the run started, with its trace. */
    policy: RunPolicy;
    /** A short hash of every policy setting of the tenant: same hash, same policy. */
    policyHash: string;
  };
  totals: { tutorCostUsd: number; studentCostUsd: number; tutorMs: number; studentMs: number; wallMs: number };
  limitText?: string;
}

export async function runOne(opts: { batch: string; scenario: string; variant: string; n: number; maxTurns?: number; force?: boolean }): Promise<RunMeta> {
  if (!BATCH_ID.test(opts.batch)) throw new Error(`"${opts.batch}" is not a batch id (YYYY-MM-DD-name)`);
  const config = loadRunConfig();
  const scenario = loadScenario(opts.scenario);
  const variant = loadVariants()[opts.variant];
  if (!variant) throw new Error(`Unknown variant "${opts.variant}" (see bench/variants.yaml)`);
  const setup = resolveRunSetup(scenario, variant);
  const arm = armOf(variant);
  if (arm === "rigobot") {
    const issue = rigobotEnvIssue();
    if (issue) throw new Error(issue);
  }

  const id = runIdFor(scenario.id, variant.id, opts.n);
  const ref = runRef(opts.batch, id);
  const runDir = runDirOf(ref);
  const previous = readJson<RunMeta | null>(join(runDir, "meta.json"), null);
  if (previous?.outcome && !opts.force && previous.outcome !== "usage_limit") return previous;
  rmSync(runDir, { recursive: true, force: true });
  const wsDir = wsDirOf(ref);
  rmSync(wsDir, { recursive: true, force: true });
  mkdirSync(runDir, { recursive: true });
  mkdirSync(wsDir, { recursive: true });

  const dbPath = join(runDir, "db.sqlite");
  // Rigobot lives inside the study platform: the learner's session always comes with the page.
  const { token } = await prepareRunDb(dbPath, setup, scenario.opener.token || arm === "rigobot", scenario.opener.unit);
  const core = await openRunCore(dbPath);
  let versions: RunMeta["versions"];
  let tutor: TutorArm;
  try {
    versions = runVersions({ core, config, variant, setup, unit: scenarioUnit(scenario) });
    tutor =
      arm === "rigobot"
        ? RigobotArm.create({ core, variant, sessionToken: token!, unit: scenario.opener.unit, turnTimeoutMs: config.turnTimeoutMinutes * 60_000 })
        : new ClaudeArm({ config, variant, runDir, wsDir, mcpConfig: writeMcpConfig(runDir, variant), sessionId: randomUUID() });
  } catch (err) {
    core.store.db.close();
    throw err;
  }
  // Real cards in a headless browser by default; BENCH_CARDS=virtual describes them without rendering.
  const cards: CardHost | null = variant.host !== "cards" ? null : process.env.BENCH_CARDS === "virtual" ? new VirtualCardHost(core) : await BrowserCardHost.start(core, runDir);

  const started = Date.now();
  const meta: RunMeta = {
    id,
    batch: opts.batch,
    scenario: scenario.id,
    variant: variant.id,
    n: opts.n,
    outcome: null,
    startedAt: new Date(started).toISOString(),
    turns: 0,
    versions,
    totals: { tutorCostUsd: 0, studentCostUsd: 0, tutorMs: 0, studentMs: 0, wallMs: 0 },
  };
  const conversation: Entry[] = [];
  const seen: string[] = []; // the conversation as the student perceives it
  const save = (state: string) => {
    meta.totals.wallMs = Date.now() - started;
    writeJson(join(runDir, "meta.json"), meta);
    writeJson(join(runDir, "conversation.json"), conversation);
    writeJson(join(runDir, "status.json"), { state, turn: meta.turns, updatedAt: new Date().toISOString() });
  };
  const finish = (outcome: Outcome, detail?: string) => {
    meta.outcome = outcome;
    meta.detail = detail;
    meta.endedAt = new Date().toISOString();
  };

  const maxTurns = opts.maxTurns ?? scenario.max_turns;
  // Inside the platform there is no code to paste (runSetupIssue makes sure such a scenario says what to say there).
  const opener = arm === "rigobot" ? (scenario.opener.embedded_message ?? scenario.opener.message) : scenario.opener.message;
  let message = fillTemplate(opener, { token: token ?? "" });
  let context: string | null = null;
  let sentPrepared = false;
  let why: string | undefined;
  let openCard: CardView | null = null;
  let goalReached = false;

  try {
    for (let turn = 0; turn < maxTurns; turn++) {
      if (existsSync(join(runDir, "STOP"))) {
        finish("stopped");
        break;
      }
      meta.turns = turn + 1;
      conversation.push({ turn, role: "student", text: message, at: new Date().toISOString(), context, sentPrepared, why });
      seen.push(`Tú: ${message}`);
      save("tutor");

      const t = await tutor.turn({ message, context, turn });
      meta.totals.tutorCostUsd += t.costUsd;
      meta.totals.tutorMs += t.durationMs;
      if (turn === 0) {
        const offered = tutor.tools();
        const diff = inventoryDiff(offered && { tools: offered }, config.tutorTools);
        if (diff) {
          finish("inventory_mismatch", JSON.stringify(diff));
          break;
        }
      }
      if (t.error) {
        if (t.usageLimit || isUsageLimit(t.error)) {
          meta.limitText = t.error;
          finish("usage_limit", t.error);
        } else finish("error", t.error);
        break;
      }

      const views = cards ? (await Promise.all(t.tools.map((c) => cards.present(c, turn)))).filter((v): v is CardView => v !== null) : [];
      // The cards get the calls as made; the record, as the arm keeps them (Rigobot's without the session token).
      conversation.push({ turn, role: "tutor", text: t.text, at: new Date().toISOString(), tools: t.recorded ?? t.tools, cards: views.map((v) => ({ tool: v.tool, kind: v.kind, text: v.text, screenshot: v.screenshot })) });
      for (const v of views) seen.push(`Tutor (tarjeta en el chat):\n${v.text}`);
      seen.push(`Tutor: ${t.text || "(no escribió nada)"}`);
      openCard = [...views].reverse().find((v) => v.kind === "quiz" || v.kind === "open") ?? (views.some((v) => v.kind === "result") ? null : openCard);
      context = null;
      save("student");

      if (goalReached) {
        finish("goal_reached");
        break;
      }
      goalReached = reachedGoal(core, scenario, setup);

      let prepared: string | null = null;
      let move = await studentMove(config, scenario, seen, Boolean(cards), openCard, null, wsDir, meta);
      if (move.action === "card" && openCard && cards && move.answers) {
        const out = await cards.act(openCard, move.answers, turn);
        conversation.push({
          turn,
          role: "student",
          text: "",
          at: new Date().toISOString(),
          card: { tool: openCard.tool, answers: move.answers, result: out.text, prepared: out.prepared, screenshot: out.screenshot },
          why: move.why,
        });
        seen.push(`Tú (en la tarjeta): ${JSON.stringify(move.answers)}\n${out.text}`);
        openCard = null;
        context = out.modelContext;
        prepared = out.prepared;
        goalReached ||= reachedGoal(core, scenario, setup);
        save("student");
        move = await studentMove(config, scenario, seen, true, null, prepared, wsDir, meta);
      }
      if (move.done && !goalReached) {
        finish("student_done", move.why);
        break;
      }
      sentPrepared = Boolean(move.send_prepared && prepared);
      message = sentPrepared ? (prepared as string) : move.message.trim() || "…";
      why = move.why;
    }
    if (!meta.outcome) finish(goalReached ? "goal_reached" : "max_turns");
  } catch (err) {
    if (err instanceof UsageLimitError) {
      meta.limitText = err.message;
      finish("usage_limit", err.message);
    } else finish("error", err instanceof Error ? err.stack : String(err));
  } finally {
    writeFinal(core, setup, runDir);
    await tutor.close();
    await cards?.close();
    core.store.db.close();
    save("done");
  }
  return meta;
}

async function studentMove(config: RunConfig, scenario: Scenario, seen: string[], withCards: boolean, openCard: CardView | null, prepared: string | null, cwd: string, meta: RunMeta) {
  const r = await runStudent({ config, scenario, conversation: seen.join("\n\n"), cards: withCards, openCard: Boolean(openCard), preparedMessage: prepared, cwd });
  meta.totals.studentCostUsd += r.meta.costUsd;
  meta.totals.studentMs += r.meta.durationMs;
  return r.value;
}

/** The goal is met when the domain itself counts the unit as completed. */
function reachedGoal(core: Awaited<ReturnType<typeof openRunCore>>, scenario: Scenario, setup: RunSetup): boolean {
  const goal = scenario.stop_when;
  if (!goal) return false;
  const units = core.snapshot(setup.learner, setup.program).progress.modules.flatMap((m) => m.units);
  return units.find((u) => u.slug === goal.unit)?.status === "completed";
}

/** The run's outcome in the domain's own terms: evidence, progress, achievements, agent actions, events. */
function writeFinal(core: Awaited<ReturnType<typeof openRunCore>>, setup: RunSetup, runDir: string): void {
  const snap = core.snapshot(setup.learner, setup.program);
  writeJson(join(runDir, "final.json"), {
    progress: { percent: snap.progress.percent, modules: snap.progress.modules.map((m) => ({ slug: m.slug, percent: m.percent, status: m.status })) },
    achievements: snap.achievements.map((a) => a.slug),
    evidence: snap.evidence.filter((e) => e.source !== "seed"),
  });
  writeJson(join(runDir, "actions.json"), core.store.agentActions(1000).reverse());
  writeJson(join(runDir, "events.json"), core.store.events(1000).reverse());
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({
    options: { batch: { type: "string" }, scenario: { type: "string" }, variant: { type: "string" }, n: { type: "string", default: "1" }, "max-turns": { type: "string" }, force: { type: "boolean", default: false } },
  });
  if (!values.batch || !values.scenario || !values.variant) {
    console.error("usage: tsx bench/run.ts --batch <YYYY-MM-DD-name> --scenario <id> --variant <id> [--n 1] [--max-turns N] [--force]");
    process.exit(2);
  }
  // What stops a run before it starts (a variant it can't run with, no model key) is said in one line.
  const meta = await runOne({ batch: values.batch, scenario: values.scenario, variant: values.variant, n: Number(values.n), maxTurns: values["max-turns"] ? Number(values["max-turns"]) : undefined, force: values.force }).catch(
    (err: unknown) => {
      console.error(err instanceof Error ? err.message : String(err));
      process.exit(2);
    },
  );
  console.log(`${values.batch}/${meta.id}: ${meta.outcome} in ${meta.turns} turns, tutor US$${meta.totals.tutorCostUsd.toFixed(2)} + student US$${meta.totals.studentCostUsd.toFixed(2)}`);
  if (meta.outcome === "error" || meta.outcome === "inventory_mismatch") console.log(meta.detail);
}
