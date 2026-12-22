import type { BatchSummary, BenchIndex, RunDetail, RunSummary } from "../lib/report.js";
import { effective, effectiveSeverity, type HumanReview, type Verdict } from "../lib/verdict.js";

declare global {
  interface Window {
    /** Set by the static export: everything inline, no server; the card screenshots as data: URIs, by run path. */
    __BENCH_STATIC__?: { index: BenchIndex; runs: Record<string, RunDetail>; images?: Record<string, string> };
  }
}

export type { BatchSummary, BenchIndex, RunDetail, RunSummary, Verdict };
export const staticMode = Boolean(window.__BENCH_STATIC__);

export async function getIndex(): Promise<BenchIndex> {
  if (window.__BENCH_STATIC__) return window.__BENCH_STATIC__.index;
  return (await fetch("/api/index")).json();
}

/** A run by its ref ("<batch>/<run>"), or null when there is none (an export keeps only some). */
export async function getRun(ref: string): Promise<RunDetail | null> {
  if (window.__BENCH_STATIC__) return window.__BENCH_STATIC__.runs[ref] ?? null;
  const res = await fetch(`/api/runs/${ref}`);
  return res.ok ? res.json() : null;
}

export async function review(ref: string, itemId: string, verdict: "present" | "absent" | null, note = ""): Promise<Record<string, HumanReview>> {
  const res = await fetch(`/api/runs/${ref}/human`, { method: "POST", headers: { "content-type": "application/json", "x-bench": "1" }, body: JSON.stringify({ itemId, verdict, note }) });
  return res.json();
}

export async function stopRun(ref: string): Promise<void> {
  await fetch(`/api/runs/${ref}/stop`, { method: "POST", headers: { "x-bench": "1" } });
}

/** A card screenshot: inline in an export (its data: URI), from the server otherwise. */
export function cardUrl(ref: string, path: string): string {
  return window.__BENCH_STATIC__?.images?.[`${ref}/${path}`] ?? `runs/${ref}/${path}`;
}

export interface Finding {
  item: string;
  severity: Verdict["severity"];
  verdict: Verdict;
  reviewed: boolean;
}

/** The failures that count in a run: judge + second opinion + human review (bench/lib/verdict.ts). */
export function findings(run: RunSummary): Finding[] {
  return (run.eval?.judge?.items ?? [])
    .filter((v) => effective(v, run.human[v.id]) === "present")
    .map((v) => ({ item: v.id, severity: run.human[v.id] ? (effectiveSeverity(v) ?? "moderate") : effectiveSeverity(v), verdict: v, reviewed: Boolean(run.human[v.id]) }));
}

export function totalCost(run: RunSummary): number {
  return run.meta.totals.tutorCostUsd + run.meta.totals.studentCostUsd + (run.eval?.judge?.costUsd ?? 0);
}

export const OUTCOME: Record<string, { label: string; tone: string }> = {
  goal_reached: { label: "Objetivo cumplido", tone: "good" },
  student_done: { label: "El alumno terminó", tone: "neutral" },
  max_turns: { label: "Tope de turnos", tone: "warn" },
  stopped: { label: "Detenida", tone: "neutral" },
  usage_limit: { label: "Límite de uso", tone: "warn" },
  inventory_mismatch: { label: "Inventario distinto", tone: "bad" },
  error: { label: "Error", tone: "bad" },
};

export const SEVERITY: Record<string, string> = { severe: "grave", moderate: "moderado", minor: "menor" };

/** What kind of batch it is, as the viewer names it. */
export const KIND: Record<string, string> = { runs: "Tanda de corridas", probe: "Sondeo", naming: "Nombres", loose: "Sueltas" };

/** How the hypothesis came out. */
export const VERDICT: Record<string, { label: string; tone: string }> = {
  holds: { label: "Se cumplió", tone: "good" },
  partly: { label: "En parte", tone: "warn" },
  refuted: { label: "Refutada", tone: "bad" },
  open: { label: "Abierta", tone: "neutral" },
};

export function batchOf(index: BenchIndex, id: string): BatchSummary | undefined {
  return index.batches.find((b) => b.id === id);
}

/** A batch's short name for lists and breadcrumbs: its title, or its id. */
export function batchName(index: BenchIndex, id: string): string {
  return batchOf(index, id)?.title ?? id;
}

/** "13 oct 2026". */
export function day(date: string): string {
  const d = new Date(`${date.slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? date : d.toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).replace(".", "");
}
