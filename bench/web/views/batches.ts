import { day, getIndex, KIND, VERDICT, type BatchSummary, type BenchIndex } from "../data.js";
import { h, money } from "../dom.js";

/** The bench's front: every batch, newest first, as the line of what we learned. Loose runs go last. */
export async function batchesView(): Promise<HTMLElement> {
  const index = await getIndex();
  const batches = [...index.batches.filter((b) => b.kind !== "loose"), ...index.batches.filter((b) => b.kind === "loose")];
  return h(
    "section",
    { class: "pad stack page" },
    h("h1", {}, "Tandas"),
    h(
      "p",
      { class: "muted lede" },
      "Cada tanda responde una pregunta. La hipótesis se escribe antes, en bench/LOG.md; acá están lo que se corrió para responderla y cómo salió. Las tandas no se mezclan: cada una tiene su commit, sus variantes y sus escenarios.",
    ),
    batches.length
      ? h("ol", { class: "timeline" }, ...batches.map((b) => batchCard(index, b)))
      : h("p", { class: "muted" }, "Todavía no hay tandas. Lanza una: npm run bench:batch -- --name <nombre> --title \"…\" --question \"…\" --log \"<título en LOG.md>\""),
  );
}

function batchCard(index: BenchIndex, b: BatchSummary): HTMLElement {
  const verdict = b.verdict ? VERDICT[b.verdict.status] : null;
  return h(
    "li",
    { class: "batch-item" },
    h("time", { class: "batch-date mono small", datetime: b.date }, b.kind === "loose" ? "—" : day(b.date)),
    h(
      "a",
      { class: "batch-card panel", href: `#/batch/${encodeURIComponent(b.id)}` },
      h("div", { class: "batch-top" }, h("span", { class: `kind ${b.kind}` }, KIND[b.kind] ?? b.kind), verdict ? h("span", { class: `pill ${verdict.tone}` }, verdict.label) : null),
      h("h2", {}, b.title),
      h("p", { class: "batch-question" }, b.question),
      b.verdict ? h("p", { class: "small" }, b.verdict.line) : null,
      h("p", { class: "muted small batch-meta" }, [b.compares, holds(index, b), b.costUsd !== undefined ? money(b.costUsd) : null].filter(Boolean).join(" · ")),
    ),
  );
}

/** What the batch holds, counted: runs, answers or the naming batch's report. */
export function holds(index: BenchIndex, b: BatchSummary): string {
  if (b.kind === "probe") {
    const answers = b.probe?.rows.length ?? 0;
    const rounds = b.probe?.rounds.length ?? 0;
    return `${answers} respuestas en ${rounds} ${rounds === 1 ? "ronda" : "rondas"}`;
  }
  if (b.kind === "naming") return b.report ? "informe de la tanda" : "sin informe";
  const runs = index.runs.filter((r) => r.batch === b.id);
  const scenarios = new Set(runs.map((r) => r.meta.scenario)).size;
  return `${runs.length} ${runs.length === 1 ? "corrida" : "corridas"}${b.kind === "runs" ? ` en ${scenarios} ${scenarios === 1 ? "escenario" : "escenarios"}` : ""}`;
}
