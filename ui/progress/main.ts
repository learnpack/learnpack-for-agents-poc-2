import { achievementIcon } from "../_shared/icons.js";
import { routeLine, type RouteModule } from "../_shared/route.js";
import { h, plural, startView, type Body } from "../_shared/view.js";
import "./progress.css";

interface Unit {
  slug: string;
  title: string;
  status: "not_started" | "in_progress" | "completed" | "skipped";
  failed_attempts: number;
}
interface Module extends RouteModule {
  recommended_before: string[];
  achievement?: { slug: string; title: string; icon: string };
  units: Unit[];
}
interface Achievement {
  slug?: string;
  title: string;
  icon: string;
  reason?: string;
}

const root = document.getElementById("root")!;

const app = await startView("learnpack-progress", {
  onResult: (body) => {
    if (!body.success) return;
    root.replaceChildren(body.modules ? map(body) : summary(body));
  },
});

/** Start of a session: where the learner is on the line and what comes next. */
function summary(body: Body): HTMLElement {
  const route = body.route as RouteModule[];
  const current = body.current_module as { slug: string; title: string; completed: number; total: number } | undefined;
  const achievements = (body.achievements ?? []) as Achievement[];
  return h(
    "section",
    { class: "card summary" },
    h(
      "header",
      { class: "head" },
      h("h1", {}, body.program.title),
      h("span", { class: "num muted" }, `${body.program.percent}%`),
    ),
    routeLine(route, current?.slug),
    current
      ? h(
          "div",
          { class: "now" },
          h("p", {}, h("span", { class: "muted" }, "Current module: "), current.title, h("span", { class: "muted num" }, `, ${current.completed} of ${current.total}`)),
          body.next_step ? h("p", { class: "next" }, body.next_step) : null,
        )
      : h("p", {}, "You completed the program."),
    achievements.length ? trophies(achievements) : null,
  );
}

/** "¿Dónde estoy?": the line drawn vertically, one stop per module, one tick per unit. */
function map(body: Body): HTMLElement {
  const modules = body.modules as Module[];
  const earned = new Set(((body.achievements ?? []) as Achievement[]).map((a) => a.slug));
  const current = modules.find((m) => m.status === "in_progress" || m.status === "not_started")?.slug;

  const stops = modules.map((m) => {
    const ticks = h(
      "div",
      { class: "ticks", role: "list" },
      ...m.units.map((u) => {
        const state = u.status === "completed" ? "done" : u.failed_attempts > 0 ? "retry" : u.status === "in_progress" ? "doing" : "todo";
        const tick = h("button", {
          class: `tick ${state}`,
          role: "listitem",
          "data-tip": `${u.title}: ${tickLabel(state)}`,
          "aria-label": `${u.title}: ${tickLabel(state)}`,
        });
        tick.addEventListener("click", () => ask(`I want to study «${u.title}».`));
        return tick;
      }),
    );
    const got = m.achievement && earned.has(m.achievement.slug);
    const badge = m.achievement
      ? h(
          "span",
          { class: `badge tip-end${got ? " earned" : ""}`, tabindex: 0, "data-tip": `Achievement "${m.achievement.title}": ${got ? "earned" : "earned by completing this module"}` },
          achievementIcon(m.achievement.slug, 16),
        )
      : null;
    return h(
      "li",
      { class: `stop ${m.status}${m.slug === current ? " current" : ""}` },
      h("span", { class: "node", "aria-hidden": "true" }),
      h(
        "div",
        { class: "stop-body" },
        h("div", { class: "stop-head" }, h("h2", {}, m.title), h("span", { class: "num muted small" }, `${m.completed} of ${m.total}`), badge),
        ticks,
        m.status === "not_started" && m.recommended_before.length ? h("p", { class: "small muted" }, `Better first: ${m.recommended_before.map((s) => titleOf(modules, s)).join(" and ")}.`) : null,
        m.slug === current && body.next_step ? h("p", { class: "small next" }, body.next_step) : null,
      ),
    );
  });

  const achievements = (body.achievements ?? []) as Achievement[];
  return h(
    "section",
    { class: "card" },
    h("header", { class: "head" }, h("h1", {}, body.program.title), h("span", { class: "num muted" }, `${body.program.completed} of ${plural(body.program.total, "unit", "units")}`)),
    h("ol", { class: "map" }, ...stops),
    achievements.length ? trophies(achievements) : null,
  );
}

/** Achievements with what earned them, so a learner knows why the badge is there. */
function trophies(achievements: Achievement[]): HTMLElement {
  return h(
    "div",
    { class: "trophies" },
    h("span", { class: "small muted" }, "Achievements"),
    h("div", { class: "chips" }, ...achievements.map((a) => h("span", { class: "chip tip-up", tabindex: 0, "data-tip": a.reason ?? a.title }, achievementIcon(a.slug, 14), a.title))),
  );
}

function tickLabel(state: string): string {
  return { done: "completed", retry: "to retry", doing: "started", todo: "pending" }[state] ?? state;
}

function titleOf(modules: Module[], slug: string): string {
  return modules.find((m) => m.slug === slug)?.title ?? slug;
}

/** Puts a message in the chat box for the learner to send (hosts ask for confirmation). */
function ask(text: string): void {
  void app.sendMessage({ role: "user", content: [{ type: "text", text }] });
}
