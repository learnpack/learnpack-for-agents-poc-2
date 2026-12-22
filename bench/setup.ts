// Prepares the bench's work directory: pinned Claude Code binary and a controlled config dir.
// Idempotent. Without plugins or hooks: the tutor only gets our
// MCP tools and the student and judge get none.
//   npx tsx bench/setup.ts
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { claudeBinary, installedClaudeVersion, loadRunConfig, paths, toForwardSlashes } from "./lib/config.js";

const config = loadRunConfig();
for (const dir of [paths.workDir, paths.binDir, paths.wsDir, paths.configDir]) mkdirSync(dir, { recursive: true });

const settings = join(paths.configDir, "settings.json");
if (!existsSync(settings)) writeFileSync(settings, "{}\n");

const binary = claudeBinary(config.claudeVersion);
if (!existsSync(binary)) {
  const source = installedClaudeVersion(config.claudeVersion);
  if (!existsSync(source)) throw new Error(`Claude Code ${config.claudeVersion} is not installed (${source}). Install it with: claude install ${config.claudeVersion}`);
  copyFileSync(source, binary);
}
const reported = spawnSync(binary, ["--version"], { encoding: "utf-8" }).stdout.trim();
if (!reported.startsWith(config.claudeVersion)) throw new Error(`Pinned binary reports "${reported}", not ${config.claudeVersion}`);
console.log(`binary: ${binary} (${reported})`);

const auth = spawnSync(binary, ["auth", "status"], { encoding: "utf-8", env: { ...process.env, CLAUDE_CONFIG_DIR: paths.configDir } });
const status = JSON.parse(auth.stdout || "{}") as { loggedIn?: boolean; authMethod?: string };
if (status.loggedIn) {
  console.log(`config: ${paths.configDir} (logged in, ${status.authMethod})`);
} else {
  console.log(`config: ${paths.configDir}`);
  console.log("\nOne manual step left (once): log in to the bench's config dir:");
  console.log(`  CLAUDE_CONFIG_DIR="${toForwardSlashes(paths.configDir)}" "${toForwardSlashes(binary)}" auth login`);
}
