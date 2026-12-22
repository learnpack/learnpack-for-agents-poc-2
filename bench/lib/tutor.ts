import { spawn } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_REGISTRY_PATH } from "../../src/registry/ensure.js";
import { claudeBinary, paths, sessionEnv, toForwardSlashes, type RunConfig } from "./config.js";
import type { Variant } from "./scenario.js";
import { assistantText, isInit, isResult, parseLine, resultText, toolResults, toolUses, UsageCounter, type StreamEvent, type Usage } from "./stream.js";

export interface ToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
  /** The tool result text: our envelope, as JSON. */
  result: string;
  isError: boolean;
}

export interface TutorTurn {
  text: string;
  tools: ToolCall[];
  costUsd: number;
  durationMs: number;
  usage: Usage;
  init?: StreamEvent;
  error?: string;
}

/** The MCP config the tutor starts with: our server over stdio, on this run's database. */
export function writeMcpConfig(runDir: string, variant: Variant): string {
  const repo = toForwardSlashes(paths.repoRoot);
  const env: Record<string, string> = {
    DB_PATH: toForwardSlashes(join(runDir, "db.sqlite")),
    REGISTRY_PATH: toForwardSlashes(DEFAULT_REGISTRY_PATH),
    TUTOR_CONVENTIONS: toForwardSlashes(join(paths.repoRoot, variant.conventions)),
    // What a real host declares on connect: whether it shows our cards.
    CLIENT_UI: variant.host,
  };
  if (!variant.discovery_path) env.DISCOVERY_PATH = "off";
  const file = join(runDir, "mcp.json");
  const server = { type: "stdio", command: "node", args: [`${repo}/node_modules/tsx/dist/cli.mjs`, `${repo}/src/stdio.ts`], env };
  writeFileSync(file, JSON.stringify({ mcpServers: { learnpack: server } }, null, 2));
  return file;
}

/**
 * One tutor turn: the pinned Claude Code, headless, whose only tools are our MCP server's, with a
 * host system prompt standing in for the chat app. Turn 0 creates the session; later turns resume it.
 */
export function runTutorTurn(opts: {
  config: RunConfig;
  variant: Variant;
  runDir: string;
  wsDir: string;
  mcpConfig: string;
  sessionId: string;
  first: boolean;
  message: string;
  turn: number;
}): Promise<TutorTurn> {
  const hostPrompt = readFileSync(join(paths.envDir, `host-${opts.variant.host}.md`), "utf-8");
  const args = [
    "-p",
    "--model", opts.variant.tutor.model,
    "--effort", opts.variant.tutor.effort,
    "--output-format", "stream-json",
    "--verbose",
    "--strict-mcp-config",
    "--mcp-config", opts.mcpConfig,
    "--tools", "",
    "--allowedTools", "mcp__learnpack",
    "--permission-mode", "dontAsk",
    "--system-prompt", hostPrompt,
    ...(opts.first ? ["--session-id", opts.sessionId] : ["--resume", opts.sessionId]),
    opts.message,
  ];
  const transcript = join(opts.runDir, "transcript.jsonl");

  return new Promise((resolve, reject) => {
    const child = spawn(claudeBinary(opts.config.claudeVersion), args, {
      cwd: opts.wsDir,
      env: sessionEnv(opts.config),
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    const usage = new UsageCounter();
    const texts: string[] = [];
    const calls = new Map<string, ToolCall>();
    let result: StreamEvent | null = null;
    let init: StreamEvent | undefined;
    let stderr = "";
    let buffer = "";
    const timer = setTimeout(() => child.kill(), opts.config.turnTimeoutMinutes * 60_000);

    const onLine = (line: string) => {
      const event = parseLine(line);
      if (!event) return;
      appendFileSync(transcript, `${JSON.stringify({ ts: new Date().toISOString(), turn: opts.turn, agent: "tutor", event })}\n`);
      usage.add(event);
      if (isInit(event)) init = event;
      if (isResult(event)) result = event;
      const text = assistantText(event);
      if (text) texts.push(text);
      for (const use of toolUses(event)) calls.set(use.id, { id: use.id, name: use.name, input: use.input, result: "", isError: false });
      for (const r of toolResults(event)) {
        const call = calls.get(r.tool_use_id);
        if (call) {
          call.result = resultText(r.content);
          call.isError = Boolean(r.is_error);
        }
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
      resolve({
        text: texts.join("\n\n").trim(),
        tools: [...calls.values()],
        costUsd: r?.total_cost_usd ?? 0,
        durationMs: r?.duration_ms ?? 0,
        usage: usage.totals,
        init,
        error: !r ? `no result event: ${stderr.slice(0, 500)}` : r.is_error ? String(r.result ?? r.subtype) : undefined,
      });
    });
  });
}

/** What the tutor may use: exactly our tools. Anything else would contaminate the comparison. */
export function inventoryDiff(init: { tools?: string[] } | undefined, expected: string[]): { missing: string[]; extra: string[] } | null {
  if (!init) return { missing: expected, extra: [] };
  const have = new Set<string>(init.tools ?? []);
  const want = new Set(expected);
  const missing = expected.filter((t) => !have.has(t));
  const extra = [...have].filter((t) => !want.has(t));
  return missing.length || extra.length ? { missing, extra } : null;
}
