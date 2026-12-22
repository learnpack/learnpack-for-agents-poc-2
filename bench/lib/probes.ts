// A probe: one learner message, run many times, no simulated student and no judge; each answer counted by what its
// text shows. Every probe writes the same file, bench/runs/<batch>/probe.json, so the viewer shows any of them: the
// facets that tell answers apart (tutor, message, institution), the yes/no counts (flags), the numbers (metrics),
// and one round per execution (before and after a change, say).
import { join } from "node:path";
import { batchDir, readManifest, writeManifest, type BatchManifest } from "./batches.js";
import { readJson, writeJson } from "./config.js";

export interface ProbeColumn {
  key: string;
  /** What the viewer calls it, in Spanish. */
  label: string;
}

export interface ProbeFacet extends ProbeColumn {
  /** The facet the viewer lays out side by side (one column each); the others are filters. */
  columns?: boolean;
}

export interface ProbeRound {
  id: string;
  label: string;
  /** The model that answered. */
  model: string | null;
  at: string;
  costUsd: number;
  /** What changed for this round. */
  note?: string;
}

export interface ProbeRow {
  round: string;
  /** Which case it is: { tutor: "Sophia", mensaje: "código" }. */
  facets: Record<string, string>;
  run: number;
  text: string;
  /** LearnPack's outcome for the first call, when the probe records it ("ok", "action_required:help_denied"). */
  outcome?: string;
  /** The tools the tutor called, in order. */
  tools?: string[];
  flags: Record<string, boolean>;
  metrics: Record<string, number>;
  costUsd: number;
  error?: string;
}

export interface ProbeFile {
  /** What each case asked, by a facet value ("código" → "Escríbeme el código de este ejercicio."). */
  prompts?: Record<string, string>;
  unit?: string;
  facets: ProbeFacet[];
  flags: ProbeColumn[];
  metrics: ProbeColumn[];
  rounds: ProbeRound[];
  rows: ProbeRow[];
}

/** What a probe declares once: how its answers are told apart and counted, and how its batch is presented. */
export interface ProbeSpec {
  title: string;
  question: string;
  facets: ProbeFacet[];
  flags: ProbeColumn[];
  metrics: ProbeColumn[];
  prompts?: Record<string, string>;
  unit?: string;
  /** Counts again from the text (and the facets): what --rescore runs. */
  score(row: ProbeRow): ProbeRow;
}

export function probeFile(batch: string, root?: string): string {
  return join(batchDir(batch, root), "probe.json");
}

export function readProbe(batch: string, root?: string): ProbeFile | null {
  return readJson<ProbeFile | null>(probeFile(batch, root), null);
}

/**
 * Adds a round to a probe's batch (replacing a round with the same id), creating the batch when it is new. The
 * columns always come from the spec, so a rescore that adds a count shows it for every round.
 */
export function writeProbeRound(opts: { batch: string; spec: ProbeSpec; round: Omit<ProbeRound, "costUsd">; rows: ProbeRow[]; log?: string; root?: string }): ProbeFile {
  const { batch, spec, round, rows, root } = opts;
  const manifest: BatchManifest = readManifest(batch, root) ?? { id: batch, kind: "probe", date: batch.slice(0, 10), title: spec.title, question: spec.question, startedAt: round.at };
  const previous = readProbe(batch, root);
  const file: ProbeFile = {
    prompts: spec.prompts,
    unit: spec.unit,
    facets: spec.facets,
    flags: spec.flags,
    metrics: spec.metrics,
    rounds: [...(previous?.rounds ?? []).filter((r) => r.id !== round.id), { ...round, costUsd: rows.reduce((n, r) => n + r.costUsd, 0) }],
    rows: [...(previous?.rows ?? []).filter((r) => r.round !== round.id), ...rows.map((r) => ({ ...r, round: round.id }))],
  };
  writeJson(probeFile(batch, root), file);
  const costUsd = file.rounds.reduce((n, r) => n + r.costUsd, 0);
  writeManifest({ ...manifest, ...(opts.log ? { log: opts.log } : {}), costUsd: Number(costUsd.toFixed(4)), endedAt: new Date().toISOString() }, root);
  return file;
}

/** Counts every round again with the spec's score (a stricter count, a new one), keeping the texts. */
export function rescoreProbe(batch: string, spec: ProbeSpec, root?: string): ProbeFile | null {
  const file = readProbe(batch, root);
  if (!file) return null;
  const next: ProbeFile = { ...file, facets: spec.facets, flags: spec.flags, metrics: spec.metrics, prompts: spec.prompts, rows: file.rows.map((r) => spec.score(r)) };
  writeJson(probeFile(batch, root), next);
  return next;
}

/** The terminal's summary of one round: per case, each flag as k/n and each metric's median. */
export function probeReport(file: ProbeFile, round: string): string[] {
  const rows = file.rows.filter((r) => r.round === round);
  const cases = [...new Map(rows.map((r) => [JSON.stringify(r.facets), r.facets])).values()];
  return cases.map((facets) => {
    const r = rows.filter((x) => JSON.stringify(x.facets) === JSON.stringify(facets));
    const flags = file.flags.map((f) => `${f.label} ${r.filter((x) => x.flags[f.key]).length}/${r.length}`);
    const metrics = file.metrics.map((m) => `${m.label} ${median(r.map((x) => x.metrics[m.key] ?? 0))}`);
    const errors = r.filter((x) => x.error).length;
    return `${Object.values(facets).join(" · ").padEnd(24)} ${[...flags, ...metrics, ...(errors ? [`errores ${errors}`] : [])].join(" · ")}`;
  });
}

export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  if (!s.length) return 0;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
