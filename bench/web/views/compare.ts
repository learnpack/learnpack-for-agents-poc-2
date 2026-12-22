import { changeLine, runName, whatChanges } from "../../lib/changes.js";
import { cardUrl, findings, getIndex, getRun, OUTCOME, SEVERITY, totalCost, type RunDetail } from "../data.js";
import { h, markdown, money } from "../dom.js";

/** Two runs side by side: what changes between them, what each got wrong, then both conversations. */
export async function compareView(a: string, b: string): Promise<HTMLElement> {
  const [left, right, index] = await Promise.all([getRun(a), getRun(b), getIndex()]);
  if (!left || !right) return h("p", { class: "pad bad" }, `No existe la corrida ${[left ? null : a, right ? null : b].filter(Boolean).join(" ni ")} en este banco.`);
  const pair = index.gallery?.entries.find((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a));
  const items = index.checklist;
  const fa = new Map(findings(left).map((f) => [f.item, f]));
  const fb = new Map(findings(right).map((f) => [f.item, f]));
  const touched = items.filter((i) => fa.has(i.id) || fb.has(i.id));

  return h(
    "section",
    { class: "pad stack" },
    h("a", { href: `#/run/${encodeURIComponent(a)}`, class: "small" }, "← Corrida"),
    h("h1", {}, pair?.title ?? index.scenarios.find((s) => s.id === left.meta.scenario)?.name ?? left.meta.scenario),
    h("p", { class: "changes" }, changeLine(whatChanges(left.meta, right.meta))),
    pair ? h("p", { class: "small" }, h("strong", {}, "Hipótesis (antes de correr): "), pair.hypothesis) : null,
    h(
      "table",
      { class: "ab" },
      h("thead", {}, h("tr", {}, h("th", {}, "Fallo"), h("th", {}, runName(left.meta)), h("th", {}, runName(right.meta)))),
      h(
        "tbody",
        {},
        ...(touched.length
          ? touched.map((i) =>
              h(
                "tr",
                { class: fa.has(i.id) !== fb.has(i.id) ? "differs" : "" },
                h("th", {}, i.name),
                h("td", { class: fa.has(i.id) ? "hit" : "" }, fa.has(i.id) ? SEVERITY[fa.get(i.id)!.severity ?? "minor"] : "—"),
                h("td", { class: fb.has(i.id) ? "hit" : "" }, fb.has(i.id) ? SEVERITY[fb.get(i.id)!.severity ?? "minor"] : "—"),
              ),
            )
          : [h("tr", {}, h("td", { colspan: 3, class: "muted" }, "Ninguna de las dos tiene fallos del juez."))]),
      ),
    ),
    h("div", { class: "compare" }, column(left), column(right)),
  );
}

function column(run: RunDetail): HTMLElement {
  const outcome = run.meta.outcome ? OUTCOME[run.meta.outcome] : { label: "En curso", tone: "live" };
  return h(
    "div",
    { class: "col" },
    h("h2", {}, h("a", { href: `#/run/${encodeURIComponent(run.ref)}` }, runName(run.meta))),
    h("p", { class: "small muted" }, h("span", { class: `outcome ${outcome.tone}` }, outcome.label), ` · ${run.meta.turns} turnos · ${money(totalCost(run))}`),
    ...run.conversation.map((e) =>
      e.role === "student"
        ? h("div", { class: "msg student compact" }, e.card ? `Respondió en la tarjeta ${JSON.stringify(e.card.answers)}` : e.text)
        : h(
            "div",
            { class: "msg tutor compact" },
            ...(e.cards ?? []).filter((c) => c.screenshot).map((c) => h("img", { src: cardUrl(run.ref, c.screenshot!), class: "shot thumb", alt: c.kind, loading: "lazy" })),
            markdown(e.text || "(sin texto)"),
          ),
    ),
  );
}
