// A batch is the bench's unit: one question, a hypothesis written before (in bench/LOG.md), what ran to answer it,
// and what came out. Each lives in its own folder, bench/runs/<batch>/, with a manifest (batch.json) and its runs
// (<scenario>--<variant>--<n>/) or its probe (probe.json). A run is known by its ref, "<batch>/<run>": n starts again
// in every batch, so a new batch never reuses nor overwrites another's runs.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { paths, readJson, writeJson } from "./config.js";

/** A batch id: the day it ran and a short name, "2026-10-11-politica-y-rigobot" (or "sueltas", for runs of none). */
export const BATCH_ID = /^[a-z0-9][a-z0-9-]*$/;
/** A run id inside its batch. */
export const RUN_ID = /^[a-z0-9-]+--[a-z0-9-]+--\d+$/;
/** A run's ref: "<batch>/<run>". */
export const RUN_REF = /^[a-z0-9][a-z0-9-]*\/[a-z0-9-]+--[a-z0-9-]+--\d+$/;

/** runs: conversations with a simulated student and a judge; probe: one message, counted; naming: the naming batch; loose: runs that belong to no batch. */
export type BatchKind = "runs" | "probe" | "naming" | "loose";

export interface BatchVerdict {
  /** How the hypothesis came out. */
  status: "holds" | "partly" | "refuted" | "open";
  /** One line, for the batch's card. */
  line: string;
}

export interface BatchManifest {
  id: string;
  kind: BatchKind;
  /** The day it ran (YYYY-MM-DD). */
  date: string;
  title: string;
  /** The question it answers, in a line. */
  question: string;
  /** The heading of its section in bench/LOG.md (without "## "): the hypothesis and the results live there. */
  log?: string;
  /** What it compares, in a line ("Claude frente a Rigobot · 4Geeks y Universidad Demo"). */
  compares?: string;
  variants?: string[];
  scenarios?: string[];
  n?: number;
  /** The repo's commit when it started. */
  commit?: string;
  startedAt?: string;
  endedAt?: string;
  /** What it cost (tutor and student; the judge's goes in each run's evaluation). */
  costUsd?: number;
  verdict?: BatchVerdict;
  /** Anything the reader should know (why a run is loose, say). */
  note?: string;
}

export function batchDir(batch: string, root = paths.runsDir): string {
  return join(root, batch);
}

export function runRef(batch: string, run: string): string {
  return `${batch}/${run}`;
}

/** A ref's batch and run, or null when it isn't one. */
export function parseRunRef(ref: string): { batch: string; run: string } | null {
  if (!RUN_REF.test(ref)) return null;
  const [batch, run] = ref.split("/");
  return { batch, run };
}

export function runDirOf(ref: string, root = paths.runsDir): string {
  const parsed = parseRunRef(ref);
  if (!parsed) throw new Error(`"${ref}" is not a run ref (<batch>/<scenario>--<variant>--<n>)`);
  return join(root, parsed.batch, parsed.run);
}

/** A run's workspace: one folder per ref, flat (Windows paths stay short). */
export function wsDirOf(ref: string): string {
  return join(paths.wsDir, ref.replace("/", "__"));
}

/** A new batch's id: the day and a short name. */
export function newBatchId(name: string, date = new Date()): string {
  const slug = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (!slug) throw new Error("A batch needs a name (--name)");
  return `${date.toISOString().slice(0, 10)}-${slug}`;
}

export function readManifest(batch: string, root = paths.runsDir): BatchManifest | null {
  return readJson<BatchManifest | null>(join(batchDir(batch, root), "batch.json"), null);
}

export function writeManifest(manifest: BatchManifest, root = paths.runsDir): void {
  writeJson(join(batchDir(manifest.id, root), "batch.json"), manifest);
}

/** Every batch folder with a manifest, newest first. */
export function listBatches(root = paths.runsDir): BatchManifest[] {
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && BATCH_ID.test(d.name))
    .map((d) => readManifest(d.name, root))
    .filter((m): m is BatchManifest => m !== null)
    .sort((a, b) => (b.date + (b.startedAt ?? "")).localeCompare(a.date + (a.startedAt ?? "")) || b.id.localeCompare(a.id));
}

/** A batch's runs, by id. */
export function batchRunIds(batch: string, root = paths.runsDir): string[] {
  const dir = batchDir(batch, root);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && RUN_ID.test(d.name) && existsSync(join(dir, d.name, "meta.json")))
    .map((d) => d.name)
    .sort();
}

/** A section of bench/LOG.md, from its "## " heading to the next one, without the heading; null when there is none. */
export function logSection(heading: string, log: string): string | null {
  const lines = log.split(/\r?\n/);
  const start = lines.findIndex((l) => l.trim() === `## ${heading.trim()}`);
  if (start < 0) return null;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => /^## /.test(l));
  return (end < 0 ? rest : rest.slice(0, end)).join("\n").trim();
}

export function readLog(file = join(paths.benchDir, "LOG.md")): string {
  return existsSync(file) ? readFileSync(file, "utf-8") : "";
}
