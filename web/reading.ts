// The lesson as a place to read: the text in the middle with air around it, the syllabus and your notes
// against the left edge, the tutor against the right one, both foldable, and a bottom bar that steps
// aside while you read and comes back when you scroll up. State lives here, so a live redraw keeps it.
import { lineIcon } from "../ui/_shared/icons.js";
import { h } from "./ui.js";

type Tab = "temario" | "apuntes";
const TOC_KEY = "lp-web-toc";
const state: { tab: Tab; toc?: boolean; overlay: boolean; tutor: boolean; section?: { id: string; title: string } } = { tab: "temario", overlay: false, tutor: false };

const narrow = () => matchMedia("(max-width: 900px)").matches;

/** Wide screens open the syllabus unless the learner folded it; narrow ones show it on demand, over the text. */
function tocOpen(): boolean {
  if (narrow()) return state.overlay;
  if (state.toc !== undefined) return state.toc;
  try {
    const saved = localStorage.getItem(TOC_KEY);
    if (saved) return saved === "open";
  } catch {
    /* no storage: the default below */
  }
  // Open by default: it's the section's navigation. Below 1000px Ruta and Apuntes use a button instead.
  return matchMedia("(min-width: 1000px)").matches;
}

function setToc(open: boolean): void {
  if (narrow()) {
    state.overlay = open;
    return;
  }
  state.toc = open;
  try {
    localStorage.setItem(TOC_KEY, open ? "open" : "closed");
  } catch {
    /* remembered until reload */
  }
}

const ICON = {
  menu: '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  close: '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  note: '<svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true"><path d="M5 3h10v14l-5-3-5 3z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
};

export function icon(name: keyof typeof ICON): HTMLElement {
  const span = h("span", { class: "icon" });
  span.innerHTML = ICON[name];
  return span;
}

export interface ReadingParts {
  syllabus: HTMLElement;
  notes: HTMLElement;
  proposals: number;
  main: HTMLElement;
  tutor: HTMLElement;
  /** The name the tutor goes by, when already known (the chat sets it once it knows). */
  tutorName?: string;
  bar: HTMLElement;
}

export function readingLayout(parts: ReadingParts): HTMLElement {
  installOnce();
  const root = h("div", { class: "lesson" });

  const tab = (id: Tab, label: string, extra?: HTMLElement | null) =>
    h("button", { class: "tab", type: "button", role: "tab", id: `tab-${id}`, "aria-controls": `tp-${id}`, "data-tab": id }, label, extra ?? null);
  const badge = h("span", { class: "tab-badge" });
  const tabs = h("div", { class: "tabs", role: "tablist", "aria-label": "Syllabus and notes" }, tab("temario", "Syllabus"), tab("apuntes", "Notes", badge));
  const closeToc = h("button", { class: "rail-btn", type: "button", "aria-label": "Fold the syllabus" }, icon("close"));
  const openToc = h("button", { class: "rail-btn", type: "button", "aria-label": "Open the syllabus and your notes", "aria-controls": "toc-panel" }, icon("menu"));
  const toc = h(
    "aside",
    { class: "toc" },
    h("div", { class: "toc-rail" }, openToc),
    h(
      "div",
      { class: "toc-panel", id: "toc-panel" },
      h("div", { class: "toc-top" }, tabs, closeToc),
      h("div", { class: "tab-body", role: "tabpanel", id: "tp-temario", "aria-labelledby": "tab-temario" }, parts.syllabus),
      h("div", { class: "tab-body", role: "tabpanel", id: "tp-apuntes", "aria-labelledby": "tab-apuntes" }, parts.notes),
    ),
  );

  const name = () => h("span", { class: "tutor-name" }, parts.tutorName ?? "Your tutor");
  const tutorTab = h("button", { class: "tutor-tab", type: "button", "aria-controls": "tutor-panel" }, lineIcon("sparkle", 18), name());
  const closeTutor = h("button", { class: "rail-btn", type: "button", "aria-label": "Fold the tutor panel" }, icon("close"));
  const tutor = h(
    "aside",
    { class: "tutor-side", "aria-label": "Your tutor" },
    tutorTab,
    h("div", { class: "tutor-panel", id: "tutor-panel" }, h("div", { class: "tutor-top" }, h("h2", {}, lineIcon("sparkle", 18), name(), h("span", { class: "ai-tag", title: "Artificial intelligence" }, "AI")), closeTutor), parts.tutor),
  );

  // On narrow screens the bar carries the two doors the edges hold on wide ones.
  const barToc = h("button", { class: "bar-btn bar-toc", type: "button", "aria-label": "Syllabus and notes" }, icon("menu"));
  const barTutor = h("button", { class: "bar-btn bar-tutor", type: "button" }, lineIcon("sparkle", 16), "Tutor");
  parts.bar.prepend(barToc);
  parts.bar.append(barTutor);

  root.append(toc, parts.main, tutor, parts.bar);
  setProposals(root, parts.proposals);

  tabs.addEventListener("click", (e) => {
    const t = (e.target as Element).closest<HTMLElement>("[data-tab]");
    if (!t) return;
    state.tab = t.dataset.tab as Tab;
    apply(root);
  });
  tabs.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    state.tab = state.tab === "temario" ? "apuntes" : "temario";
    apply(root);
    root.querySelector<HTMLElement>(`#tab-${state.tab}`)?.focus();
  });
  const toggleToc = (open: boolean) => {
    setToc(open);
    apply(root);
    (open ? root.querySelector<HTMLElement>(`#tab-${state.tab}`) : openToc)?.focus();
  };
  openToc.addEventListener("click", () => toggleToc(true));
  closeToc.addEventListener("click", () => toggleToc(false));
  barToc.addEventListener("click", () => {
    // Over the text there's room for one panel at a time.
    if (!tocOpen()) state.tutor = false;
    toggleToc(!tocOpen());
  });
  const toggleTutor = (open: boolean) => {
    state.tutor = open;
    if (open && narrow()) state.overlay = false;
    apply(root);
    (open ? closeTutor : narrow() ? barTutor : tutorTab).focus();
  };
  tutorTab.addEventListener("click", () => toggleTutor(true));
  closeTutor.addEventListener("click", () => toggleTutor(false));
  barTutor.addEventListener("click", () => toggleTutor(!state.tutor));
  // Over the text (narrow screens), following a link in a panel closes it.
  root.addEventListener("click", (e) => {
    if (!narrow() || !(e.target as Element).closest(".toc a[href]")) return;
    state.overlay = false;
    apply(root);
  });

  apply(root);
  return root;
}

function apply(root: HTMLElement): void {
  const toc = tocOpen();
  root.dataset.toc = toc ? "open" : "closed";
  root.dataset.tutor = state.tutor ? "open" : "closed";
  root.querySelectorAll<HTMLElement>("[data-tab]").forEach((t) => {
    const on = t.dataset.tab === state.tab;
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
  });
  root.querySelectorAll<HTMLElement>("[role=tabpanel]").forEach((p) => (p.hidden = p.id !== `tp-${state.tab}`));
  root.querySelector(".toc-rail .rail-btn")?.setAttribute("aria-expanded", String(toc));
  root.querySelector(".bar-toc")?.setAttribute("aria-expanded", String(toc));
  root.querySelector(".tutor-tab")?.setAttribute("aria-expanded", String(state.tutor));
  root.querySelector(".bar-tutor")?.setAttribute("aria-expanded", String(state.tutor));
}

/** The Apuntes tab says when the tutor proposed something that waits for the learner. */
export function setProposals(root: Element | null, n: number): void {
  const badge = root?.querySelector<HTMLElement>(".tab-badge");
  if (!badge) return;
  badge.textContent = n ? (n === 1 ? "1 proposal" : `${n} proposals`) : "";
  badge.hidden = n === 0;
}

/**
 * The left panel outside a lesson (Programas, Apuntes): the same edge, rail and fold as the syllabus, and
 * the same remembered choice, so going from a program into a lesson the panel stays where it was. The
 * tab on top names the section, so the panel needs no title and the folded rail just a ☰.
 */
export function edgeNav(label: string, body: HTMLElement): HTMLElement {
  installOnce();
  const open = h("button", { class: "rail-btn", type: "button", "aria-controls": "edge-panel", "aria-label": `Show ${label}`, title: `Show ${label}` }, icon("menu"));
  const close = h("button", { class: "rail-btn", type: "button", "aria-label": `Fold ${label}`, title: `Fold ${label}` }, icon("close"));
  const aside = h(
    "aside",
    { class: "programs-aside", "aria-label": label },
    h("div", { class: "toc-rail" }, open),
    h("div", { class: "edge-panel", id: "edge-panel" }, h("div", { class: "edge-top" }, close), h("div", { class: "edge-body" }, body)),
  );
  const sync = () => {
    const on = tocOpen();
    aside.dataset.toc = on ? "open" : "closed";
    open.setAttribute("aria-expanded", String(on));
  };
  const toggle = (on: boolean) => {
    setToc(on);
    sync();
    (on ? close : open).focus();
  };
  open.addEventListener("click", () => toggle(true));
  close.addEventListener("click", () => toggle(false));
  sync();
  return aside;
}

/** Brings a note into view in the Apuntes tab (from a search result or its mark in the margin). */
export function revealNote(note: HTMLElement): void {
  const root = note.closest<HTMLElement>(".lesson");
  if (!root) return;
  state.tab = "apuntes";
  setToc(true);
  apply(root);
  note.classList.add("found-note");
  note.scrollIntoView({ block: "center" });
}

/** The section in view, for "explícame esta sección". */
export const currentSection = () => state.section;

// Scroll: the bar steps aside going down and comes back going up or at the end; the syllabus marks the
// section in view. One listener for the whole app, looking up the lesson on the page each time.
let installed = false;
let lastY = 0;
let frame = 0;

function installOnce(): void {
  if (installed) return;
  installed = true;
  const topbar = document.getElementById("topbar");
  const measure = () => document.documentElement.style.setProperty("--topbar", `${topbar?.offsetHeight ?? 61}px`);
  measure();
  // Its height changes with the width and when its contents arrive (the bar renders after the page starts).
  if (topbar && typeof ResizeObserver === "function") new ResizeObserver(measure).observe(topbar);
  else window.addEventListener("resize", measure);
  // Crossing into narrow (or out of it) changes what "open" means: over the text, or beside it.
  matchMedia("(max-width: 900px)").addEventListener("change", () => {
    const lesson = document.querySelector<HTMLElement>(".lesson");
    if (lesson) apply(lesson);
  });
  window.addEventListener(
    "scroll",
    () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(onScroll);
    },
    { passive: true },
  );
  window.addEventListener("hashchange", () => {
    state.section = undefined;
    lastY = 0;
  });
}

function onScroll(): void {
  const lesson = document.querySelector<HTMLElement>(".lesson");
  if (!lesson) return;
  const y = window.scrollY;
  const bar = lesson.querySelector<HTMLElement>(".lesson-bar");
  const atEnd = window.innerHeight + y >= document.documentElement.scrollHeight - 120;
  if (bar) {
    if (atEnd || y < 80 || y < lastY - 6) bar.classList.remove("away");
    else if (y > lastY + 6) bar.classList.add("away");
  }
  lastY = y;

  // The section in view is the last one whose title went past the top third of the screen.
  const line = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--topbar")) || 61) + window.innerHeight * 0.3;
  let current: HTMLElement | undefined;
  for (const heading of lesson.querySelectorAll<HTMLElement>(".prose h2[id], .prose h3[id]")) {
    if (heading.getBoundingClientRect().top > line) break;
    current = heading;
  }
  const id = current?.id;
  if (id === state.section?.id) return;
  state.section = current ? { id: current.id, title: current.dataset.title ?? current.textContent ?? "" } : undefined;
  lesson.querySelectorAll<HTMLElement>(".syllabus-sections a").forEach((a) => (a.dataset.section === id ? a.setAttribute("aria-current", "location") : a.removeAttribute("aria-current")));
  const here = lesson.querySelector<HTMLElement>(".ask-section");
  if (here) here.textContent = state.section ? `«${state.section.title}»` : "";
}
