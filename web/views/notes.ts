// Apuntes: everything the learner chose to keep, in the order of their route, and what the tutor
// proposed and still waits for them. Notes follow content: one on a step shows in every program with it.
import { get, type Body } from "../api.js";
import { noteComposer, noteItem, noteLink, proposalItem } from "../notes-ui.js";
import { edgeNav } from "../reading.js";
import { h, lessonHref, programGroups, programsNav, routeHref, withPrograms } from "../ui.js";

export async function notesView(filter?: string): Promise<HTMLElement> {
  const [data, me] = await Promise.all([get("/notes"), get("/me")]);
  const mine = [me.primary, ...me.in_progress, ...me.not_started, ...me.completed].filter(Boolean) as Body[];
  const groups = programGroups(me);
  const inProgram = (n: Body, slug: string) => n.where.program.slug === slug || (n.where.also_in as Body[]).some((p) => p.slug === slug);
  const inView = (n: Body) => !filter || inProgram(n, filter);
  const proposed = (data.proposed as Body[]).filter(inView);
  const saved = (data.saved as Body[]).filter(inView);
  // A change redraws the view in place (the column's counts too), keeping the scroll where the learner was.
  const refresh = () => void notesView(filter).then((fresh) => (page.closest(".with-programs") ?? page).replaceWith(fresh));
  const target = filter ?? me.primary?.slug ?? mine[0]?.slug;

  // Each program says how many notes it holds, so the column also answers "where did I write things?".
  const count = (slug?: string) => {
    const n = (data.saved as Body[]).filter((x) => !slug || inProgram(x, slug)).length;
    return n ? String(n) : "";
  };
  const nav = programsNav(groups, {
    current: filter,
    href: (slug) => `#/apuntes/${slug}`,
    meta: (p) => count(p.slug),
    all: { href: "#/apuntes", meta: count() },
    label: mine.find((p) => p.slug === filter)?.title ?? "All programs",
  });

  const page = h(
    "div",
    { class: "notes-page" },
    h("header", { class: "notes-head" }, h("h1", { class: "display" }, "Your notes"), h("p", { class: "lede" }, "What you decided to keep, yours or proposed by your tutor. Your tutor also sees them when you study together.")),
    mine.length > 1 ? nav.button : null,
    proposed.length
      ? h(
          "section",
          { class: "block notes-proposed" },
          h("h2", { class: "block-title" }, "Proposed by your tutor"),
          h("ul", { class: "notes" }, ...proposed.map((n) => proposalItem(n, { onChange: refresh, where: noteLink(n) }))),
        )
      : null,
    ...byProgram(saved, filter).map(([program, notes]) => programBlock(program, notes, refresh)),
    saved.length === 0 && proposed.length === 0
      ? h("p", { class: "muted" }, `${filter ? "You have no notes in this program yet." : "You haven't saved any notes yet."} Write one from any lesson, or ask your tutor to propose one.`)
      : null,
    target ? h("section", { class: "block" }, h("h2", { class: "block-title" }, "A general note"), noteComposer({ program: target }, refresh)) : null,
  );
  return mine.length < 2 ? page : withPrograms(edgeNav("your programs", nav.list), page);
}

/** Groups by the program where each note lives (or the filtered one), in route order. */
function byProgram(notes: Body[], filter?: string): [Body, Body[]][] {
  const groups = new Map<string, [Body, Body[]]>();
  for (const n of notes) {
    const program = filter && n.where.program.slug !== filter ? (n.where.also_in as Body[]).find((p) => p.slug === filter)! : n.where.program;
    if (!groups.has(program.slug)) groups.set(program.slug, [program, []]);
    groups.get(program.slug)![1].push(n);
  }
  return [...groups.values()];
}

function programBlock(program: Body, notes: Body[], refresh: () => void): HTMLElement {
  // Unit by unit, following the route; notes on the whole program last.
  const units = new Map<string, Body[]>();
  for (const n of [...notes].sort((a, b) => (a.where.order < 0 ? 1e9 : a.where.order) - (b.where.order < 0 ? 1e9 : b.where.order))) {
    const key = n.where.unit?.slug ?? "";
    if (!units.has(key)) units.set(key, []);
    units.get(key)!.push(n);
  }
  return h(
    "section",
    { class: "block" },
    h("h2", { class: "block-title" }, h("a", { href: routeHref(program.slug) }, program.title)),
    ...[...units.entries()].map(([unit, list]) => {
      const first = list[0].where as Body;
      return h(
        "div",
        { class: "notes-unit" },
        unit
          ? h("h3", {}, h("a", { href: lessonHref(first.program.slug, unit) }, first.unit.title), first.module ? h("span", { class: "small muted" }, first.module.title) : null)
          : h("h3", {}, "General"),
        h("ul", { class: "notes" }, ...list.map((n) => noteItem(n, { onChange: refresh, sectionHref: unit ? lessonHref(first.program.slug, unit) : undefined }))),
      );
    }),
  );
}
