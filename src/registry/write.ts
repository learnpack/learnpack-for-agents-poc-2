// What every importer shares: writing registry files, provenance, keys from names, and the digest of an input
// tree. Same input, same bytes: YAML is written in the order the object literal gives, and nothing reads the clock.
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join, relative, sep } from "node:path";
import { stringify } from "yaml";
import { openPlaceholder } from "../domain/markdown.js";
import type { Provenance } from "./schema.js";

/** Writes registry-relative files: strings as they are, buffers as bytes, anything else as YAML. */
export function writer(out: string): (rel: string, data: unknown) => void {
  return (rel, data) => {
    const file = join(out, ...rel.split("/"));
    mkdirSync(dirname(file), { recursive: true });
    if (typeof data === "string" || Buffer.isBuffer(data)) writeFileSync(file, data);
    else writeFileSync(file, stringify(data, { lineWidth: 0, aliasDuplicateObjects: false }));
  };
}

export function provenance(p: Partial<Provenance>): Provenance {
  return {
    origin: p.origin ?? "imported",
    source: p.source,
    legacy: p.legacy,
    snapshot: p.snapshot,
    external: p.external,
    derived_from: p.derived_from,
    generated_by: p.generated_by ?? null,
    reviewed_by: p.reviewed_by ?? null,
  };
}

/** The open-question placeholders parseStep leaves in the body become markers the format defines. */
export function markOpen(body: string, count: number): string {
  let out = body;
  for (let n = 1; n <= count; n++) out = out.replace(openPlaceholder(n), `<!-- check: o${n} -->`);
  return out;
}

/** "03.0-storing_ideas" → "storing-ideas": no numeric prefix (order lives in the path), lowercase, hyphens. */
export function activityKey(step: string): string {
  return kebab(step.replace(/^\d+(\.\d+)*[-_.\s]+/, "")) || kebab(step);
}

export function kebab(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function natural(a: string, b: string): number {
  return a.localeCompare(b, "en", { numeric: true });
}

export function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

/** Text is hashed with LF line ends (a Windows checkout gives the same digest); everything else byte for byte. */
const TEXT = new Set([".md", ".yaml", ".yml", ".json", ".py", ".ts", ".js", ".txt", ".csv"]);

/** sha256 over every file under a root: what a registry was built from. */
export function treeDigest(root: string): string {
  const hash = createHash("sha256");
  for (const file of walk(root)) {
    hash.update(relative(root, file).split(sep).join("/")).update("\0");
    if (TEXT.has(extname(file).toLowerCase())) hash.update(readFileSync(file, "utf-8").replace(/\r\n/g, "\n"));
    else hash.update(readFileSync(file));
    hash.update("\0");
  }
  return hash.digest("hex");
}
