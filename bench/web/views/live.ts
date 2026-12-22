import { getIndex, stopRun } from "../data.js";
import { h } from "../dom.js";

const REFRESH_MS = 5000;

/** Runs in progress, refreshed every few seconds, with a stop button (the run finishes its turn). */
export async function liveView(): Promise<{ el: HTMLElement; stop: () => void }> {
  const el = h("section", { class: "pad stack" });
  const render = async () => {
    const index = await getIndex();
    const live = index.runs.filter((r) => !r.meta.outcome);
    el.replaceChildren(
      h("h1", {}, "En vivo"),
      live.length
        ? h(
            "table",
            { class: "ab" },
            h("thead", {}, h("tr", {}, h("th", {}, "Corrida"), h("th", {}, "Ahora"), h("th", {}, "Turno"), h("th", {}, "Actualizado"), h("th", {}, ""))),
            h(
              "tbody",
              {},
              ...live.map((r) =>
                h(
                  "tr",
                  {},
                  h("td", {}, h("a", { href: `#/run/${encodeURIComponent(r.ref)}` }, r.ref)),
                  h("td", {}, r.status?.state === "tutor" ? "Responde el tutor" : r.status?.state === "student" ? "Responde el alumno" : (r.status?.state ?? "—")),
                  h("td", {}, String(r.status?.turn ?? 0)),
                  h("td", { class: "small muted" }, r.status ? new Date(r.status.updatedAt).toLocaleTimeString() : "—"),
                  h("td", {}, h("button", { type: "button", onclick: async () => (await stopRun(r.ref), void render()) }, "Detener")),
                ),
              ),
            ),
          )
        : h("p", { class: "muted" }, "No hay corridas en curso."),
    );
  };
  await render();
  const timer = window.setInterval(() => void render(), REFRESH_MS);
  return { el, stop: () => window.clearInterval(timer) };
}
