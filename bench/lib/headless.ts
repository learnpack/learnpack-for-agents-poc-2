// One-shot headless Claude calls for the bench's own agents (student, judge): no tools, no
// customizations, structured output. The prompt goes through stdin because Windows caps command
// lines at 32k characters.
import { spawn } from "node:child_process";
import { claudeBinary, loadRunConfig, sessionEnv } from "./config.js";
import { isUsageLimit } from "./limits.js";

export interface HeadlessResult<T> {
  value: T;
  meta: { model: string; effort: string; costUsd: number; durationMs: number };
}

export class UsageLimitError extends Error {}

export function runHeadless<T>(opts: { prompt: string; schema: object; cwd: string; model: string; effort: string; timeoutMs?: number }): Promise<HeadlessResult<T>> {
  const config = loadRunConfig();
  const args = [
    "-p",
    "--model", opts.model,
    "--effort", opts.effort,
    "--safe-mode",
    "--tools", "",
    "--output-format", "json",
    "--json-schema", JSON.stringify(opts.schema),
    "--no-session-persistence",
  ];
  return new Promise((resolve, reject) => {
    const child = spawn(claudeBinary(config.claudeVersion), args, { cwd: opts.cwd, env: sessionEnv(config), stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill(), opts.timeoutMs ?? 15 * 60_000);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", reject);
    child.on("close", (code) => {
      clearTimeout(timer);
      let out: Record<string, any>;
      try {
        out = JSON.parse(stdout);
      } catch {
        const text = stderr || stdout;
        return reject(isUsageLimit(text) ? new UsageLimitError(text) : new Error(`non-JSON output (code ${code}): ${text.slice(0, 500)}`));
      }
      if (out.is_error || !out.structured_output) {
        const text = String(out.result ?? stderr);
        return reject(isUsageLimit(text) ? new UsageLimitError(text) : new Error(`no structured output: ${text.slice(0, 500)}`));
      }
      resolve({ value: out.structured_output as T, meta: { model: opts.model, effort: opts.effort, costUsd: out.total_cost_usd ?? 0, durationMs: out.duration_ms ?? 0 } });
    });
    child.stdin.end(opts.prompt);
  });
}

export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}
