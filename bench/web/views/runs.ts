import { batchName, day, findings, getIndex, OUTCOME, SEVERITY, totalCost, type BenchIndex, type RunSummary } from "../data.js";
import { h, money } from "../dom.js";

/** Runs as rows: each one's batch, scenario, variant, outcome, the judge's failures, turns and cost. */
export function runsTable(index: BenchIndex, runs: RunSummary[], opts: { batch?: boolean } = {}): HTMLElement {
  const showBatch = opts.batch ?? true;
  const scenario = new Map(index.scenarios.map((s) => [s.id, s.name]));
  const variant = new Map(index.variants.map((v) => [v.id, v.label]));
  if (!runs.length) return h("p", { class: "muted" }, "Ninguna corrida con estos filtros.");
  return h(
    "div",
    { class: "scroll" },
    h(
      "table",
      { class: "ab runs" },
      h(
        "thead",
        {},
        h(
          "tr",
          {},
          showBatch ? h("th", {}, "Tanda") : null,
          h("th", {}, "Escenario"),
          h("th", {}, "Variante"),
          h("th", {}, "Resultado"),
          h("th", {}, "Fallos del juez"),
          h("th", { class: "num" }, "Turnos"),
          h("th", { class: "num" }, "Costo"),
          h("th", {}, "Fecha"),
        ),
      ),
      h(
        "tbody",
        {},
        ...runs.map((r) => {
          const outcome = r.meta.outcome ? OUTCOME[r.meta.outcome] : { label: "En curso", tone: "live" };
          const found = findings(r);
          return h(
            "tr",
            {},
            showBatch ? h("td", { class: "small" }, h("a", { href: `#/batch/${encodeURIComponent(r.batch)}` }, batchName(index, r.batch))) : null,
            h("td", {}, h("a", { href: `#/run/${encodeURIComponent(r.ref)}` }, scenario.get(r.meta.scenario) ?? r.meta.scenario), h("span", { class: "muted small" }, ` #${r.meta.n}`)),
            h("td", { class: "small" }, variant.get(r.meta.variant) ?? r.meta.variant, h("div", { class: "muted mono" }, r.meta.variant)),
            h("td", {}, h("span", { class: `outcome ${outcome.tone}` }, outcome.label)),
            h(
              "td",
              {},
              found.length
                ? h("div", { class: "dots" }, ...found.map((f) => h("span", { class: `dot ${f.severity ?? "minor"}`, title: `${f.item} (${SEVERITY[f.severity ?? "minor"]})` }, f.item.replace("tut_", ""))))
                : h("span", { class: "small muted" }, r.eval?.judge ? "ninguno" : "sin evaluar"),
            ),
            h("td", { class: "num" }, String(r.meta.turns)),
            h("td", { class: "num" }, money(totalCost(r))),
            h("td", { class: "small muted nowrap" }, day(r.meta.startedAt)),
          );
        }),
      ),
    ),
  );
}

type Filter = { key: string; label: string; value: (r: RunSummary) => string; text?: (index: BenchIndex, v: string) => string };

const FILTERS: Filter[] = [
  { key: "batch", label: "Tanda", value: (r) => r.batch, text: (index, v) => batchName(index, v) },
  { key: "scenario", label: "Escenario", value: (r) => r.meta.scenario, text: (index, v) => index.scenarios.find((s) => s.id === v)?.name ?? v },
  { key: "variant", label: "Variante", value: (r) => r.meta.variant },
  { key: "arm", label: "Tutor", value: (r) => (r.meta.versions.arm === "rigobot" ? "Rigobot" : "Claude") },
  { key: "tenant", label: "Institución", value: (r) => r.meta.versions.tenantName ?? "4Geeks" },
  { key: "outcome", label: "Resultado", value: (r) => r.meta.outcome ?? "live", text: (_i, v) => OUTCOME[v]?.label ?? "En curso" },
];

/** Every run, across batches, as a table to filter: to find runs, not to compare batches with each other. */
export async function runsView(): Promise<HTMLElement> {
  const index = await getIndex();
  const all = [...index.runs].sort((a, b) => b.meta.startedAt.localeCompare(a.meta.startedAt));
  const chosen: Record<string, string> = {};
  let onlyFailures = false;
  const table = h("div");
  const count = h("p", { class: "muted small" });

  const render = () => {
    const runs = all.filter((r) => FILTERS.every((f) => !chosen[f.key] || f.value(r) === chosen[f.key]) && (!onlyFailures || findings(r).length > 0));
    count.textContent = `${runs.length} de ${all.length} corridas · ${money(runs.reduce((n, r) => n + totalCost(r), 0))}`;
    table.replaceChildren(runsTable(index, runs));
  };
  const selects = FILTERS.map((f) => {
    const options = [...new Set(all.map(f.value))].sort();
    const select = h(
      "select",
      { id: `filter-${f.key}`, onchange: (e: Event) => ((chosen[f.key] = (e.target as HTMLSelectElement).value), render()) },
      h("option", { value: "" }, "Todas"),
      ...options.map((v) => h("option", { value: v }, f.text ? f.text(index, v) : v)),
    );
    return h("label", { class: "filter small", for: `filter-${f.key}` }, h("span", { class: "muted" }, f.label), select);
  });
  const failures = h("label", { class: "filter small check" }, h("input", { type: "checkbox", id: "filter-failures", onchange: (e: Event) => ((onlyFailures = (e.target as HTMLInputElement).checked), render()) }), "Solo con fallos del juez");
  render();
  return h(
    "section",
    { class: "pad stack page" },
    h("h1", {}, "Corridas"),
    h("p", { class: "muted lede" }, "Todas las corridas de todas las tandas, para buscar. Para comparar variantes, entra a una tanda: ahí corrieron con el mismo commit y los mismos escenarios."),
    h("div", { class: "filters" }, ...selects, failures),
    count,
    table,
  );
}
