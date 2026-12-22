import { changeLine, runName, whatChanges } from "../../lib/changes.js";
import { batchName, findings, getIndex, OUTCOME, staticMode, type RunSummary } from "../data.js";
import { h } from "../dom.js";

/** The curated pairs (bench/gallery.yaml): the question, what changes, the hypothesis written before, and the pair. */
export async function galleryView(): Promise<HTMLElement> {
  const index = await getIndex();
  const runs = new Map(index.runs.map((r) => [r.ref, r]));
  const { entries, issues } = index.gallery ?? { entries: [], issues: [] };

  return h(
    "section",
    { class: "pad stack" },
    h("h1", {}, "Galería"),
    h(
      "p",
      { class: "muted lede" },
      `Pares de corridas elegidos a mano (bench/gallery.yaml) para mostrar un resultado; es la portada de la copia publicada. La hipótesis se escribió antes de correr su tanda; arriba de cada par, qué cambia entre las dos. Todo lo que corrimos está en ${staticMode ? "Tandas" : "la pestaña Tandas"}.`,
    ),
    ...issues.map((i) => h("p", { class: "small warn" }, i)),
    entries.length
      ? h(
          "div",
          { class: "gallery" },
          ...entries.map((e) => {
            const a = runs.get(e.a);
            const b = runs.get(e.b);
            const missing = [e.a, e.b].filter((id) => !runs.has(id));
            return h(
              "article",
              { class: "panel pair" },
              h("h2", {}, e.title),
              a ? h("p", { class: "small muted" }, "De la tanda ", h("a", { href: `#/batch/${encodeURIComponent(a.batch)}` }, batchName(index, a.batch)), b && b.batch !== a.batch ? [" y ", h("a", { href: `#/batch/${encodeURIComponent(b.batch)}` }, batchName(index, b.batch))] : null) : null,
              h("p", {}, h("strong", {}, "Pregunta: "), e.question),
              a && b ? h("p", { class: "changes" }, changeLine(whatChanges(a.meta, b.meta))) : null,
              h("p", { class: "small" }, h("strong", {}, "Hipótesis (antes de correr): "), e.hypothesis),
              missing.length
                ? h("p", { class: "small warn" }, `Falta ${missing.length === 1 ? "la corrida" : "las corridas"} ${missing.join(" y ")}: no está en este banco.`)
                : h("div", { class: "pair-runs small" }, side(a!), side(b!), h("a", { href: `#/compare/${encodeURIComponent(e.a)}/${encodeURIComponent(e.b)}`, class: "chip-link" }, "Ver lado a lado →")),
            );
          }),
        )
      : h("p", { class: "muted" }, "Todavía no hay pares en bench/gallery.yaml.", " ", h("a", { href: staticMode ? "#/batches" : "#/" }, "Ver las tandas")),
  );
}

function side(run: RunSummary): HTMLElement {
  const outcome = run.meta.outcome ? OUTCOME[run.meta.outcome] : { label: "En curso", tone: "live" };
  const found = findings(run).length;
  return h(
    "span",
    {},
    h("a", { href: `#/run/${encodeURIComponent(run.ref)}` }, runName(run.meta)),
    " · ",
    h("span", { class: `outcome ${outcome.tone}` }, outcome.label),
    ` · ${found ? `${found} ${found === 1 ? "fallo" : "fallos"} del juez` : run.eval?.judge ? "sin fallos del juez" : "sin evaluar"}`,
  );
}
