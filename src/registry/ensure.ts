import { existsSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import { CONTENT_ROOT } from "../domain/content.js";
import { FOURGEEKS_IMPORTER_VERSION, import4geeks, type FourGeeksResult } from "./import-4geeks.js";
import { formatIssue, type Issue } from "./issues.js";
import { IMPORTER_VERSION, importLegacy, legacyDigest, type ImportResult } from "./import-legacy.js";
import { isImporterEmail, RegistryRepo } from "./repo.js";
import { treeDigest } from "./write.js";

export const DEFAULT_REGISTRY_PATH = process.env.REGISTRY_PATH ?? fileURLToPath(new URL("../../data/registry", import.meta.url));
/** The 4Geeks slice (imports/4geeks/): imported on top of content/ when it is there. */
export const IMPORTS_ROOT = process.env.IMPORTS_4GEEKS ?? fileURLToPath(new URL("../../imports/4geeks", import.meta.url));

export interface EnsureResult {
  path: string;
  created: boolean;
  /** The registry was built from other inputs and couldn't be rebuilt on its own (someone committed to it). */
  stale: boolean;
  import?: ImportResult;
  fourgeeks?: FourGeeksResult;
}

interface Opts {
  contentRoot?: string;
  /** null: don't import the 4Geeks slice. */
  importsRoot?: string | null;
  force?: boolean;
}

/**
 * The registry, built from content/ and the 4Geeks slice when it doesn't exist, or when it was built from other
 * inputs and only importers ever committed to it (nothing a person did is lost). Built in a temporary folder and
 * moved into place, so two processes starting at once (tests, the bench's servers) never see half a registry.
 */
export async function ensureRegistry(path = DEFAULT_REGISTRY_PATH, opts: Opts = {}): Promise<EnsureResult> {
  const contentRoot = opts.contentRoot ?? CONTENT_ROOT;
  const importsRoot = opts.importsRoot === undefined ? (existsSync(join(IMPORTS_ROOT, "slice.yaml")) ? IMPORTS_ROOT : null) : opts.importsRoot;
  let force = opts.force ?? false;
  if (!force && existsSync(`${path}/registry.yaml`)) {
    if (!isStale(path, contentRoot, importsRoot)) return { path, created: false, stale: false };
    if (!onlyImporters(path)) {
      console.warn(`registry: ${path} was built from other inputs and has commits by people; run \`npm run registry:init -- --force\` to rebuild it`);
      return { path, created: false, stale: true };
    }
    console.warn(`registry: ${path} was built from other inputs; rebuilding it`);
    force = true;
  }
  if (force) rmSync(path, { recursive: true, force: true, maxRetries: 5 });
  removeAbandonedBuilds(path);

  const tmp = `${path}.tmp-${process.pid}-${Date.now()}`;
  try {
    const legacy = await importLegacy({ contentRoot, registryPath: tmp });
    const fourgeeks = importsRoot ? await import4geeks({ sourceRoot: importsRoot, registryPath: tmp }) : undefined;
    try {
      renameSync(tmp, path);
    } catch (err) {
      // Another process got there first: theirs is the same import.
      if (!existsSync(`${path}/registry.yaml`)) throw err;
    }
    printWarnings([...(fourgeeks?.warnings ?? legacy.warnings)]);
    return { path, created: true, stale: false, import: legacy, fourgeeks };
  } finally {
    rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
  }
}

/** Half-built registries (`<path>.tmp-<pid>-…`) of processes that were killed mid-build and no longer run. */
function removeAbandonedBuilds(path: string): void {
  const dir = dirname(path);
  const prefix = `${basename(path)}.tmp-`;
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const pid = Number(name.startsWith(prefix) ? name.slice(prefix.length).split("-")[0] : NaN);
    if (!Number.isInteger(pid) || pid === process.pid || alive(pid)) continue;
    rmSync(join(dir, name), { recursive: true, force: true, maxRetries: 5 });
  }
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** Built from other inputs (another content/, another slice, with or without it) or by another version of an importer. */
function isStale(path: string, contentRoot: string, importsRoot: string | null): boolean {
  type Stamp = { version?: number; input_digest?: string };
  const meta = parseYaml(readFileSync(`${path}/registry.yaml`, "utf-8")) as { importer?: Stamp; importers?: Record<string, Stamp> };
  const legacy = meta.importers?.legacy ?? meta.importer;
  if (legacy && (legacy.version !== IMPORTER_VERSION || legacy.input_digest !== legacyDigest(contentRoot))) return true;
  const fourgeeks = meta.importers?.["4geeks"];
  if (!importsRoot) return fourgeeks !== undefined;
  return fourgeeks?.version !== FOURGEEKS_IMPORTER_VERSION || fourgeeks.input_digest !== treeDigest(importsRoot);
}

/** Every commit is an importer's, on any branch (an open proposal's branch counts as someone's work): rebuilding loses nothing. */
function onlyImporters(path: string): boolean {
  if (!existsSync(join(path, ".git")) || !RegistryRepo.available()) return true;
  return new RegistryRepo(path).authorEmails().every(isImporterEmail);
}

/** Warnings by code (one line each); every image without a description isn't news on every start. */
function printWarnings(warnings: Issue[]): void {
  const shown = warnings.filter((w) => w.code !== "translation_missing" && w.code !== "image_alt_missing");
  if (shown.length) console.warn(`registry: ${shown.length} warning(s)\n${shown.map(formatIssue).join("\n")}`);
  const alt = warnings.filter((w) => w.code === "image_alt_missing").length;
  if (alt) console.warn(`registry: ${alt} image(s) without a description (image_alt_missing)`);
}
