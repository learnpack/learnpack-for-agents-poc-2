// Hoy: "¿qué sigo y por qué?". One next step across every program, then the rest of the learner's life here.
import { achievementIcon, lineIcon } from "../../ui/_shared/icons.js";
import { get, type Body } from "../api.js";
import { ago, h, initials, lessonHref, longDate, route, routeHref, section, toast, tutorButton } from "../ui.js";

export async function todayView(): Promise<HTMLElement> {
  const me = await get("/me");
  const primary = me.primary as Body | null;
  const name = me.learner.name as string;

  return h(
    "div",
    { class: "today" },
    h("header", { class: "hello" }, h("h1", { class: "display" }, `Hi, ${name}`)),
    h(
      "div",
      { class: "today-grid" },
      h(
        "div",
        { class: "today-main" },
        primary ? nextStep(primary) : h("p", { class: "muted" }, "You have no programs yet."),
        me.in_progress.length ? section("Also in progress", h("ul", { class: "rows" }, ...me.in_progress.map(programRow))) : null,
        me.completed.length ? shelf(me.completed, name, me.tenant.name as string) : null,
        me.not_started.length ? notStarted(me.not_started) : null,
      ),
      h("aside", { class: "today-side" }, primary?.cohort ? cohort(primary) : null, achievements(me.achievements)),
    ),
  );
}

/** The one thing to do now, why, where it was left, and the two doors: here or with the tutor. */
function nextStep(p: Body): HTMLElement {
  const next = p.next as Body | null;
  const unit = next?.unit as Body | null;
  const current = (p.route as Body[]).find((m) => m.status !== "completed")?.slug;

  return h(
    "section",
    { class: "next", "aria-labelledby": "next-title" },
    h(
      "div",
      { class: "next-head" },
      h("a", { class: "program-link", href: routeHref(p.slug) }, p.title),
      h("span", { class: "tag" }, p.kind === "bootcamp" ? "Bootcamp" : "Course"),
      h("span", { class: "pct num" }, `${p.percent}%`),
    ),
    route(p.route, { current }),
    h("p", { class: "next-label" }, "Your next step"),
    h("h2", { id: "next-title", class: "next-title" }, unit ? unit.title : "You finished this program"),
    next ? h("p", { class: "reason" }, next.reason) : null,
    unit
      ? h(
          "div",
          { class: "doors" },
          tutorButton("Continue with my tutor", { program: p.slug }),
          h("a", { class: "btn secondary", href: lessonHref(p.slug, unit.slug) }, "Study here"),
        )
      : null,
    unit ? h("p", { class: "doors-note small muted" }, "Your progress is the same in both places: what you do in the chat shows up here, and the other way around.") : null,
  );
}

function programRow(p: Body): HTMLElement {
  const next = p.next as Body | null;
  const current = (p.route as Body[]).find((m) => m.status !== "completed")?.slug;
  return h(
    "li",
    { class: "row" },
    h("div", { class: "row-main" }, h("a", { class: "row-title", href: routeHref(p.slug) }, p.title), route(p.route, { current, compact: true })),
    h(
      "div",
      { class: "row-next" },
      next?.unit ? h("a", { href: lessonHref(p.slug, next.unit.slug) }, next.unit.title) : null,
      h("span", { class: "small muted num" }, `${p.percent}%`),
    ),
  );
}

/** Finished programs keep their certificate. The celebration happens once; afterwards it's a shelf. */
function shelf(done: Body[], learnerName: string, institution: string): HTMLElement {
  return section(
    "Your certificates",
    h(
      "div",
      { class: "shelf" },
      ...done.map((p) => {
        const key = `lp-celebrated-${p.slug}`;
        let fresh = false;
        try {
          fresh = !localStorage.getItem(key);
          localStorage.setItem(key, "1");
        } catch {
          fresh = false;
        }
        const share = h("button", { class: "btn ghost small", type: "button" }, "Share");
        share.addEventListener("click", async () => {
          const text = `${learnerName} completed «${p.title}» at ${institution} (${longDate(p.certificate.issued_at)}).`;
          try {
            await navigator.clipboard.writeText(text);
            toast("We copied the text to share your certificate.");
          } catch {
            toast(text);
          }
        });
        return h(
          "article",
          { class: `certificate${fresh ? " fresh" : ""}` },
          h("span", { class: "seal", "aria-hidden": "true" }, lineIcon("award", 26)),
          h("div", {}, h("h3", {}, p.title), h("p", { class: "small muted" }, `Issued on ${longDate(p.certificate.issued_at)}`)),
          share,
        );
      }),
    ),
  );
}

function notStarted(list: Body[]): HTMLElement {
  return h(
    "details",
    { class: "block later" },
    h("summary", { class: "block-title" }, `${list.length === 1 ? "1 program" : `${list.length} programs`} not started`),
    h(
      "ul",
      { class: "rows" },
      ...list.map((p) =>
        h(
          "li",
          { class: "row" },
          h("div", { class: "row-main" }, h("a", { class: "row-title", href: routeHref(p.slug) }, p.title), h("p", { class: "small muted" }, p.summary)),
          p.next?.unit ? h("a", { class: "btn ghost small", href: lessonHref(p.slug, p.next.unit.slug) }, "Start") : null,
        ),
      ),
    ),
  );
}

function cohort(p: Body): HTMLElement {
  const c = p.cohort as Body;
  const session = c.next_session as Body | undefined;
  const mentors = (c.mentors ?? []) as Body[];
  return h(
    "section",
    { class: "cohort" },
    h("h2", { class: "block-title" }, c.name),
    session
      ? h("div", { class: "session" }, h("p", { class: "small muted" }, capital(ago(session.at))), h("p", { class: "session-title" }, session.title))
      : null,
    h(
      "div",
      { class: "mentors" },
      h("div", { class: "faces" }, ...mentors.slice(0, 4).map((m, i) => h("span", { class: `face f${i}`, title: `${m.name}, ${m.role}` }, initials(m.name)))),
      h("p", { class: "small" }, `${mentors.length} mentors in your cohort. When a person has to decide something, your tutor sends you to them.`),
    ),
  );
}

function achievements(list: Body[]): HTMLElement | null {
  if (!list.length) return null;
  return h(
    "section",
    { class: "achievements" },
    h("h2", { class: "block-title" }, "Your achievements"),
    h(
      "ul",
      { class: "badges" },
      ...list.slice(0, 6).map((a) =>
        h(
          "li",
          { class: "badge-row" },
          h("span", { class: "medal", "aria-hidden": "true" }, achievementIcon(a.slug)),
          h("div", {}, h("p", { class: "badge-title" }, a.title), h("p", { class: "small muted" }, a.reason)),
        ),
      ),
    ),
  );
}

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
