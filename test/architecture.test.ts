import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

function sourceFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && /\.(ts|mts|js|mjs)$/.test(e.name))
    .map((e) => join(e.parentPath, e.name));
}

/** Every module specifier a file imports or re-exports, static or dynamic. */
function importsOf(file: string): string[] {
  const code = readFileSync(file, "utf-8");
  const found: string[] = [];
  const patterns = [/\bfrom\s*["']([^"']+)["']/g, /\bimport\s*["']([^"']+)["']/g, /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g, /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g];
  for (const re of patterns) for (const m of code.matchAll(re)) found.push(m[1]);
  return found;
}

/** The top-level folder a relative specifier lands in (src, rigobot, ui…), or null for a package. */
function targetArea(file: string, specifier: string): string | null {
  if (!specifier.startsWith(".")) return null;
  return relative(ROOT, resolve(dirname(file), specifier)).split(sep)[0];
}

const rel = (file: string) => relative(ROOT, file).split(sep).join("/");

describe("Rigobot is an external system", () => {
  it("imports nothing from LearnPack's modules: only npm packages and its own files", () => {
    const files = sourceFiles("rigobot");
    expect(files.length).toBeGreaterThan(0);
    const leaks = files.flatMap((f) =>
      importsOf(f)
        .filter((s) => {
          const area = targetArea(f, s);
          return (area !== null && area !== "rigobot") || /^(src|ui|web)\//.test(s);
        })
        .map((s) => `${rel(f)} -> ${s}`),
    );
    expect(leaks).toEqual([]);
  });

  it("is imported only by the composition root, and only its router factory", () => {
    const importers = ["src", "ui", "web"]
      .flatMap(sourceFiles)
      .flatMap((f) => importsOf(f).filter((s) => targetArea(f, s) === "rigobot").map((s) => ({ file: rel(f), specifier: s })));
    expect(importers).toEqual([{ file: "src/server.ts", specifier: "../rigobot/router.js" }]);
    const server = readFileSync(join(ROOT, "src/server.ts"), "utf-8");
    expect(server).toMatch(/import \{ rigobotRouter \} from "\.\.\/rigobot\/router\.js";/);
  });
});
