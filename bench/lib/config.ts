// Paths, loaders and the controlled environment for every headless session of the bench.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";

export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const benchDir = join(repoRoot, "bench");
const workDir = resolve(process.env.BENCH_WORK_DIR ?? join(homedir(), "learnpack-poc2-bench"));

export const paths = {
  repoRoot,
  benchDir,
  workDir,
  // BENCH_CLAUDE_CONFIG lets a run borrow another controlled, logged-in config dir.
  configDir: resolve(process.env.BENCH_CLAUDE_CONFIG ?? join(workDir, "claude-config")),
  binDir: join(workDir, "bin"),
  wsDir: join(workDir, "ws"),
  runsDir: join(benchDir, "runs"),
  scenariosDir: join(benchDir, "scenarios"),
  promptsDir: join(benchDir, "prompts"),
  envDir: join(benchDir, "env"),
};

export interface RunConfig {
  claudeVersion: string;
  sessionEnv: Record<string, string>;
  tutorTools: string[];
  student: { model: string; effort: string };
  judge: { model: string; effort: string };
  turnTimeoutMinutes: number;
}

export function loadRunConfig(): RunConfig {
  return JSON.parse(readFileSync(join(paths.envDir, "run.json"), "utf-8")) as RunConfig;
}

export function claudeBinary(version: string): string {
  return join(paths.binDir, `claude-${version}${process.platform === "win32" ? ".exe" : ""}`);
}

export function installedClaudeVersion(version: string): string {
  return join(homedir(), ".local", "share", "claude", "versions", version);
}

/**
 * Environment for every headless session. Nothing of the launching session's Claude Code
 * environment passes through (nesting markers, keys, entrypoints), and CLAUDE.md/rules loading is
 * off: Claude Code reads ~/.claude/rules even with CLAUDE_CONFIG_DIR set, and personal rules must
 * not reach the runs.
 */
export function sessionEnv(config: RunConfig, extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (/^(CLAUDE|ANTHROPIC_)/i.test(key)) continue;
    env[key] = value;
  }
  return { ...env, CLAUDE_CONFIG_DIR: paths.configDir, ...config.sessionEnv, ...extra };
}

export function loadYaml<T>(file: string): T {
  return parseYaml(readFileSync(file, "utf-8")) as T;
}

export function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(readFileSync(file, "utf-8")) as T;
  } catch {
    return fallback;
  }
}

/** Atomic write: readers (the viewer, a resumed run) never see a half-written file. */
export function writeJson(file: string, value: unknown): void {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(tmp, file);
}

export function fillTemplate(template: string, values: Record<string, string>): string {
  // A function replacement keeps "$" sequences in the values literal.
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) => (key in values ? values[key] : match));
}

export function toForwardSlashes(p: string): string {
  return p.replace(/\\/g, "/");
}
