// Everything the demo needs, with one command: a pre-flight check, build, server, tunnel, both connectors checked
// through the tunnel, Rigobot's status, chat links for the moments, and a guide with every URL ready to copy.
//   npm run demo -- [--reset] [--no-tunnel] [--bench]
//   npm run demo -- --links   only fresh Claude chat links from the server already running (they last 2 h)
// PORT, HTTPS_PORT, DB_PATH and REGISTRY_PATH are honoured (the server inherits them); DEMO_DIR moves the logs, the
// guide and connectors.txt (default data/). TUNNEL_URL (with CLOUDFLARE_TUNNEL_TOKEN to open it), in .env or the
// environment, uses a named tunnel with a fixed URL instead of a quick one.
import "../src/env.js";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { createWriteStream, mkdirSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { creatorKey, tutorKey } from "../src/auth.js";
import { CATALOG, CREATOR_CATALOG } from "../src/mcp/catalog.js";
import { DEFAULT_REGISTRY_PATH, ensureRegistry } from "../src/registry/ensure.js";
import {
  CHAT_LINK_TTL_MS,
  clockTime,
  connectorUrl,
  DEMO_PLACES,
  parseTunnelUrl,
  renderConnectorsFile,
  renderGuide,
  renderLinks,
  studioConnectorUrl,
  tunnelPlan,
  type ChatLinks,
  type GuideInput,
  type TunnelPlan,
} from "./demo-lib.js";
import { localHttpsFetch } from "./local-https.js";
import { cloudflaredInstalled, databaseFacts, hasModelKey, portFree, preflightItems, preflightWarnings, registryFacts, renderPreflight } from "./preflight.js";
import { DEFAULT_DATA_PATHS, resetDemoData, serverAt } from "./reset-lib.js";

const { values: flags } = parseArgs({
  options: {
    reset: { type: "boolean", default: false },
    "no-tunnel": { type: "boolean", default: false },
    bench: { type: "boolean", default: false },
    links: { type: "boolean", default: false },
  },
});

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const OUT = (process.env.DEMO_DIR ?? `${ROOT}data`).replace(/[\\/]+$/, "") + "/";
const TSX = `${ROOT}node_modules/tsx/dist/cli.mjs`;
const PORT = Number(process.env.PORT ?? 3100);
const HTTPS_PORT = Number(process.env.HTTPS_PORT ?? 3443);
const WEB = `http://localhost:${PORT}`;
const HTTPS = `https://localhost:${HTTPS_PORT}`;
/** The same origin for this process's own checks: 127.0.0.1, where the server surely listens. */
const HTTPS_LOCAL = `https://127.0.0.1:${HTTPS_PORT}`;
const BENCH = `http://localhost:${process.env.BENCH_PORT ?? 4174}`;

const children: ChildProcess[] = [];
const say = (text: string) => console.log(`· ${text}`);

async function main(): Promise<void> {
  if (flags.links) return printLinks();
  mkdirSync(OUT, { recursive: true });
  if (flags.reset) {
    say("Resetting the database, the registry and Rigobot's transcripts (the registry takes about a minute)…");
    // Refuses with a clear message while a server is running (it holds the database and the old registry).
    await resetDemoData({ origin: WEB });
    say("Done: the learners and the content are back to their initial state.");
  }

  const reuse = await serverAt(WEB);
  const plan = flags["no-tunnel"] ? null : tunnelPlan(process.env);
  const registry = registryFacts(DEFAULT_REGISTRY_PATH);
  const items = preflightItems({
    modelKey: hasModelKey(`${ROOT}.env`),
    cloudflared: flags["no-tunnel"] ? null : cloudflaredInstalled(),
    tunnel: plan,
    serverRunning: reuse,
    ports: reuse ? [] : await Promise.all([PORT, HTTPS_PORT].map(async (port) => ({ port, free: await portFree(port) }))),
    registry,
    database: databaseFacts(DEFAULT_DATA_PATHS.db),
  });
  console.log(`\n${renderPreflight(items)}\n`);
  if (items.some((i) => i.blocking)) throw new Error("Can't go on: fix what is marked above and run it again.");

  say("Building the chat's cards and the web…");
  const build = spawnSync(process.execPath, [`${ROOT}scripts/build-ui.mjs`], { cwd: ROOT, stdio: "inherit" });
  if (build.status !== 0) throw new Error("The UI build failed.");

  if (reuse) say(`Using the server already running at ${WEB}. Reload the web to get the new build.`);
  else {
    // Built here, not by the server on start: with the 4Geeks slice it takes longer than the server's health wait.
    const started = Date.now();
    say("Preparing the content registry (if it has to be built, it takes about a minute)…");
    const { created } = await ensureRegistry(DEFAULT_REGISTRY_PATH);
    const rehearsed = registry.accepted > 0 || registry.proposals > 0;
    say(
      created
        ? `Registry built in ${Math.round((Date.now() - started) / 1000)} s.`
        : rehearsed
          ? "Registry ready, with what a rehearsal left in it (see the pre-flight check)."
          : "Registry up to date.",
    );
    const server = start("The server", process.execPath, [TSX, "src/server.ts"], `${OUT}demo-server.log`);
    if (!(await waitFor(() => serverAt(WEB), 60_000, server))) {
      throw new Error(`The server didn't start. See ${OUT}demo-server.log (is another program using a port?).`);
    }
    say(`Server ready: ${WEB} (log in ${OUT}demo-server.log).`);
  }

  let tunnel: string | null = null;
  let tunnelProblem: string | undefined;
  if (plan) {
    const result = await openTunnel(plan);
    tunnel = result.url;
    tunnelProblem = result.problem;
  }

  // Both connectors, as claude.ai reaches them: through the tunnel, with the key in the path. Without a tunnel, the
  // same paths on the HTTPS origin the tunnel would expose (not the web's), so a rehearsal checks what claude.ai uses.
  const keys = { tutor: tutorKey(), studio: creatorKey() };
  const origin = tunnel ?? HTTPS_LOCAL;
  const via = tunnel ? fetch : localHttpsFetch;
  say(tunnel ? "Checking both connectors through the tunnel…" : "Checking both connectors on the local HTTPS origin…");
  const checks: GuideInput["checks"] = {
    tutor: { tools: null, expected: CATALOG.size },
    studio: { tools: null, expected: CREATOR_CATALOG.size },
    through: tunnel ? "tunnel" : "local",
  };
  // Through the tunnel the first calls can fail for a while (DNS, the edge warming up): both checks retry.
  const patience = tunnel ? 90_000 : 10_000;
  await waitFor(async () => (checks.tutor.tools = await countTools(connectorUrl(origin, keys.tutor), via)) !== null, patience);
  if (checks.tutor.tools !== null) await waitFor(async () => (checks.studio.tools = await countTools(studioConnectorUrl(origin, keys.studio), via)) !== null, 30_000);

  const rigobot = await rigobotStatus();
  const chats = await chatLinks();

  if (flags.bench) {
    start("The bench viewer", process.execPath, [TSX, "bench/serve.ts"], `${OUT}demo-bench.log`);
    await waitFor(() => healthy(BENCH), 30_000);
  }

  // The whole URLs go to one file and the clipboard; the guide, which may be on screen, shows them masked.
  const connectorsFile = `${OUT}connectors.txt`;
  if (tunnel) writeFileSync(connectorsFile, renderConnectorsFile(tunnel, keys));
  const copied = tunnel ? copy(connectorUrl(tunnel, keys.tutor)) : false;
  const fixed = plan?.kind === "named" && tunnel !== null;
  const guide = renderGuide({ web: WEB, tunnel, tunnelProblem, fixed, keys, connectorsFile, warnings: preflightWarnings(items), checks, rigobot, chats, bench: flags.bench ? BENCH : null, copied });
  writeFileSync(`${OUT}demo.md`, `# Demo\n\n\`\`\`text\n${renderPreflight(items)}\n\n${guide}\n\`\`\`\n`);
  console.log(`\n${guide}\n(This guide is also in ${OUT}demo.md.)\n`);
}

/** `--links`: only fresh chat links, from the server already running; no build, no tunnel, the connectors as they are. */
async function printLinks(): Promise<void> {
  if (!(await serverAt(WEB))) throw new Error(`There is no server at ${WEB}: --links gets links from a demo server that is already running (npm run demo).`);
  console.log(`\n${renderLinks(WEB, await chatLinks())}\n`);
  process.exit(0);
}

/** The two chat links the guide gives, made now: their codes last CHAT_LINK_TTL_MS. */
async function chatLinks(): Promise<ChatLinks> {
  const until = clockTime(new Date(Date.now() + CHAT_LINK_TTL_MS));
  const { university: uni, fourGeeks: fg, exercise, quiz } = DEMO_PLACES;
  return {
    valentinaExam: await chatLink(uni.learner, { program: uni.program, unit: exercise.unit }),
    anaQuiz: await chatLink(fg.learner, { program: fg.program, unit: quiz.unit }),
    until,
  };
}

/** A chat link with a session code for this learner and unit (what "Open in Claude" does in the web). */
async function chatLink(as: string, body: { program: string; unit: string }): Promise<string | null> {
  try {
    const res = await fetch(`${WEB}/api/tutor-link?as=${as}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return res.ok ? String(((await res.json()) as { url: unknown }).url) : null;
  } catch {
    return null;
  }
}

async function rigobotStatus(): Promise<{ configured: boolean } | null> {
  try {
    const res = await fetch(`${WEB}/rigobot/status`, { signal: AbortSignal.timeout(5000) });
    return res.ok ? { configured: ((await res.json()) as { configured?: unknown }).configured === true } : null;
  } catch {
    return null;
  }
}

/** A child process whose output goes to a log file; it's stopped with the rest on Ctrl+C. */
function start(label: string, cmd: string, args: string[], log: string): ChildProcess {
  const child = spawn(cmd, args, { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  const out = createWriteStream(log);
  child.stdout?.pipe(out);
  child.stderr?.pipe(out);
  child.on("exit", (code) => {
    if (!stopping && code !== 0) console.error(`\n${label} stopped (code ${code}). See ${log}.`);
  });
  children.push(child);
  return child;
}

type TunnelResult = { url: string | null; problem?: string };

async function openTunnel(plan: TunnelPlan): Promise<TunnelResult> {
  if (plan.kind === "invalid") return { url: null, problem: plan.problem };
  if (plan.kind === "quick") {
    say("Opening a Cloudflare quick tunnel…");
    return runCloudflared(["tunnel", "--url", HTTPS, "--no-tls-verify"], {}, parseTunnelUrl);
  }
  // A named tunnel already open (cloudflared in another window, or a service) is used as it is, and left open.
  if (await tunnelServes(plan.url)) {
    say(`The fixed tunnel is already open: ${plan.url}`);
    return { url: plan.url };
  }
  if (!plan.token) return { url: null, problem: `${plan.url} doesn't reach the server, and there is no CLOUDFLARE_TUNNEL_TOKEN in .env to open the tunnel` };
  say(`Opening the fixed tunnel: ${plan.url}…`);
  // The token goes in the environment, never on the command line, where any process listing would show it. Where the
  // tunnel sends traffic (https://localhost:3443, without verifying the local certificate) is set in Cloudflare.
  return runCloudflared(["tunnel", "run"], { TUNNEL_TOKEN: plan.token }, () => plan.url);
}

/**
 * cloudflared, stopped with the rest on Ctrl+C; done once a connection is registered. Only then is the hostname
 * asked for: an earlier lookup of a quick tunnel's new name gets a "not found" that Windows caches for minutes.
 */
function runCloudflared(args: string[], env: Record<string, string>, urlFrom: (line: string) => string | null): Promise<TunnelResult> {
  const child = spawn("cloudflared", args, { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"], windowsHide: true, env: { ...process.env, ...env } });
  const log = createWriteStream(`${OUT}demo-tunnel.log`);
  child.stdout?.pipe(log);
  children.push(child);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ url: null, problem: `the tunnel wasn't registered within 60 s; see ${OUT}demo-tunnel.log` }), 60_000);
    child.on("error", () => {
      clearTimeout(timer);
      resolve({ url: null, problem: "cloudflared is not installed" });
    });
    let url: string | null = null;
    createInterface({ input: child.stderr! }).on("line", (line) => {
      log.write(`${line}\n`);
      url ??= urlFrom(line);
      if (url && /Registered tunnel connection/.test(line)) {
        clearTimeout(timer);
        resolve({ url });
      }
    });
  });
}

/**
 * Whether the URL reaches this server: a connector path with a wrong key gets the server's own 401. Cloudflare
 * answers something else (530, 502) while no tunnel is connected or the origin is down.
 */
async function tunnelServes(url: string): Promise<boolean> {
  try {
    const res = await fetch(`${url}/mcp/probe`, { method: "POST", signal: AbortSignal.timeout(8000) });
    return res.status === 401;
  } catch {
    return false;
  }
}

/** The same thing claude.ai does first: connect to the connector URL and list the tools. */
async function countTools(url: string, via: typeof localHttpsFetch): Promise<number | null> {
  const client = new Client({ name: "demo-check", version: "0.0.0" });
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL(url), { fetch: via }));
    const { tools } = await client.listTools();
    return tools.length;
  } catch {
    return null;
  } finally {
    await client.close().catch(() => undefined);
  }
}

async function healthy(url: string): Promise<boolean> {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(3000) })).ok;
  } catch {
    return false;
  }
}

async function waitFor(check: () => Promise<boolean>, ms: number, dies?: ChildProcess): Promise<boolean> {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (dies && dies.exitCode !== null) return false;
    if (await check()) return true;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

function copy(text: string): boolean {
  const cmd = process.platform === "win32" ? "clip" : process.platform === "darwin" ? "pbcopy" : null;
  if (!cmd) return false;
  return spawnSync(cmd, { input: text }).status === 0;
}

let stopping = false;
function stopAll(): void {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.pid === undefined || child.exitCode !== null) continue;
    // On Windows a plain kill leaves tsx's node child alive: take the whole tree down.
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    else child.kill("SIGTERM");
  }
}

process.on("SIGINT", () => {
  console.log("\nClosing everything…");
  stopAll();
  process.exit(0);
});
process.on("exit", stopAll);

main().catch((err: Error) => {
  console.error(`\n${err.message}`);
  stopAll();
  process.exit(1);
});
