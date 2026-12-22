// ⌘K: search everything the learner can study, section by section, and their notes. Results say where
// each thing lives and how far the learner is; Enter opens the lesson at that section. When search
// isn't enough, the question goes to the tutor.
import { get, type Body } from "./api.js";
import { h, lessonHref, tutorButton, unitMark } from "./ui.js";

type Filter = { seen?: "seen" | "unseen"; kind?: "notes"; program?: string };

const FILTERS: { label: string; filter: Filter }[] = [
  { label: "All", filter: {} },
  { label: "Not seen", filter: { seen: "unseen" } },
  { label: "Seen", filter: { seen: "seen" } },
  { label: "Your notes", filter: { kind: "notes" } },
];

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
export const SEARCH_SHORTCUT = isMac ? "⌘K" : "Ctrl K";

let overlay: HTMLElement | null = null;

/** ⌘K / Ctrl+K anywhere opens it; Esc or a click outside closes it. */
export function installSearch(): void {
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (overlay) closeSearch();
      else openSearch();
    }
  });
}

export function openSearch(): void {
  if (overlay) return;
  const [, view, program] = location.hash.split("/");
  const here = (view === "ruta" || view === "leccion") && program ? program : undefined;

  const input = h("input", { type: "search", class: "search-input", placeholder: "Search for a topic, an exercise or a note", "aria-label": "Search", autocomplete: "off" }) as HTMLInputElement;
  const list = h("div", { class: "search-results", role: "listbox", "aria-label": "Results" });
  const status = h("p", { class: "search-status small muted", "aria-live": "polite" });
  let active = 0;
  let current: Filter = {};
  let onlyHere = false;
  let ticket = 0;
  let timer = 0;

  const chips = h("div", { class: "search-chips", role: "group", "aria-label": "Filters" });
  const chipButtons = FILTERS.map(({ label, filter }) => {
    const b = h("button", { type: "button", class: "chip-filter", "aria-pressed": String(label === "All") }, label);
    b.addEventListener("click", () => {
      current = filter;
      chipButtons.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      void run();
    });
    return b;
  });
  chips.append(...chipButtons);
  if (here) {
    const b = h("button", { type: "button", class: "chip-filter here", "aria-pressed": "false" }, "Only this program");
    b.addEventListener("click", () => {
      onlyHere = !onlyHere;
      b.setAttribute("aria-pressed", String(onlyHere));
      void run();
    });
    chips.append(b);
  }

  const items = () => [...list.querySelectorAll<HTMLAnchorElement>(".search-item")];
  const highlight = (i: number) => {
    const all = items();
    if (!all.length) return;
    active = (i + all.length) % all.length;
    all.forEach((el, j) => el.setAttribute("aria-selected", String(j === active)));
    all[active].scrollIntoView({ block: "nearest" });
  };

  async function run(): Promise<void> {
    const q = input.value.trim();
    const mine = ++ticket;
    if (q.length < 2) {
      list.replaceChildren();
      status.textContent = "Type at least two letters. It searches all your programs and your notes.";
      return;
    }
    const params = new URLSearchParams({ q, limit: "30" });
    if (current.seen) params.set("seen", current.seen);
    if (current.kind) params.set("kind", current.kind);
    if (onlyHere && here) params.set("program", here);
    const { results } = await get(`/search?${params}`);
    if (mine !== ticket) return;
    render(q, results as Body[]);
  }

  function render(q: string, results: Body[]): void {
    const groups = new Map<string, Body[]>();
    for (const r of results) {
      const key = r.unit ? `${r.program.slug}/${r.unit.slug}` : `${r.program.slug}/`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(r);
    }
    status.textContent = results.length ? `${results.length === 30 ? "First 30" : results.length} result${results.length === 1 ? "" : "s"}` : `We couldn't find «${q}».`;
    list.replaceChildren(
      ...[...groups.values()].map((rs) => group(rs)),
      h(
        "div",
        { class: "search-tutor" },
        h("p", { class: "small muted" }, results.length ? "Not what you were looking for?" : "Try other words, or ask your tutor: it helps you find it or understand it."),
        tutorButton(`Ask my tutor about «${q}»`, { program: here ?? results[0]?.program.slug, ask: q }, "secondary"),
      ),
    );
    active = 0;
    highlight(0);
  }

  function group(all: Body[]): HTMLElement {
    const first = all[0];
    // A section that only matched by its lesson's title adds nothing next to one that shows the words.
    const shown = all.filter((r) => r.kind === "note" || (r.snippet as Body[]).some((s) => s.hit));
    const rs = shown.length ? shown : [first];
    return h(
      "section",
      { class: "search-group" },
      h(
        "header",
        { class: "search-group-head" },
        first.unit ? unitMark({ status: first.status, failed_attempts: first.failed_attempts }) : null,
        h("strong", {}, first.unit?.title ?? "General notes"),
        h("span", { class: "small muted" }, [first.program.title, first.module?.title].filter(Boolean).join(" › ")),
        first.also_in.length ? h("span", { class: "small muted" }, `Also in ${first.also_in.map((p: Body) => p.title).join(", ")}`) : null,
      ),
      ...rs.map((r) => item(r)),
    );
  }

  function item(r: Body): HTMLElement {
    // The landing page marks what was searched, and opens the note if the result is one.
    const context = `?${new URLSearchParams({ q: input.value.trim(), ...(r.note ? { apunte: r.note.id } : {}) })}`;
    const href = r.unit ? `${lessonHref(r.program.slug, r.unit.slug)}/${r.section?.id ?? "-"}${context}` : `#/apuntes${context}`;
    const a = h(
      "a",
      { class: `search-item${r.kind === "note" ? " note" : ""}`, href, role: "option" },
      h("span", { class: "search-item-title" }, r.kind === "note" ? (r.note?.source === "tutor" ? "Your note (proposed by your tutor)" : "Your note") : r.section ? `§ ${r.section.title}` : "At the start of the lesson"),
      snippet(r.snippet as Body[]),
    );
    a.addEventListener("click", () => closeSearch());
    return a;
  }

  input.addEventListener("input", () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void run(), 150);
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      highlight(active + (e.key === "ArrowDown" ? 1 : -1));
    } else if (e.key === "Enter") {
      const target = items()[active];
      if (target) {
        e.preventDefault();
        closeSearch();
        location.hash = target.getAttribute("href")!;
      }
    } else if (e.key === "Escape") closeSearch();
  });

  const box = h(
    "div",
    { class: "search-box", role: "dialog", "aria-modal": "true", "aria-label": "Search your programs" },
    h("div", { class: "search-field" }, input, h("kbd", { class: "small" }, "Esc")),
    chips,
    status,
    list,
  );
  overlay = h("div", { class: "search-overlay" }, box);
  overlay.addEventListener("mousedown", (e) => {
    if (e.target === overlay) closeSearch();
  });
  document.body.append(overlay);
  document.body.classList.add("search-open");
  status.textContent = "It searches all your programs and your notes.";
  input.focus();
}

export function closeSearch(): void {
  overlay?.remove();
  overlay = null;
  document.body.classList.remove("search-open");
}

/** The index marks what matched; it becomes <mark> here, never HTML from the server. */
function snippet(parts: Body[]): HTMLElement | null {
  if (!parts.length) return null;
  return h("span", { class: "search-snippet small" }, ...parts.map((p) => (p.hit ? h("mark", {}, p.text) : document.createTextNode(p.text))));
}
