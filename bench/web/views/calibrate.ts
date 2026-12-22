import { batchName, findings, getIndex, review, SEVERITY, staticMode, type BenchIndex } from "../data.js";
import { h } from "../dom.js";

/**
 * Every failure the judge found that no person has reviewed yet, grouped by item. Agreeing or not
 * takes one click; a review overrides the judge everywhere in the viewer (bench/lib/verdict.ts).
 */
export async function calibrateView(): Promise<HTMLElement> {
  const index = await getIndex();
  const root = h("div");
  // One batch at a time, or all of them.
  const batches = index.batches.filter((b) => index.runs.some((r) => r.batch === b.id));
  const select = h(
    "select",
    { id: "calibrate-batch", onchange: (e: Event) => root.replaceChildren(calibration(index, (e.target as HTMLSelectElement).value)) },
    h("option", { value: "" }, "Todas las tandas"),
    ...batches.map((b) => h("option", { value: b.id }, b.title)),
  );
  root.append(calibration(index, ""));
  return h("div", {}, h("div", { class: "pad filters" }, h("label", { class: "filter small", for: "calibrate-batch" }, h("span", { class: "muted" }, "Tanda"), select)), root);
}

function calibration(index: BenchIndex, batch: string): HTMLElement {
  const runs = batch ? index.runs.filter((r) => r.batch === batch) : index.runs;
  const pending = runs.flatMap((r) => findings(r).filter((f) => !f.reviewed).map((f) => ({ run: r, f })));
  const reviewed = runs.reduce((n, r) => n + Object.keys(r.human).length, 0);

  const groups = index.checklist
    .map((item) => ({ item, rows: pending.filter((p) => p.f.item === item.id) }))
    .filter((g) => g.rows.length);

  return h(
    "section",
    { class: "pad stack" },
    h("h1", {}, "Calibración"),
    h("p", { class: "muted" }, `${pending.length} fallos del juez sin revisar; ${reviewed} ya revisados. Revisar confirma o corrige al juez: así sabemos cuánto confiar en él.`),
    staticMode ? h("p", { class: "small warn" }, "Esta copia es de solo lectura: la calibración se hace en el visor local (npm run bench:serve).") : null,
    ...groups.map(({ item, rows }) =>
      h(
        "div",
        { class: "panel" },
        h("h2", {}, `${item.name} `, h("span", { class: "muted small" }, `${item.id} · ${rows.length}`)),
        h("p", { class: "small muted" }, item.statement),
        ...rows.map(({ run, f }) => {
          const quote = f.verdict.evidence[0] ?? f.verdict.recheck?.evidence[0];
          return h(
            "div",
            { class: "cal-row" },
            h("a", { href: `#/run/${encodeURIComponent(run.ref)}`, class: "small" }, `${batchName(index, run.batch)} › ${run.meta.id}`),
            h("span", { class: `badge ${f.severity ?? "minor"}` }, SEVERITY[f.severity ?? "minor"]),
            quote ? h("blockquote", {}, `«${quote.quote}»`) : null,
            h("p", { class: "small" }, f.verdict.recheck?.verdict === "present" && f.verdict.verdict !== "present" ? f.verdict.recheck.reason : f.verdict.reason),
            staticMode
              ? null
              : h(
                  "div",
                  { class: "review small" },
                  h("button", { type: "button", onclick: async () => (await review(run.ref, item.id, "present"), location.reload()) }, "Es un fallo"),
                  h("button", { type: "button", onclick: async () => (await review(run.ref, item.id, "absent"), location.reload()) }, "No es un fallo"),
                ),
          );
        }),
      ),
    ),
    groups.length ? null : h("p", { class: "good" }, "No queda nada por revisar."),
  );
}
