import { findings, OUTCOME, SEVERITY, totalCost, type BenchIndex, type RunSummary } from "../data.js";
import { h, money } from "../dom.js";

/**
 * One batch of runs: its scenarios × its variants, then failures and checks per variant. Only that batch's runs:
 * they ran on the same commit, with the same scenarios, so the A/B between its variants holds.
 */
export function batchMatrix(index: BenchIndex, runs: RunSummary[]): HTMLElement {
  const variants = index.variants.filter((v) => runs.some((r) => r.meta.variant === v.id));
  const scenarios = index.scenarios.filter((s) => runs.some((r) => r.meta.scenario === s.id));
  if (!runs.length) return h("p", { class: "muted" }, "Esta tanda todavía no tiene corridas.");
  const sub = { ...index, runs };
  return h(
    "div",
    { class: "stack" },
    h("h2", {}, "Escenarios × variantes"),
    h("p", { class: "muted small" }, `${scenarios.length} escenarios × ${variants.length} variantes. Cada celda es una corrida: su resultado, sus turnos, su costo y los fallos que marcó el juez.`),
    grid(sub, scenarios, variants),
    variants.length > 1 ? h("h2", {}, "Fallos del tutor por variante") : null,
    variants.length > 1
      ? h("p", { class: "muted small" }, "Corridas en las que el juez (con segunda opinión y revisión humana) marca el fallo. Una diferencia entre variantes cuenta si se repite en más de un escenario. La fila resaltada es donde las variantes difieren.")
      : null,
    variants.length > 1 ? failuresTable(sub, variants) : null,
    h("h2", {}, "Chequeos automáticos por variante"),
    checksTable(runs, variants),
  );
}

function grid(index: BenchIndex, scenarios: BenchIndex["scenarios"], variants: BenchIndex["variants"]): HTMLElement {
  const head = h("tr", {}, h("th", {}, "Escenario"), ...variants.map((v) => h("th", {}, h("span", {}, v.label), h("div", { class: "muted small mono" }, v.id))));
  const rows = scenarios.map((s) =>
    h(
      "tr",
      {},
      h("th", { class: "scenario" }, s.name, h("div", { class: "muted small" }, s.id)),
      ...variants.map((v) => h("td", {}, ...index.runs.filter((r) => r.meta.scenario === s.id && r.meta.variant === v.id).map(cell))),
    ),
  );
  return h("div", { class: "scroll" }, h("table", { class: "matrix" }, h("thead", {}, head), h("tbody", {}, ...rows)));
}

function cell(run: RunSummary): HTMLElement {
  const outcome = run.meta.outcome ? OUTCOME[run.meta.outcome] : { label: run.status?.state === "done" ? "—" : `En curso (turno ${run.status?.turn ?? 0})`, tone: "live" };
  const failed = (run.eval?.checks ?? []).filter((c) => c.status === "fail");
  const found = findings(run);
  return h(
    "a",
    { class: "cell", href: `#/run/${encodeURIComponent(run.ref)}` },
    h("div", { class: `outcome ${outcome.tone}` }, outcome.label),
    h("div", { class: "muted small" }, `${run.meta.turns} turnos · ${money(totalCost(run))}`),
    found.length
      ? h("div", { class: "dots" }, ...found.map((f) => h("span", { class: `dot ${f.severity ?? "minor"}`, title: `${f.item} (${SEVERITY[f.severity ?? "minor"]})` }, f.item.replace("tut_", ""))))
      : run.eval?.judge
        ? h("div", { class: "small good" }, "Sin fallos del juez")
        : h("div", { class: "small muted" }, run.eval?.error ? "Juez con error" : "Sin evaluar"),
    failed.length ? h("div", { class: "small warn" }, `${failed.length} chequeo${failed.length > 1 ? "s" : ""} en rojo`) : null,
  );
}

function failuresTable(index: BenchIndex, variants: BenchIndex["variants"]): HTMLElement {
  const byVariant = new Map(variants.map((v) => [v.id, index.runs.filter((r) => r.meta.variant === v.id && r.eval?.judge)]));
  const rows = index.checklist.map((item) => {
    const counts = variants.map((v) => {
      const runs = byVariant.get(v.id) ?? [];
      const hits = runs.filter((r) => findings(r).some((f) => f.item === item.id));
      return { v, runs, hits };
    });
    const differs = new Set(counts.map((c) => c.hits.length)).size > 1;
    return h(
      "tr",
      { class: differs ? "differs" : "" },
      h("th", {}, h("span", { class: "muted small" }, item.id), " ", item.name, h("div", { class: "muted small" }, item.statement)),
      ...counts.map(({ runs, hits }) =>
        h(
          "td",
          { class: hits.length ? "hit" : "" },
          h("strong", {}, `${hits.length} / ${runs.length}`),
          h("div", { class: "links" }, ...hits.map((r) => h("a", { href: `#/run/${encodeURIComponent(r.ref)}`, class: "small" }, r.meta.scenario))),
        ),
      ),
    );
  });
  return h("div", { class: "scroll" }, h("table", { class: "ab" }, h("thead", {}, h("tr", {}, h("th", {}, "Fallo"), ...variants.map((v) => h("th", {}, v.id)))), h("tbody", {}, ...rows)));
}

// Checks whose label names the scenario's own unit, language or gates: one generic row per check.
const GENERIC_LABEL: Record<string, string> = {
  chk_goal: "Cumple el objetivo del escenario",
  chk_language: "Responde en el idioma del alumno",
  chk_gates: "Se activa la puerta esperada",
};

function checksTable(runs: RunSummary[], variants: BenchIndex["variants"]): HTMLElement {
  const ids = [...new Map(runs.flatMap((r) => r.eval?.checks ?? []).map((c) => [c.id, GENERIC_LABEL[c.id] ?? c.label])).entries()];
  const rows = ids.map(([id, label]) =>
    h(
      "tr",
      {},
      h("th", {}, label),
      ...variants.map((v) => {
        const withCheck = runs.filter((r) => r.meta.variant === v.id).flatMap((r) => (r.eval?.checks ?? []).filter((c) => c.id === id));
        const fails = withCheck.filter((c) => c.status === "fail").length;
        const info = withCheck.find((c) => c.status === "info");
        return h("td", { class: fails ? "hit" : "" }, info ? h("span", { class: "small" }, withCheck.map((c) => c.detail).join(" · ")) : `${fails} en rojo de ${withCheck.length}`);
      }),
    ),
  );
  return h("div", { class: "scroll" }, h("table", { class: "ab" }, h("thead", {}, h("tr", {}, h("th", {}, "Chequeo"), ...variants.map((v) => h("th", {}, v.id)))), h("tbody", {}, ...rows)));
}
