import "./style.css";
import { staticMode } from "./data.js";
import { h } from "./dom.js";
import { batchView } from "./views/batch.js";
import { batchesView } from "./views/batches.js";
import { calibrateView } from "./views/calibrate.js";
import { compareView } from "./views/compare.js";
import { galleryView } from "./views/gallery.js";
import { liveView } from "./views/live.js";
import { runView } from "./views/run.js";
import { runsView } from "./views/runs.js";

const app = document.getElementById("app")!;
const nav = document.getElementById("nav")!;
let stopLive: (() => void) | null = null;

// The export opens on the gallery (what it is published for); the live viewer, on the batches.
const links: [string, string][] = staticMode
  ? [
      ["#/", "Galería"],
      ["#/batches", "Tandas"],
      ["#/runs", "Corridas"],
      ["#/calibrate", "Calibración"],
    ]
  : [
      ["#/", "Tandas"],
      ["#/gallery", "Galería"],
      ["#/runs", "Corridas"],
      ["#/calibrate", "Calibración"],
      ["#/live", "En vivo"],
    ];

async function route(): Promise<void> {
  stopLive?.();
  stopLive = null;
  const [, view = "", a, b] = location.hash.split("/");
  const home = staticMode ? "gallery" : "batches";
  // A batch's page and a run's belong to the batches tab.
  const tab = view === "batch" || view === "run" || view === "compare" ? "batches" : view;
  const current = tab === home ? "" : tab;
  nav.replaceChildren(...links.map(([href, label]) => h("a", { href, class: `#/${current}` === href ? "on" : "" }, label)));
  app.replaceChildren(h("p", { class: "muted pad" }, "Cargando…"));
  try {
    if (view === "run" && a) app.replaceChildren(await runView(decodeURIComponent(a)));
    else if (view === "compare" && a && b) app.replaceChildren(await compareView(decodeURIComponent(a), decodeURIComponent(b)));
    else if (view === "batch" && a) app.replaceChildren(await batchView(decodeURIComponent(a)));
    else if (view === "runs") app.replaceChildren(await runsView());
    else if (view === "calibrate") app.replaceChildren(await calibrateView());
    else if (view === "gallery" || (view === "" && staticMode)) app.replaceChildren(await galleryView());
    else if (view === "live" && !staticMode) {
      const live = await liveView();
      app.replaceChildren(live.el);
      stopLive = live.stop;
    } else app.replaceChildren(await batchesView());
    window.scrollTo(0, 0);
  } catch (err) {
    app.replaceChildren(h("p", { class: "pad bad" }, `No se pudo cargar: ${err instanceof Error ? err.message : String(err)}`));
  }
}

window.addEventListener("hashchange", () => void route());
void route();
