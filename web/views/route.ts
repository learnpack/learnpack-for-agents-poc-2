// Ruta: "¿dónde estoy?". The whole program as a path. Every unit opens; what's recommended first is advice.
import { achievementIcon, lineIcon } from "../../ui/_shared/icons.js";
import { get, type Body } from "../api.js";
import { edgeNav } from "../reading.js";
import { h, KIND, lessonHref, longDate, programGroups, programsNav, route, routeHref, tutorButton, unitMark, withPrograms } from "../ui.js";

export async function routeView(slug: string): Promise<HTMLElement> {
  const [p, me] = await Promise.all([get(`/programs/${slug}`), get("/me")]);
  const groups = programGroups(me);
  const many = groups.reduce((n, g) => n + g.programs.length, 0) > 1;
  // Only what helps choosing: how far you got in what you started, a check on what you finished.
  const nav = programsNav(groups, { current: slug, href: routeHref, meta: (x) => (x.certificate ? "✓" : x.percent > 0 ? `${x.percent}%` : "") });
  const current = (p.modules as Body[]).find((m) => m.status !== "completed")?.slug;
  const next = p.next as Body | null;

  const page = h(
    "div",
    { class: "route-page" },
    many ? nav.button : null,
    h(
      "header",
      { class: "route-head" },
      h("div", {}, h("h1", { class: "display" }, p.title), h("p", { class: "lede" }, p.summary)),
      h("div", { class: "route-pct" }, h("span", { class: "big num" }, `${p.percent}%`), h("span", { class: "small muted" }, `${p.completed} of ${p.total} units`)),
    ),
    route(p.modules, { current }),
    next?.unit
      ? h(
          "div",
          { class: "resume" },
          h("div", {}, h("p", { class: "small muted" }, "Continue where you left off"), h("a", { class: "resume-title", href: lessonHref(slug, next.unit.slug) }, next.unit.title), h("p", { class: "small" }, next.reason)),
          tutorButton("Continue with my tutor", { program: slug }, "secondary"),
        )
      : null,
    h("ol", { class: "path" }, ...(p.modules as Body[]).map((m) => moduleStop(slug, m, m.slug === current))),
    certificateStop(p),
  );
  return many ? withPrograms(edgeNav("your programs", nav.list), page) : page;
}

function moduleStop(program: string, m: Body, current: boolean): HTMLElement {
  const a = m.achievement as Body | null;
  const advice = (m.recommended_before as Body[]).length && m.status !== "completed" ? (m.recommended_before as Body[]).map((r) => r.title).join(" and ") : null;
  return h(
    "li",
    { class: `stop ${m.status}${current ? " current" : ""}` },
    h("span", { class: "node", "aria-hidden": "true" }),
    h(
      "div",
      { class: "stop-body" },
      h(
        "div",
        { class: "stop-head" },
        h("h2", {}, m.title),
        h("span", { class: "num small muted" }, `${m.completed} of ${m.total}`),
        a ? h("span", { class: `medal-pill${a.earned ? " earned" : ""}`, title: a.earned ? `Achievement earned: ${a.title}` : `When you complete the module: ${a.title}` }, achievementIcon(a.slug, 16), h("span", { class: "small" }, a.title)) : null,
      ),
      m.summary ? h("p", { class: "small muted" }, m.summary) : null,
      advice ? h("p", { class: "advice small" }, `Better first: ${advice}. You can still start here.`) : null,
      h(
        "ul",
        { class: "units" },
        ...(m.units as Body[]).map((u) =>
          h(
            "li",
            {},
            h(
              "a",
              { class: "unit-row", href: lessonHref(program, u.slug) },
              unitMark(u),
              h("span", { class: "unit-title" }, u.title),
              u.failed_attempts > 0 && u.status !== "completed" ? h("span", { class: "retry-pill small" }, u.failed_attempts === 1 ? "1 attempt" : `${u.failed_attempts} attempts`) : null,
              h("span", { class: "unit-meta small muted" }, KIND[u.kind], u.minutes ? `, ${u.minutes} min` : "", u.role === "optional" ? ", optional" : ""),
            ),
          ),
        ),
      ),
    ),
  );
}

function certificateStop(p: Body): HTMLElement {
  return h(
    "div",
    { class: `finish${p.certificate ? " earned" : ""}` },
    h("span", { class: "seal", "aria-hidden": "true" }, lineIcon("award", 26)),
    p.certificate
      ? h("p", {}, h("strong", {}, "Certificate"), ` issued on ${longDate(p.certificate.issued_at)}.`)
      : h("p", {}, h("strong", {}, "Certificate"), ` when you complete the ${p.total} units. What counts is what you show: quizzes passed, explanations and exercises.`),
  );
}
