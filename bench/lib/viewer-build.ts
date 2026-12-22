import { readFileSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { build } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { paths } from "./config.js";

/** Bundles bench/web into one self-contained HTML file (served live, or inlined by the export). */
export async function buildViewer(): Promise<string> {
  const outDir = join(paths.repoRoot, "dist", "bench-viewer");
  await build({ root: join(paths.benchDir, "web"), logLevel: "warn", plugins: [viteSingleFile()], build: { outDir, emptyOutDir: true } });
  const file = join(paths.repoRoot, "dist", "bench-viewer.html");
  renameSync(join(outDir, "index.html"), file);
  rmSync(outDir, { recursive: true, force: true });
  return readFileSync(file, "utf-8");
}
