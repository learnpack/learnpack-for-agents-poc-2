// The demo's pre-flight check, before anything starts: the model key for Rigobot, cloudflared, the ports, the registry
// and the database. Each point says ✓ or ✗ and what to do, in Spanish. `gatherFacts` looks at the machine; `preflightItems`
// and `renderPreflight` are pure (tested in test/demo.test.ts). Secrets are only ever checked for presence.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { connect, createServer } from "node:net";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { parseEnv } from "node:util";
import { isImporterEmail, RegistryRepo } from "../src/registry/repo.js";
import { DEMO_PLACES, type TunnelPlan } from "./demo-lib.js";

export interface RegistryFacts {
  exists: boolean;
  git: boolean;
  /** Commits on main made by people or agents (accepted versions), not by an importer. */
  accepted: number;
  /** Proposal branches still in the repository (drafts or ones sent). */
  proposals: number;
}

/** What a rehearsal leaves in the database: the seed makes none of it. */
export interface DatabaseFacts {
  /** false: the file isn't there yet (the next start creates and seeds it). */
  exists: boolean;
  /** false: it is there but couldn't be read. */
  readable: boolean;
  /** Ana's passed evidence on moment 3's quiz or open question: she passes them live. */
  anaPassed: number;
  /** Calls agents made (replayed in "Behind the scenes"). */
  agentCalls: number;
  /** Proposals in the studio, in any state. */
  proposals: number;
}

export interface PreflightFacts {
  /** Rigobot has a model key (RIGOBOT_MODEL_API_KEY or OPENROUTER_API_KEY). */
  modelKey: boolean;
  /** null: not checked (--no-tunnel). */
  cloudflared: boolean | null;
  /** Which tunnel, from TUNNEL_URL and CLOUDFLARE_TUNNEL_TOKEN; null with --no-tunnel. */
  tunnel: TunnelPlan | null;
  /** A healthy LearnPack server already answers: it is reused, and its ports are its own. */
  serverRunning: boolean;
  ports: { port: number; free: boolean }[];
  registry: RegistryFacts;
  database: DatabaseFacts;
}

export interface PreflightItem {
  ok: boolean;
  text: string;
  /** Nothing can start until it's fixed. */
  blocking?: boolean;
}

export function preflightItems(f: PreflightFacts): PreflightItem[] {
  const items: PreflightItem[] = [];
  items.push(
    f.modelKey
      ? { ok: true, text: "Rigobot has a model key (OPENROUTER_API_KEY or RIGOBOT_MODEL_API_KEY)." }
      : { ok: false, text: "Rigobot has no model key: OPENROUTER_API_KEY (or RIGOBOT_MODEL_API_KEY) is missing in .env. It will say it isn't configured (the rest works). Add it and run this again." },
  );
  if (f.cloudflared !== null) {
    items.push(
      f.cloudflared
        ? { ok: true, text: "cloudflared is installed." }
        : { ok: false, text: "cloudflared not found: without it claude.ai can't reach the server. Install it (on Windows: winget install --id Cloudflare.cloudflared) or run with --no-tunnel." },
    );
  }
  const t = f.tunnel;
  if (t?.kind === "quick") items.push({ ok: true, text: "Quick tunnel: the URL changes every time (for a fixed one, set TUNNEL_URL and CLOUDFLARE_TUNNEL_TOKEN in .env)." });
  else if (t?.kind === "named") {
    items.push({ ok: true, text: t.token ? `Fixed tunnel: ${t.url} (opened with the token in .env, unless it is already open).` : `Fixed tunnel: ${t.url}, with no token in .env: it must be opened separately (cloudflared tunnel run).` });
  } else if (t?.kind === "invalid") items.push({ ok: false, text: `The fixed tunnel is misconfigured: ${t.problem}. Without a tunnel, claude.ai can't reach the server; the web works as usual.` });
  if (f.serverRunning) items.push({ ok: true, text: "A healthy LearnPack server is already running: it will be reused." });
  else {
    const busy = f.ports.filter((p) => !p.free).map((p) => p.port);
    items.push(
      busy.length
        ? { ok: false, blocking: true, text: `${busy.length > 1 ? "Ports" : "Port"} ${busy.join(" and ")} ${busy.length > 1 ? "are" : "is"} in use by another program. Close it (or change PORT / HTTPS_PORT) and run this again.` }
        : { ok: true, text: `Ports ${f.ports.map((p) => p.port).join(" and ")} are free.` },
    );
  }
  const r = f.registry;
  if (!r.exists) items.push({ ok: true, text: "The content registry will be built on start (about a minute)." });
  else if (!r.git) items.push({ ok: false, text: "The registry has no git: accepting proposals in the studio will fail. Run with --reset." });
  else if (r.accepted || r.proposals) {
    const parts = [r.accepted ? `${r.accepted} ${r.accepted === 1 ? "accepted version" : "accepted versions"}` : null, r.proposals ? `${r.proposals} ${r.proposals === 1 ? "proposal" : "proposals"}` : null].filter(Boolean);
    items.push({ ok: false, text: `The registry has ${parts.join(" and ")} from a rehearsal: run with --reset to start clean.` });
  } else items.push({ ok: true, text: "The registry has git and is as the importer left it (no rehearsals)." });
  const d = f.database;
  if (!d.exists) items.push({ ok: true, text: "The database will be created on start, with the learners at their starting point." });
  else if (!d.readable) items.push({ ok: false, text: "Couldn't read the database to see whether it comes from a rehearsal. If in doubt, run with --reset." });
  else if (d.anaPassed || d.agentCalls || d.proposals) {
    const parts = [
      d.anaPassed ? "Ana already passed the quiz" : null,
      d.agentCalls ? `${d.agentCalls} agent ${d.agentCalls === 1 ? "call" : "calls"} in «Behind the scenes»` : null,
      d.proposals ? `${d.proposals} ${d.proposals === 1 ? "proposal" : "proposals"} in the studio` : null,
    ].filter(Boolean);
    items.push({ ok: false, text: `The database has progress from a rehearsal (${parts.join(" · ")}): run with --reset to start clean.` });
  } else items.push({ ok: true, text: "The database is at its starting point (Ana hasn't passed the quiz yet)." });
  return items;
}

/** The ✗ lines, to repeat at the top of the guide: the check scrolls away under the build's output. */
export function preflightWarnings(items: PreflightItem[]): string[] {
  return items.filter((i) => !i.ok).map((i) => i.text);
}

export function renderPreflight(items: PreflightItem[]): string {
  return ["Pre-flight check", ...items.map((i) => `  ${i.ok ? "✓" : "✗"} ${i.text}`)].join("\n");
}

// The machine ------------------------------------------------------------------------------------------------

/** The keys Rigobot takes its model from (rigobot/settings.ts): LiteLLM's, or OpenRouter's. */
const MODEL_KEYS = ["RIGOBOT_MODEL_API_KEY", "OPENROUTER_API_KEY"] as const;

/** Whether Rigobot has a model key, in the environment or in .env. A value is never returned or printed. */
export function hasModelKey(envFile: string, env: NodeJS.ProcessEnv = process.env): boolean {
  if (MODEL_KEYS.some((k) => env[k]?.trim())) return true;
  if (!existsSync(envFile)) return false;
  try {
    const file = parseEnv(readFileSync(envFile, "utf-8"));
    return MODEL_KEYS.some((k) => file[k]?.trim());
  } catch {
    return false;
  }
}

export function cloudflaredInstalled(): boolean {
  try {
    return spawnSync("cloudflared", ["--version"], { stdio: "ignore", windowsHide: true, timeout: 10_000 }).status === 0;
  } catch {
    return false;
  }
}

/**
 * Whether nothing listens on this port. Binding alone isn't proof on Windows: a probe on 127.0.0.1 or :: binds next to
 * a server on 0.0.0.0 or ::1. So first, does anything answer on either loopback; then, can every address the server
 * uses (the web on 127.0.0.1, the HTTPS origin on all) be bound.
 */
export async function portFree(port: number): Promise<boolean> {
  for (const host of ["127.0.0.1", "::1"]) if (await answers(host, port)) return false;
  for (const host of ["127.0.0.1", "0.0.0.0", "::1", undefined]) if (!(await canBind(host, port))) return false;
  return true;
}

function answers(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ host, port });
    const done = (yes: boolean) => {
      socket.destroy();
      resolve(yes);
    };
    socket.setTimeout(1000, () => done(false));
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
  });
}

function canBind(host: string | undefined, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = createServer();
    // Only "in use" (or not allowed) means taken: a machine without IPv6 can't bind ::1 at all, and that's no server.
    probe.once("error", (err: NodeJS.ErrnoException) => resolve(err.code !== "EADDRINUSE" && err.code !== "EACCES"));
    probe.listen(port, host, () => probe.close(() => resolve(true)));
  });
}

export function registryFacts(path: string): RegistryFacts {
  const exists = existsSync(join(path, "registry.yaml"));
  const git = exists && existsSync(join(path, ".git"));
  if (!git || !RegistryRepo.available()) return { exists, git, accepted: 0, proposals: 0 };
  try {
    const repo = new RegistryRepo(path);
    return {
      exists,
      git,
      accepted: repo.log().filter((c) => !isImporterEmail(c.email)).length,
      proposals: repo.branches().filter((b) => b.startsWith("proposal/")).length,
    };
  } catch {
    return { exists, git: false, accepted: 0, proposals: 0 };
  }
}

/** What a rehearsal left in the database, read without writing (a running server may hold it). */
export function databaseFacts(path: string): DatabaseFacts {
  const none = { anaPassed: 0, agentCalls: 0, proposals: 0 };
  if (path === ":memory:" || !existsSync(path)) return { exists: false, readable: true, ...none };
  let db: DatabaseSync | null = null;
  try {
    db = new DatabaseSync(path, { readOnly: true });
    const count = (sql: string, ...params: string[]) => Number((db!.prepare(sql).get(...params) as { n: number }).n);
    const { fourGeeks, quiz, open } = DEMO_PLACES;
    return {
      exists: true,
      readable: true,
      anaPassed: count(
        "SELECT COUNT(*) AS n FROM evidence WHERE learner_id = ? AND program_slug = ? AND unit_slug IN (?, ?) AND passed = 1",
        fourGeeks.learner,
        fourGeeks.program,
        quiz.unit,
        open.unit,
      ),
      agentCalls: count("SELECT COUNT(*) AS n FROM agent_actions"),
      proposals: count("SELECT COUNT(*) AS n FROM content_proposals"),
    };
  } catch {
    return { exists: true, readable: false, ...none };
  } finally {
    db?.close();
  }
}
