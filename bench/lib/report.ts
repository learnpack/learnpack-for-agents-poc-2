// Everything the viewer shows, read from bench/runs/<batch>/: one place for the live server and the export.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Evaluation } from "../evaluate.js";
import type { Entry, RunMeta } from "../run.js";
import { batchDir, batchRunIds, listBatches, logSection, readLog, runDirOf, runRef, type BatchManifest } from "./batches.js";
import { readJson } from "./config.js";
import { readProbe, type ProbeFile } from "./probes.js";
import { loadGallery, type Gallery } from "./gallery.js";
import { loadChecklist, type ChecklistItem } from "./judge.js";
import { listScenarios, loadScenario, loadVariants, type Scenario, type Variant } from "./scenario.js";
import type { HumanReview } from "./verdict.js";

export type Human = Record<string, HumanReview>;

export interface RunSummary {
  /** "<batch>/<run>": how the viewer and the gallery name it. */
  ref: string;
  batch: string;
  meta: RunMeta;
  status: { state: string; turn: number; updatedAt: string } | null;
  eval: Evaluation | null;
  human: Human;
}

export interface RunDetail extends RunSummary {
  conversation: Entry[];
  final: unknown;
}

/** A batch as the viewer shows it: its manifest, its section of bench/LOG.md, and what it holds. */
export interface BatchSummary extends BatchManifest {
  /** Its section of bench/LOG.md (markdown), or null when the manifest names none or LOG.md lacks it. */
  logText: string | null;
  /** Its runs' refs (a batch of runs, or loose runs). */
  runs: string[];
  /** The naming batch's report.md, when it has one. */
  report?: string | null;
  /** A probe's answers and counts. */
  probe?: ProbeFile | null;
}

export interface BenchIndex {
  generatedAt: string;
  batches: BatchSummary[];
  scenarios: Pick<Scenario, "id" | "name" | "goal" | "persona" | "learner">[];
  variants: Variant[];
  checklist: ChecklistItem[];
  gallery: Gallery;
  runs: RunSummary[];
}

/** A run by its ref ("<batch>/<run>"). */
export function runSummary(ref: string): RunSummary | null {
  const dir = runDirOf(ref);
  const meta = readJson<RunMeta | null>(join(dir, "meta.json"), null);
  if (!meta) return null;
  return {
    ref,
    batch: ref.split("/")[0],
    meta,
    status: readJson(join(dir, "status.json"), null),
    eval: readJson<Evaluation | null>(join(dir, "eval.json"), null),
    human: readJson<Human>(join(dir, "human.json"), {}),
  };
}

export function runDetail(ref: string): RunDetail | null {
  const summary = runSummary(ref);
  if (!summary) return null;
  const dir = runDirOf(ref);
  return { ...summary, conversation: readJson<Entry[]>(join(dir, "conversation.json"), []), final: readJson(join(dir, "final.json"), null) };
}

export function batchSummary(manifest: BatchManifest, log = readLog()): BatchSummary {
  const reportFile = join(batchDir(manifest.id), "report.md");
  return {
    ...manifest,
    logText: manifest.log ? logSection(manifest.log, log) : null,
    runs: batchRunIds(manifest.id).map((id) => runRef(manifest.id, id)),
    ...(manifest.kind === "naming" ? { report: existsSync(reportFile) ? readFileSync(reportFile, "utf-8") : null } : {}),
    ...(manifest.kind === "probe" ? { probe: readProbe(manifest.id) } : {}),
  };
}

export function benchIndex(): BenchIndex {
  const log = readLog();
  const batches = listBatches().map((m) => batchSummary(m, log));
  return {
    generatedAt: new Date().toISOString(),
    batches,
    scenarios: listScenarios().map((id) => {
      const s = loadScenario(id);
      return { id: s.id, name: s.name, goal: s.goal, persona: s.persona, learner: s.learner };
    }),
    variants: Object.values(loadVariants()),
    checklist: loadChecklist(),
    gallery: loadGallery(),
    runs: batches.flatMap((b) => b.runs).map(runSummary).filter((r): r is RunSummary => r !== null),
  };
}
