// Small pieces every screen uses: the route line, how we name surfaces, kinds and times.
import { h } from "../ui/_shared/dom.js";
import { lineIcon } from "../ui/_shared/icons.js";
import { routeLine, type RouteModule } from "../ui/_shared/route.js";
import { post, type Body } from "./api.js";

export { h };

/** The same line the chat cards draw: one segment per module. `compact` drops the legend. */
export function route(modules: RouteModule[], opts: { current?: string; compact?: boolean } = {}): HTMLElement {
  const block = routeLine(modules, opts.current);
  if (opts.compact) block.classList.add("compact");
  return block;
}

export const KIND: Record<string, string> = {
  lesson: "Reading",
  quiz: "Quiz",
  explain: "In your own words",
  ide: "Code exercise",
  practice: "Practice",
  project: "Project",
};

export function surfaceLabel(surface: string): string {
  return surface === "tutor" ? "with your tutor" : surface === "ide" ? "in the IDE" : "here";
}

/** Where it happened, as a small mark: the tutor's chat (with its sparkle), this page or the IDE. */
export function surfaceChip(surface: string): HTMLElement {
  return h("span", { class: `surface ${surface}` }, surface === "tutor" ? lineIcon("sparkle", 12) : null, surfaceLabel(surface));
}

const RTF = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

export function ago(iso: string, now = Date.now()): string {
  const s = (Date.parse(iso) - now) / 1000;
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];
  for (const [unit, size] of steps) if (Math.abs(s) >= size) return RTF.format(Math.round(s / size), unit);
  return "just now";
}

export function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" });
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

/** A unit's state as one glyph, the same everywhere: done, to retry, started, not started. */
export function unitMark(u: Record<string, any>): HTMLElement {
  const state = u.status === "completed" ? "done" : (u.failed_attempts ?? 0) > 0 ? "retry" : u.status === "in_progress" ? "doing" : u.status === "skipped" ? "skipped" : "todo";
  const label = { done: "Completed", retry: "To retry", doing: "Started", skipped: "Set aside", todo: "Not started" }[state];
  return h("span", { class: `mark ${state}`, role: "img", "aria-label": label });
}

export const lessonHref = (program: string, unit: string) => `#/leccion/${program}/${unit}`;
export const routeHref = (program: string) => `#/ruta/${program}`;

export function toast(text: string): void {
  const el = document.getElementById("toast")!;
  el.textContent = text;
  el.hidden = false;
  window.clearTimeout(Number(el.dataset.timer));
  el.dataset.timer = String(window.setTimeout(() => (el.hidden = true), 4200));
}

/**
 * Hands the session to the learner's chat: a short code (program, and unit if given) inside a
 * prefilled message. The chat can't send it for them, so the message is also copied.
 */
export type TutorTarget = { program?: string; unit?: string; ask?: string; intent?: "review" | "example" };

/** `target` can be a function, read on click: "explain this section" asks about the one in view then. */
export function tutorButton(label: string | Node, target: TutorTarget | (() => TutorTarget), kind: "primary" | "secondary" | "ask" = "primary"): HTMLElement {
  // The sparkle marks the doors to the tutor; the quick asks in its own panel don't need it.
  const button = h("button", { class: `btn ${kind}`, type: "button" }, kind === "ask" ? null : lineIcon("sparkle", 16), label) as HTMLButtonElement;
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      const link = (await post("/tutor-link", typeof target === "function" ? target() : target)) as Body;
      try {
        await navigator.clipboard.writeText(link.prompt);
      } catch {
        /* clipboard blocked: the prefilled message still carries the code */
      }
      window.open(link.url, "_blank", "noopener");
      toast("We opened your chat with a session code. If the message doesn't appear, paste it: it is already copied.");
    } catch (err) {
      toast(`Couldn't open the chat: ${(err as Error).message}`);
    } finally {
      button.disabled = false;
    }
  });
  return button;
}

export function section(title: string, ...children: (Node | null | false)[]): HTMLElement {
  return h("section", { class: "block" }, h("h2", { class: "block-title" }, title), ...children);
}

/**
 * A button that opens a small panel under it. Esc, a click outside, or picking a link or button in it
 * closes it, and the focus goes back to the button. Arrow keys move between the panel's items.
 */
export function popover(button: HTMLButtonElement, panel: () => HTMLElement, align: "start" | "end" = "start"): HTMLElement {
  const wrap = h("div", { class: "pop-wrap" }, button);
  button.setAttribute("aria-haspopup", "true");
  button.setAttribute("aria-expanded", "false");
  let open: HTMLElement | null = null;
  const items = () => [...(open?.querySelectorAll<HTMLElement>("a[href], button") ?? [])];
  const close = (focus: boolean) => {
    if (!open) return;
    open.remove();
    open = null;
    button.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", outside, true);
    document.removeEventListener("keydown", keys, true);
    if (focus) button.focus();
  };
  const outside = (e: Event) => {
    if (!wrap.contains(e.target as Node)) close(false);
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      close(true);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      const list = items();
      const at = list.indexOf(document.activeElement as HTMLElement);
      list[(at + (e.key === "ArrowDown" ? 1 : list.length - 1)) % list.length]?.focus();
      e.preventDefault();
    }
  };
  button.addEventListener("click", () => {
    if (open) return close(true);
    open = h("div", { class: `pop ${align}` }, panel());
    open.addEventListener("click", (e) => {
      if ((e.target as Element).closest("a, button")) close(false);
    });
    wrap.append(open);
    button.setAttribute("aria-expanded", "true");
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", keys, true);
    (open.querySelector<HTMLElement>("[aria-current]") ?? items()[0])?.focus();
  });
  return wrap;
}

export type ProgramGroup = { title: string; programs: Body[] };

/** The learner's programs by where they are with each: in progress, not started, finished. */
export function programGroups(me: Body): ProgramGroup[] {
  const primary = me.primary as Body | null;
  // The primary program leads its group; one not started yet goes first among those.
  const started = !primary || primary.percent > 0 || primary.last_activity;
  return [
    { title: "In progress", programs: [started ? primary : null, ...me.in_progress].filter(Boolean) as Body[] },
    { title: "Not started", programs: [started ? null : primary, ...me.not_started].filter(Boolean) as Body[] },
    { title: "Finished", programs: me.completed as Body[] },
  ].filter((g) => g.programs.length);
}

export interface ProgramListOpts {
  current?: string;
  href: (slug: string) => string;
  meta: (p: Body) => string;
  /** A first entry over every program (Apuntes), current when nothing else is. */
  all?: { href: string; meta: string };
}

/** Every program the learner has, grouped, the one in view marked. The same list in the column and the menu. */
export function programList(groups: ProgramGroup[], opts: ProgramListOpts): HTMLElement {
  const item = (href: string, title: string, meta: string, on: boolean) =>
    h("li", {}, h("a", { class: "prog-item", href, "aria-current": on ? "page" : undefined }, h("span", {}, title), meta ? h("span", { class: "small muted num" }, meta) : null));
  return h(
    "div",
    { class: "prog-list" },
    opts.all ? h("ul", {}, item(opts.all.href, "All programs", opts.all.meta, !opts.current)) : null,
    ...groups.map((g) =>
      h("section", {}, h("h2", { class: "prog-group" }, g.title), h("ul", {}, ...g.programs.map((p) => item(opts.href(p.slug), p.title, opts.meta(p), p.slug === opts.current)))),
    ),
  );
}

/**
 * Where to switch program: the list for the panel against the left edge (see `edgeNav`), and on narrow
 * screens a button that says what it is ("Tus programas (9)") and opens the same list.
 */
export function programsNav(groups: ProgramGroup[], opts: ProgramListOpts & { label?: string }): { list: HTMLElement; button: HTMLElement } {
  const count = groups.reduce((n, g) => n + g.programs.length, 0);
  const button = h("button", { class: "menu-btn", type: "button" }, opts.label ?? `Your programs (${count})`, caret()) as HTMLButtonElement;
  return { list: programList(groups, opts), button: h("div", { class: "programs-btn" }, popover(button, () => programList(groups, opts))) };
}

/** A page with the programs panel against the left edge, and the page itself centered in the rest. */
export function withPrograms(aside: HTMLElement, page: HTMLElement): HTMLElement {
  return h("div", { class: "with-programs" }, aside, h("div", { class: "edge-main" }, page));
}

/** The small "▾" every menu button carries. */
export const caret = () => h("span", { class: "caret", "aria-hidden": "true" });
