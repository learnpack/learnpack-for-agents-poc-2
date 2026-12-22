import { h } from "./dom.js";
import "./route.css";

export interface RouteModule {
  slug: string;
  title: string;
  status: "not_started" | "in_progress" | "completed";
  completed: number;
  total: number;
}

const STATUS: Record<RouteModule["status"], string> = {
  completed: "completed",
  in_progress: "in progress",
  not_started: "not started",
};

/**
 * The program as one line: a segment per module, as long as its number of units, filled by what the
 * server counts as completed. This is the one visual idea the cards share. Native `title` tooltips
 * don't show reliably inside the host's iframe, so segments carry their own (hover and keyboard focus).
 */
export function routeLine(modules: RouteModule[], current?: string): HTMLElement {
  const half = modules.reduce((n, m) => n + m.total, 0) / 2;
  let before = 0;
  const segments = modules.map((m) => {
    const tip = `${m.title}: ${m.completed} of ${m.total} units, ${STATUS[m.status]}`;
    const seg = h("div", {
      class: `seg ${m.status}${m.slug === current ? " current" : ""}${before > half ? " tip-end" : ""}`,
      style: `flex-grow:${m.total}`,
      tabindex: 0,
      "data-tip": tip,
      "aria-label": tip,
    });
    const fill = h("div", { class: "fill" });
    fill.style.width = `${m.total ? (m.completed / m.total) * 100 : 0}%`;
    seg.append(fill);
    before += m.total;
    return seg;
  });

  return h(
    "div",
    { class: "route-block" },
    h("div", { class: "route", role: "group", "aria-label": "Program modules" }, ...segments),
    h(
      "div",
      { class: "legend small muted", "aria-hidden": "true" },
      h("span", {}, h("i", { class: "key completed" }), "Completed"),
      h("span", {}, h("i", { class: "key in_progress" }), "In progress"),
      h("span", {}, h("i", { class: "key not_started" }), "Not started"),
      h("span", { class: "hint" }, "Each segment is a module"),
    ),
  );
}
