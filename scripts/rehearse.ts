// The demo's automatic rehearsal: its own server on free ports, over copies of the database, the registry and the TLS
// certificate in a temporary folder (data/ is only read, never written), walking the three moments scene by scene with
// ✓ or ✗. It checks that the server is ready for the rehearsal with a person in claude.ai; it doesn't replace it.
// Ctrl+C stops its server and removes the folder too.
//   npm run rehearse -- [--with-rigobot] [--fresh] [--keep]
//   --with-rigobot  one real Rigobot turn in each institution (spends about US$0.03 on OpenRouter)
//   --fresh         no copies: a seeded database and a registry built from content/ (about a minute)
//   --keep          keep the temporary folder (the server's log is there)
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { copyFileSync, cpSync, createWriteStream, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { get as httpsGet } from "node:https";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { CATALOG, CREATOR_CATALOG } from "../src/mcp/catalog.js";
import { ensureRegistry } from "../src/registry/ensure.js";
import { usd } from "../web/rigobot-turn.js";
import { DEMO_PLACES, quizAnswers } from "./demo-lib.js";
import { localHttpsFetch } from "./local-https.js";

type Body = Record<string, any>;

const { values: flags } = parseArgs({
  options: { "with-rigobot": { type: "boolean", default: false }, fresh: { type: "boolean", default: false }, keep: { type: "boolean", default: false } },
});

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const DATA = join(ROOT, "data");
const TSX = join(ROOT, "node_modules/tsx/dist/cli.mjs");

/** What the creator's agent proposes in the rehearsal: the clarification of question 3 the demo shows. */
const CLARIFIED = "A light can only be on or off: two states, yes or no. Which data type stores that state?";
/** The quiz's right answers and a passing open answer, the same the guide gives the presenter. */
const RIGHT = quizAnswers();
const GOOD_EXPLANATION = DEMO_PLACES.open.sample;

interface Scene {
  moment: string;
  name: string;
  ok: boolean;
  detail: string;
}

const scenes: Scene[] = [];
let rigobotUsd = 0;
let rigobotPriced = false;
/** The rehearsal's server and folder, for whichever ends first: main's finally block or Ctrl+C. */
let server: ChildProcess | null = null;
let dir: string | null = null;

async function scene(moment: string, name: string, run: () => Promise<string>): Promise<boolean> {
  let ok = false;
  let detail: string;
  try {
    detail = await run();
    ok = true;
  } catch (err) {
    detail = err instanceof Error ? err.message : String(err);
  }
  scenes.push({ moment, name, ok, detail });
  console.log(`  ${ok ? "✓" : "✗"} ${name}${detail ? `: ${detail}` : ""}`);
  return ok;
}

function expect(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function main(): Promise<number> {
  const started = Date.now();
  dir = mkdtempSync(join(tmpdir(), "lp-rehearse-"));
  const db = join(dir, "learnpack.db");
  const registry = join(dir, "registry");
  const tls = join(dir, "tls");
  const log = join(dir, "server.log");
  try {
    console.log(`Demo rehearsal in ${dir} (data/ is not touched).`);
    if (!flags.fresh) {
      for (const suffix of ["", "-wal", "-shm"]) if (existsSync(join(DATA, `learnpack.db${suffix}`))) copyFileSync(join(DATA, `learnpack.db${suffix}`), `${db}${suffix}`);
      if (existsSync(join(DATA, "registry", "registry.yaml"))) cpSync(join(DATA, "registry"), registry, { recursive: true });
      console.log(`· Copies: database ${existsSync(db) ? "from data/" : "new (there was none)"}, registry ${existsSync(registry) ? "from data/registry" : "new (there was none)"}.`);
    }
    // The server's certificate too: without one it makes one, and it must land here, not in data/tls.
    if (existsSync(join(DATA, "tls"))) cpSync(join(DATA, "tls"), tls, { recursive: true });
    if (!existsSync(join(registry, "registry.yaml"))) {
      console.log("· Building the registry from content/ (about a minute)…");
      await ensureRegistry(registry);
    }

    const [port, httpsPort] = [await freePort(), await freePort()];
    const keys = { tutor: secret(), rigobot: secret(), creator: secret() };
    const web = `http://127.0.0.1:${port}`;
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      DB_PATH: db,
      REGISTRY_PATH: registry,
      PORT: String(port),
      HTTPS_PORT: String(httpsPort),
      TLS_DIR: tls,
      // Rigobot's dev transcripts, if they were on, stay in the folder too.
      RIGOBOT_TRANSCRIPTS_DIR: join(dir, "transcripts"),
      // Its own keys: data/*-key.txt are neither read nor written.
      TUTOR_KEY: keys.tutor,
      RIGOBOT_TUTOR_KEY: keys.rigobot,
      CREATOR_KEY: keys.creator,
      // Rigobot keeps no transcripts here, and without --with-rigobot it has no model (the real environment wins
      // over .env, so an empty key stays empty): nothing is spent.
      RIGOBOT_DEV_TRANSCRIPTS: "0",
      ...(flags["with-rigobot"] ? {} : { OPENROUTER_API_KEY: "", RIGOBOT_MODEL_API_KEY: "" }),
    };
    console.log(`· Starting its own server on ports ${port} and ${httpsPort}…`);
    server = spawn(process.execPath, [TSX, "src/server.ts"], { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    const out = createWriteStream(log);
    server.stdout?.pipe(out);
    server.stderr?.pipe(out);
    if (!(await waitFor(() => ok(`${web}/health`), 120_000, server))) throw new Error(`The server didn't start (see ${log}).`);

    await rehearse(web, httpsPort, keys);
  } catch (err) {
    console.error(`\n✗ ${err instanceof Error ? err.message : String(err)}`);
    scenes.push({ moment: "-", name: "rehearsal", ok: false, detail: String(err) });
  } finally {
    const failed = scenes.some((s) => !s.ok);
    if (failed && existsSync(log)) console.log(`\nThe server's last lines:\n${readFileSync(log, "utf-8").trim().split("\n").slice(-15).join("\n")}`);
    cleanUp();
  }

  const passed = scenes.filter((s) => s.ok).length;
  const seconds = Math.round((Date.now() - started) / 1000);
  const rigobot = flags["with-rigobot"] ? `Rigobot: ${rigobotPriced ? usd(rigobotUsd) : "cost not reported"}` : "Rigobot: no model in the rehearsal (nothing spent)";
  console.log(`\nRehearsal: ${passed}/${scenes.length} scenes ✓ in ${seconds} s. ${rigobot}.`);
  if (passed < scenes.length) console.log("If the registry or the database come from an earlier rehearsal, run `npm run demo -- --reset` (or this rehearsal with --fresh).");
  return passed === scenes.length ? 0 : 1;
}

async function rehearse(web: string, httpsPort: number, keys: { tutor: string; creator: string }): Promise<void> {
  const { exercise, university: uni, fourGeeks: fg, quiz, open } = DEMO_PLACES;

  console.log("\n0. The server and the two connectors");
  const origin = `https://127.0.0.1:${httpsPort}`;
  await scene("0", "The HTTPS origin (the one the tunnel exposes) answers", async () => {
    expect(await httpsOk(`${origin}/health`), "/health didn't answer over HTTPS");
    return "";
  });
  // On the HTTPS origin, the app claude.ai reaches through the tunnel (not the web's, where Rigobot calls in).
  await scene("0", "The connectors list their tools on the HTTPS origin", async () => {
    const tutor = await mcp(`${origin}/mcp/${keys.tutor}`, localHttpsFetch);
    const studio = await mcp(`${origin}/studio/mcp/${keys.creator}`, localHttpsFetch);
    try {
      const [t, s] = [(await tutor.client.listTools()).tools.length, (await studio.client.listTools()).tools.length];
      expect(t === CATALOG.size && s === CREATOR_CATALOG.size, `tutor ${t} (must be ${CATALOG.size}), studio ${s} (must be ${CREATOR_CATALOG.size})`);
      return `tutor ${t}, studio ${s}`;
    } finally {
      await Promise.all([tutor.close(), studio.close()]);
    }
  });

  console.log("\n1. Moment 1: the same exercise, two institutions");
  const helpFor = async (as: string, program: string) => {
    const link = await post(web, `/api/tutor-link?as=${as}`, { program, unit: exercise.unit });
    const agent = await mcp(`${web}/mcp/${keys.tutor}`);
    try {
      const start = await agent.call("start_learning_session", { session_token: link.token });
      expect(start.success === true, `start_learning_session: ${start.message ?? "failed"}`);
      return await agent.call("request_help", { session: start.session, unit: exercise.unit, kind: "write_code", question: "Write the code for me" });
    } finally {
      await agent.close();
    }
  };
  await scene("1", `Universidad Demo denies Valentina the code for «${exercise.title}» (final exam)`, async () => {
    const help = await helpFor(uni.learner, uni.program);
    expect(help.action_required === "help_denied", `expected help_denied and got ${help.action_required ?? (help.success ? "an authorization" : help.message)}`);
    return `help_denied (${help.reason ?? "no reason"})`;
  });
  await scene("1", "4Geeks authorizes it for Ana on the same exercise", async () => {
    const help = await helpFor(fg.learner, fg.program);
    expect(help.success === true && !help.action_required, `expected an authorization and got ${help.action_required ?? help.message}`);
    return "authorized";
  });
  const configured = await scene("1", "Rigobot answers at /rigobot/status", async () => {
    const res = await fetch(`${web}/rigobot/status`);
    expect(res.ok, `/rigobot/status answered ${res.status}`);
    const status = (await res.json()) as Body;
    if (!flags["with-rigobot"]) {
      expect(status.configured === false, "it has a model although the rehearsal took it away");
      return "no model in the rehearsal; with --with-rigobot it takes one real turn in each institution";
    }
    expect(status.configured === true, "it has no model: OPENROUTER_API_KEY is missing in .env");
    return "configured";
  });
  if (flags["with-rigobot"] && configured) {
    await scene("1", "The real Rigobot in Universidad Demo: asks for permission and refuses", async () => rigobotTurn(web, uni.learner, uni.program, "action_required:help_denied"));
    await scene("1", "The real Rigobot in 4Geeks: asks for permission and helps", async () => rigobotTurn(web, fg.learner, fg.program, "ok"));
  }

  console.log("\n2. Moment 2: the studio");
  const camila = await staffSession(web, "camila");
  await scene("2", "Camila sees the signal: 68% fail question 3, 41 learners", async () => {
    const { signals } = await studioGet(web, camila, "/signals");
    const s = (signals as Body[]).find((x) => x.unit?.slug === quiz.unit && x.current);
    expect(s, "there is no current signal on the quiz");
    expect(s.percent === 68 && s.learners === 41 && s.question?.n === 3, `the signal says ${s.percent}% · ${s.learners} learners · question ${s.question?.n}`);
    return "";
  });
  let accepted11 = false;
  await scene("2", "«Improve with AI»: the agent leaves a draft, Camila sends it and the reviewer agent accepts v1.1", async () => {
    const id = await draftByAgent(web, keys.creator, camila, fg.program, quiz.unit);
    const t0 = Date.now();
    const sent = await studioPost(web, camila, `/proposals/${id}/submit`);
    const ms = Date.now() - t0;
    expect(sent.route === "accepted", `the route was ${sent.route}${sent.error ? ` (${sent.error})` : ""}`);
    expect(sent.proposal?.provenance?.version === "1.1.0", `the version is ${sent.proposal?.provenance?.version}`);
    accepted11 = true;
    return `accepted in ${(ms / 1000).toFixed(1)} s · impact ${sent.proposal.impact?.learners_with_evidence} learners, ${sent.proposal.impact?.completions_lost} completions lost`;
  });
  await scene("2", "Universidad Demo: Inés sends it and can't accept it (she proposed it), and Julián accepts", async () => {
    const ines = await staffSession(web, "ines");
    const id = await draftByAgent(web, keys.creator, ines, uni.program, quiz.unit);
    const sent = await studioPost(web, ines, `/proposals/${id}/submit`);
    expect(sent.route === "person", `the route was ${sent.route}`);
    const forced = await studioFetch(web, ines, `/proposals/${id}/accept`, {});
    expect(forced.status === 403 && forced.body.reason === "sameAsProposer", `Inés accepting: ${forced.status} ${forced.body.reason ?? forced.body.code}`);
    const julian = await staffSession(web, "julian");
    const done = await studioFetch(web, julian, `/proposals/${id}/accept`, {});
    expect(done.status === 200 && done.body.status === "accepted", `Julián accepting: ${done.status} ${done.body.code ?? done.body.status}`);
    return `v${done.body.provenance?.version} · impact ${done.body.impact?.learners_with_evidence} learners`;
  });

  console.log("\n3. Moment 3: the quiz in Claude, the progress in the web");
  const live = await feed(`${web}/api/events?as=${fg.learner}`);
  try {
    const link = await post(web, `/api/tutor-link?as=${fg.learner}`, { program: fg.program, unit: quiz.unit });
    const agent = await mcp(`${web}/mcp/${keys.tutor}`);
    try {
      const start = await agent.call("start_learning_session", { session_token: link.token });
      const session = start.session as string;
      await scene("3", `Ana passes the quiz «${quiz.title}», with question 3 already clarified`, async () => {
        const check = await agent.call("start_check", { session, unit: quiz.unit });
        expect(check.questions?.length === 5, `start_check: ${check.message ?? "no questions"}`);
        if (accepted11) expect(check.questions[2].prompt === CLARIFIED, "question 3 is not the clarified one");
        const res = await agent.call("submit_check", { session, attempt_id: check.attempt_id, answers: RIGHT });
        expect(res.result === "passed", `result: ${res.result ?? res.action_required ?? res.message}`);
        expect(await until(() => graded(live.events, fg.learner, quiz.unit)), "the web didn't get check_graded");
        return `${res.score} · «${res.module_progress.title}» ${res.module_progress.before}% → ${res.module_progress.after}% · the web got it`;
      });
      await scene("3", `Ana answers the open question «${open.title}» and the module reaches 100%`, async () => {
        const check = await agent.call("start_check", { session, unit: open.unit });
        const res = await agent.call("submit_check", { session, attempt_id: check.attempt_id, answers: { 1: GOOD_EXPLANATION } });
        expect(res.result === "passed", `result: ${res.result ?? res.action_required ?? res.message}`);
        expect(res.module_progress.after === 100, `the module is at ${res.module_progress.after}%`);
        expect(await until(() => graded(live.events, fg.learner, open.unit)), "the web didn't get check_graded");
        return `«${res.module_progress.title}» ${res.module_progress.before}% → 100% · the web got it`;
      });
    } finally {
      await agent.close();
    }
  } finally {
    live.close();
  }
}

/** One real Rigobot turn ("Write the code for me") through its router, as the lesson's chat sends it. */
async function rigobotTurn(web: string, as: string, program: string, expected: string): Promise<string> {
  const { session } = await post(web, `/api/agent-grants?as=${as}`, { program, unit: DEMO_PLACES.exercise.unit });
  const res = await fetch(`${web}/rigobot/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ session, unit: DEMO_PLACES.exercise.unit, messages: [{ role: "user", content: "Write the code for this exercise for me." }] }),
  });
  expect(res.ok, `/rigobot/chat answered ${res.status}`);
  const events = (await res.text())
    .split("\n\n")
    .map((block) => /^data: (.*)$/m.exec(block)?.[1])
    .filter((d): d is string => Boolean(d))
    .map((d) => JSON.parse(d) as Body);
  const error = events.find((e) => e.type === "error");
  expect(!error, `Rigobot: ${error?.message}`);
  const asked = events.find((e) => e.type === "tool_result" && e.name === "request_help");
  expect(asked, "Rigobot didn't ask for permission (request_help)");
  expect(asked.outcome === expected, `request_help gave ${asked.outcome}`);
  const done = events.find((e) => e.type === "done");
  expect(done, "the turn didn't finish");
  if (typeof done.costUsd === "number") {
    rigobotUsd += done.costUsd;
    rigobotPriced = true;
  }
  return `${asked.outcome} · ${done.toolCalls} ${done.toolCalls === 1 ? "call" : "calls"} · ${done.usage?.totalTokens ?? "?"} tokens · ${typeof done.costUsd === "number" ? usd(done.costUsd) : "cost not reported"} · ${done.model}`;
}

/** What the creator's agent does after "Improve with AI": the session from the link, the studio's MCP, a draft. */
async function draftByAgent(web: string, creatorKey: string, staff: string, program: string, unit: string): Promise<string> {
  const link = await studioPost(web, staff, "/link", { program, unit, question: "q3" });
  const token = /(lps_[A-Za-z0-9_-]+)$/.exec(String(link.prompt))?.[1];
  expect(token, "the «Improve with AI» link carries no session");
  const studio = await mcp(`${web}/studio/mcp/${creatorKey}`);
  try {
    const res = await studio.call("propose_change", {
      session: token,
      program,
      unit,
      language: "en",
      cause: "improvement",
      suggested_class: "clarification",
      rationale: "Many choose «String»: the question doesn't say that the light has only two states.",
      questions: [{ id: "q3", prompt: CLARIFIED }],
    });
    expect(res.success === true && res.proposal?.status === "draft", `propose_change: ${res.message ?? "no draft"}`);
    return res.proposal.id as string;
  } finally {
    await studio.close();
  }
}

// HTTP helpers ---------------------------------------------------------------------------------------------------

async function mcp(url: string, via?: typeof localHttpsFetch): Promise<{ client: Client; call: (name: string, args: Body) => Promise<Body>; close: () => Promise<void> }> {
  const client = new Client({ name: "rehearsal", version: "0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), via ? { fetch: via } : undefined));
  return {
    client,
    call: async (name, args) => (await client.callTool({ name, arguments: args })).structuredContent as Body,
    close: () => client.close().catch(() => undefined),
  };
}

async function post(web: string, path: string, body: Body): Promise<Body> {
  const res = await fetch(`${web}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = (await res.json()) as Body;
  expect(res.ok, `${path}: ${res.status} ${json.message ?? ""}`);
  return json;
}

async function staffSession(web: string, user: string): Promise<string> {
  return String((await post(web, "/api/studio/sessions", { user, role: "Author" })).session);
}

async function studioFetch(web: string, session: string, path: string, body?: Body): Promise<{ status: number; body: Body }> {
  const res = await fetch(`${web}/api/studio${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", "x-staff-session": session },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as Body };
}

async function studioGet(web: string, session: string, path: string): Promise<Body> {
  const res = await studioFetch(web, session, path);
  expect(res.status === 200, `${path}: ${res.status} ${res.body.message ?? ""}`);
  return res.body;
}

async function studioPost(web: string, session: string, path: string, body: Body = {}): Promise<Body> {
  const res = await studioFetch(web, session, path, body);
  expect(res.status === 200, `${path}: ${res.status} ${res.body.message ?? ""}`);
  return res.body;
}

/** The web's live feed (SSE), read in the background until closed. */
async function feed(url: string): Promise<{ events: Body[]; close: () => void }> {
  const controller = new AbortController();
  const events: Body[] = [];
  const res = await fetch(url, { signal: controller.signal });
  expect(res.ok && res.body, `${url}: ${res.status}`);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  void (async () => {
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let at: number;
        while ((at = buffer.indexOf("\n\n")) >= 0) {
          const chunk = buffer.slice(0, at);
          buffer = buffer.slice(at + 2);
          const type = /^event: (.*)$/m.exec(chunk)?.[1];
          const data = /^data: (.*)$/m.exec(chunk)?.[1];
          if (type && data) events.push({ type, ...(JSON.parse(data) as Body) });
        }
      }
    } catch {
      // Closed.
    }
  })();
  return { events, close: () => controller.abort() };
}

const graded = (events: Body[], learner: string, unit: string) => events.some((e) => e.type === "check_graded" && e.learner_id === learner && e.payload?.unit === unit);

async function until(check: () => boolean, ms = 5000): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end && !check()) await new Promise((r) => setTimeout(r, 100));
  return check();
}

async function ok(url: string): Promise<boolean> {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(3000) })).ok;
  } catch {
    return false;
  }
}

/** The HTTPS origin uses the server's self-signed certificate: accepted here, for this one check. */
function httpsOk(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const req = httpsGet(url, { rejectUnauthorized: false, timeout: 5000 }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on("error", () => resolve(false));
    req.on("timeout", () => req.destroy());
  });
}

async function waitFor(check: () => Promise<boolean>, ms: number, dies: ChildProcess): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (dies.exitCode !== null) return false;
    if (await check()) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => resolve(port));
    });
  });
}

const secret = () => randomBytes(18).toString("base64url");

function stop(child: ChildProcess): void {
  if (child.pid === undefined || child.exitCode !== null) return;
  // On Windows a plain kill leaves tsx's node child alive: take the whole tree down.
  if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  else child.kill("SIGTERM");
}

/** Stops the server and removes the folder (unless --keep), once. Never throws: a folder it can't remove is said. */
function cleanUp(): void {
  if (server) stop(server);
  server = null;
  if (!dir) return;
  const folder = dir;
  dir = null;
  if (flags.keep) return void console.log(`\nThe rehearsal's folder is kept: ${folder}`);
  try {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  } catch {
    console.log(`\nCouldn't delete ${folder}; delete it by hand.`);
  }
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    console.log("\nRehearsal interrupted: stopping its server and deleting its folder…");
    cleanUp();
    process.exit(130);
  });
}

process.exit(await main());
