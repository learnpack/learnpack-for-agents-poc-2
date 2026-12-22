import { changeLine, runName, whatChanges } from "../../lib/changes.js";
import { batchOf, day, getIndex, KIND, VERDICT, type BatchSummary, type BenchIndex } from "../data.js";
import { h, markdown, money } from "../dom.js";
import { holds } from "./batches.js";
import { batchMatrix } from "./matrix.js";
import { probeSection } from "./probe.js";
import { runsTable } from "./runs.js";

/** One batch: what it asked and how it came out, then what it holds (its matrix, its probe, its report). */
export async function batchView(id: string): Promise<HTMLElement> {
  const index = await getIndex();
  const b = batchOf(index, id);
  if (!b) return h("section", { class: "pad" }, h("p", { class: "bad" }, `No hay una tanda ${id} en este banco.`), h("a", { href: "#/" }, "← Tandas"));
  const verdict = b.verdict ? VERDICT[b.verdict.status] : null;
  const facts: [string, string | undefined][] = [
    ["Compara", b.compares],
    ["Contiene", holds(index, b)],
    ["Variantes", b.variants?.join(", ")],
    ["Commit", b.commit],
    ["Costo", b.costUsd !== undefined ? `${money(b.costUsd)}${b.kind === "runs" ? " (tutor y alumno; el juez va en cada corrida)" : ""}` : undefined],
  ];
  return h(
    "section",
    { class: "pad stack page" },
    h("nav", { class: "crumbs small" }, h("a", { href: "#/" }, "Tandas"), " › ", h("span", {}, b.title)),
    h("div", { class: "batch-top" }, h("span", { class: `kind ${b.kind}` }, KIND[b.kind] ?? b.kind), h("span", { class: "muted small mono" }, b.kind === "loose" ? b.id : `${day(b.date)} · ${b.id}`)),
    h("h1", {}, b.title),
    h("p", { class: "lede" }, b.question),
    verdict ? h("p", { class: "verdict-line" }, h("span", { class: `pill ${verdict.tone}` }, verdict.label), " ", b.verdict!.line) : null,
    b.note ? h("p", { class: "small note" }, b.note) : null,
    h("dl", { class: "facts small" }, ...facts.filter(([, v]) => v).flatMap(([k, v]) => [h("dt", {}, k), h("dd", {}, v!)])),
    logPanel(b),
    ...content(index, b),
  );
}

/** The batch's entry in bench/LOG.md: the question, the hypothesis written before, the results and the reading. */
function logPanel(b: BatchSummary): HTMLElement | null {
  if (!b.logText) return b.log ? h("p", { class: "small warn" }, `bench/LOG.md no tiene la sección «${b.log}».`) : null;
  return h(
    "details",
    { class: "panel log" },
    h("summary", {}, h("strong", {}, "La entrada en bench/LOG.md"), h("span", { class: "muted small" }, " · pregunta, hipótesis escrita antes, resultados y lectura")),
    markdown(b.logText),
  );
}

function content(index: BenchIndex, b: BatchSummary): (HTMLElement | null)[] {
  if (b.kind === "probe") return [b.probe ? probeSection(b.probe) : h("p", { class: "muted" }, "Este sondeo todavía no tiene respuestas.")];
  if (b.kind === "naming") return [b.report ? h("div", { class: "panel" }, h("h2", {}, "Informe de la tanda"), markdown(b.report)) : h("p", { class: "muted" }, "Esta tanda no tiene informe (report.md).")];
  const runs = index.runs.filter((r) => r.batch === b.id);
  if (b.kind === "loose") return [h("h2", {}, "Corridas"), runsTable(index, runs, { batch: false })];
  return [batchMatrix(index, runs), galleryPairs(index, b)];
}

/** The gallery's pairs that come from this batch. */
function galleryPairs(index: BenchIndex, b: BatchSummary): HTMLElement | null {
  const runs = new Map(index.runs.map((r) => [r.ref, r]));
  const pairs = index.gallery.entries.filter((e) => runs.get(e.a)?.batch === b.id || runs.get(e.b)?.batch === b.id);
  if (!pairs.length) return null;
  return h(
    "div",
    { class: "stack" },
    h("h2", {}, "En la galería"),
    ...pairs.map((e) => {
      const a = runs.get(e.a);
      const c = runs.get(e.b);
      return h(
        "div",
        { class: "panel pair" },
        h("h3", {}, e.title),
        a && c ? h("p", { class: "changes small" }, changeLine(whatChanges(a.meta, c.meta))) : null,
        h("p", { class: "small" }, a && c ? h("a", { href: `#/compare/${encodeURIComponent(e.a)}/${encodeURIComponent(e.b)}` }, `${runName(a.meta)} frente a ${runName(c.meta)}: ver lado a lado →`) : "Falta una de las dos corridas."),
      );
    }),
  );
}
