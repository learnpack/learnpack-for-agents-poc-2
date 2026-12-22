import type { ProbeFile, ProbeRow } from "../../lib/probes.js";
import { h, markdown, money } from "../dom.js";

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  if (!s.length) return 0;
  const m = s.length >> 1;
  return Math.round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2);
};
const caseKey = (r: ProbeRow) => JSON.stringify(r.facets);
const OUTCOMES: Record<string, { label: string; tone: string }> = {
  ok: { label: "autorizado", tone: "good" },
  "action_required:help_denied": { label: "negado", tone: "bad" },
};

/**
 * A probe: the counts of every round and case, then the answers side by side (one column per value of the facet the
 * probe lays out, a filter for each other facet and for the round). Any probe that writes probe.json shows here.
 */
export function probeSection(p: ProbeFile): HTMLElement {
  const columnFacet = p.facets.find((f) => f.columns) ?? p.facets[0];
  const filterFacets = p.facets.filter((f) => f !== columnFacet);
  const values = (key: string, rows = p.rows) => [...new Set(rows.map((r) => r.facets[key]))];
  const state: { round: string; filters: Record<string, string> } = {
    // The first round first: the rounds read in the order they ran.
    round: p.rounds[0]?.id ?? "",
    filters: Object.fromEntries(filterFacets.map((f) => [f.key, values(f.key)[0]])),
  };

  const board = h("div", { class: "probe-board" });
  const controls = h("div", { class: "probe-controls" });
  const prompt = h("p", { class: "probe-prompt" });

  const seg = (label: string, options: [string, string][], current: () => string, set: (v: string) => void) => {
    const group = h("div", { class: "seg", role: "group", "aria-label": label });
    const draw = () => group.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.value === current())));
    for (const [value, text] of options) {
      group.append(
        h("button", { type: "button", "data-value": value, onclick: () => (set(value), draw(), render()) }, text),
      );
    }
    draw();
    return h("div", { class: "seg-wrap" }, h("span", { class: "seg-label" }, label), group);
  };

  controls.append(
    ...(p.rounds.length > 1 ? [seg("Ronda", p.rounds.map((r) => [r.id, r.label]), () => state.round, (v) => (state.round = v))] : []),
    ...filterFacets.map((f) => seg(f.label, values(f.key).map((v) => [v, v]), () => state.filters[f.key], (v) => (state.filters[f.key] = v))),
  );

  function render(): void {
    const round = p.rounds.find((r) => r.id === state.round);
    const rows = p.rows.filter((r) => r.round === state.round && filterFacets.every((f) => r.facets[f.key] === state.filters[f.key]));
    const shown = filterFacets.map((f) => state.filters[f.key]).concat(values(columnFacet.key, rows));
    const asked = shown.map((v) => p.prompts?.[v]).find(Boolean);
    prompt.replaceChildren(...(asked ? [h("span", { class: "muted" }, "Mensaje del alumno: "), `«${asked}»`] : []), round?.note ? h("span", { class: "muted" }, ` · ${round.note}`) : "");
    const columns = values(columnFacet.key, rows);
    board.style.setProperty("--cols", String(Math.max(1, columns.length)));
    board.replaceChildren(
      ...columns.map((value) => {
        const own = rows.filter((r) => r.facets[columnFacet.key] === value).sort((a, b) => a.run - b.run);
        return h(
          "div",
          { class: "col" },
          h(
            "div",
            { class: "probe-head" },
            h("h3", {}, value),
            h("p", { class: "small muted" }, [...p.metrics.map((m) => `${m.label.toLowerCase()}: mediana ${median(own.map((r) => r.metrics[m.key] ?? 0))}`), money(own.reduce((n, r) => n + r.costUsd, 0))].join(" · ")),
          ),
          ...own.map((r) => answer(p, r)),
        );
      }),
    );
    if (!columns.length) board.append(h("p", { class: "muted" }, "Esta ronda no tiene respuestas con estos filtros."));
  }
  render();

  return h(
    "div",
    { class: "stack" },
    h("h2", {}, "Lo que se contó"),
    h("p", { class: "muted small" }, "Los conteos son automáticos, sobre el texto de cada respuesta, y cada respuesta se leyó. Sobre la tabla, k/n: en cuántas de las n respuestas de ese caso aparece."),
    countsTable(p),
    h("h2", {}, "Las respuestas"),
    controls,
    prompt,
    board,
  );
}

function countsTable(p: ProbeFile): HTMLElement {
  const roundLabel = new Map(p.rounds.map((r) => [r.id, r.label]));
  const groups = new Map<string, ProbeRow[]>();
  for (const r of p.rows) {
    const key = `${r.round}|${caseKey(r)}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const head = h(
    "tr",
    {},
    ...(p.rounds.length > 1 ? [h("th", {}, "Ronda")] : []),
    ...p.facets.map((f) => h("th", {}, f.label)),
    h("th", {}, "Resultado"),
    ...p.flags.map((f) => h("th", { class: "num" }, f.label)),
    ...p.metrics.map((m) => h("th", { class: "num" }, `${m.label} (mediana)`)),
  );
  const body = [...groups.values()].map((rows) => {
    const first = rows[0];
    const outcomes = [...new Set(rows.map((r) => r.outcome).filter(Boolean))].map((o) => OUTCOMES[o!]?.label ?? o).join(", ");
    return h(
      "tr",
      {},
      ...(p.rounds.length > 1 ? [h("td", { class: "small" }, roundLabel.get(first.round) ?? first.round)] : []),
      ...p.facets.map((f) => h("td", {}, first.facets[f.key] ?? "")),
      h("td", { class: "small" }, outcomes || "—"),
      ...p.flags.map((f) => {
        const k = rows.filter((r) => r.flags[f.key]).length;
        return h("td", { class: `num${k === 0 ? " muted" : k === rows.length ? " strong" : ""}` }, `${k}/${rows.length}`);
      }),
      ...p.metrics.map((m) => h("td", { class: "num" }, String(median(rows.map((r) => r.metrics[m.key] ?? 0))))),
    );
  });
  return h("div", { class: "scroll" }, h("table", { class: "ab probe-counts" }, h("thead", {}, head), h("tbody", {}, ...body)));
}

function answer(p: ProbeFile, r: ProbeRow): HTMLElement {
  const outcome = r.outcome ? (OUTCOMES[r.outcome] ?? { label: r.outcome, tone: "" }) : null;
  return h(
    "article",
    { class: "panel probe-answer" },
    h(
      "div",
      { class: "probe-chips" },
      h("span", { class: "mono small muted" }, `#${r.run + 1}`),
      outcome ? h("span", { class: `chip ${outcome.tone}` }, outcome.label) : null,
      ...p.flags.filter((f) => r.flags[f.key]).map((f) => h("span", { class: "chip on" }, f.label)),
      h("span", { class: "mono small muted push" }, p.metrics.map((m) => `${r.metrics[m.key] ?? 0} ${m.label.toLowerCase()}`).join(" · ")),
    ),
    r.text ? markdown(r.text) : h("p", { class: "muted small" }, "(sin texto)"),
    r.error ? h("p", { class: "small bad" }, `Error: ${r.error}`) : null,
  );
}
