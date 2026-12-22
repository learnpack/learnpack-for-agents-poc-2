// The study UI (POC), branded with the learner's institution. Three screens over the REST adapter, and a live
// "behind the scenes" drawer.
import "../ui/_shared/base.css";
import "../ui/_shared/route.css";
import "../ui/_shared/policy-rule.css";
import "./styles.css";
import { get, isQuiet, learner, liveEvents, setLearner, staffSession, studioEvents, studioGet, type Body } from "./api.js";
import { lineIcon } from "../ui/_shared/icons.js";
import { caret, h, initials, popover, toast } from "./ui.js";
import { backstageEntry, backstageNames, backstagePanel, backstageScope, rigobotTurnEntry } from "./views/backstage.js";
import { RIGOBOT_TURN_EVENT, TurnLog, type RigobotTurn } from "./rigobot-turn.js";
import { lessonView } from "./views/lesson.js";
import { notesView } from "./views/notes.js";
import { clearOnInteraction, highlightTerms, introNodes, sectionNodes } from "./highlight.js";
import { revealNote } from "./reading.js";
import { installSearch, openSearch, SEARCH_SHORTCUT } from "./search.js";
import { routeView } from "./views/route.js";
import { studioView } from "./views/studio.js";
import { todayView } from "./views/today.js";

const app = document.getElementById("app")!;
const topbar = document.getElementById("topbar")!;
const drawer = document.getElementById("backstage")!;
const feed = h("ol", { class: "bs-feed" });

// Theme: the system's by default, the learner's choice when they pick one (like 4Geeks' sun button).
const THEME = "lp-web-theme";
function applyTheme(theme: string | null): void {
  if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
}
try {
  applyTheme(localStorage.getItem(THEME));
} catch {
  applyTheme(null);
}

function switchTheme(): void {
  const dark = document.documentElement.dataset.theme ? document.documentElement.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  const next = dark ? "light" : "dark";
  applyTheme(next);
  try {
    localStorage.setItem(THEME, next);
  } catch {
    /* the choice lasts until reload */
  }
}

async function renderTopbar(): Promise<void> {
  // A learner is a User of one tenant: the institution the demo shows is theirs.
  const { tenants } = (await get("/tenants")) as { tenants: Body[] };
  const tenant = tenants.find((t) => (t.learners as Body[]).some((l) => l.id === learner())) ?? tenants[0];
  document.title = tenant.name;
  const theme = h("button", { class: "icon-btn", type: "button", "aria-label": "Switch between light and dark theme" }, h("span", { class: "sun", "aria-hidden": "true" }));
  theme.addEventListener("click", switchTheme);
  const backstage = h("button", { class: "bs-toggle", type: "button", "aria-expanded": "false", "aria-controls": "backstage", "aria-label": "Behind the scenes", title: "Behind the scenes" }, h("span", { class: "pulse", "aria-hidden": "true" }), h("span", { class: "tool-label" }, "Behind the scenes"));
  backstage.addEventListener("click", () => toggleDrawer(backstage));

  // In the studio the identity is the staff person's (its own header says who): the learner's brand and pickers
  // step aside, so one screen never shows two institutions.
  topbar.replaceChildren(
    h("a", { class: "brand", href: "#/", "aria-label": `${tenant.name}, home` }, h("span", { class: "brand-tenant" }, tenant.name), h("span", { class: "brand-studio" }, "LearnPack")),
    h("nav", { class: "nav" }, ...NAV.map(([key, href, label]) => h("a", { href, "data-nav": key }, label))),
    navMenu(),
    h("div", { class: "top-tools" }, searchButton(), backstage, h("span", { class: "demo-pickers" }, demoPicker(tenants, tenant)), theme),
  );
  markNav();
}

/** The four places: links in a wide bar, a menu named after where you are in a narrow one. */
const NAV = [
  ["hoy", "#/", "Today"],
  ["ruta", "#/ruta", "Programs"],
  ["apuntes", "#/apuntes", "Notes"],
  ["studio", "#/studio", "Studio"],
] as const;

function currentNav(): string {
  const view = location.hash.split("?")[0].split("/")[1];
  return view === "ruta" || view === "leccion" ? "ruta" : view === "apuntes" || view === "studio" ? view : "hoy";
}

/** On a phone the theme switch moves in here too, so the bar fits in one row. */
function navMenu(): HTMLElement {
  const button = h("button", { class: "nav-menu-btn", type: "button", "aria-label": "Sections" }, lineIcon("menu", 18), h("span", { class: "nav-current" }), caret()) as HTMLButtonElement;
  const theme = h("button", { class: "pop-item menu-theme", type: "button" }, "Light or dark theme");
  theme.addEventListener("click", switchTheme);
  const wrap = popover(button, () => h("div", { class: "pop-list" }, ...NAV.map(([key, href, text]) => h("a", { class: "pop-item", href, "aria-current": key === currentNav() ? "page" : undefined }, text)), theme));
  wrap.classList.add("nav-menu");
  return wrap;
}

/** Which place is lit: the link in the bar, and the menu's name. */
function markNav(): void {
  const on = currentNav();
  topbar.querySelectorAll<HTMLAnchorElement>("[data-nav]").forEach((n) => n.classList.toggle("on", n.dataset.nav === on));
  const label = topbar.querySelector(".nav-current");
  if (label) label.textContent = NAV.find(([key]) => key === on)?.[2] ?? "";
}

/**
 * Who the demo is showing: the institution, and its learner. One button, so the bar keeps its room for the product.
 * Each learner comes with who they are and what they want, which is what you tell the audience; switching
 * institution opens its first learner (the same content, another tenant).
 */
function demoPicker(tenants: Body[], tenant: Body): HTMLElement {
  const learners = tenant.learners as Body[];
  const current = learners.find((l) => l.id === learner()) ?? learners[0];
  const name = current?.name ?? tenant.name;
  const face = (who: string, cls = "who-face") => h("span", { class: cls, "aria-hidden": "true" }, initials(who));
  const open = (id: string) => {
    setLearner(id);
    location.hash = "#/";
    location.reload();
  };
  const button = h(
    "button",
    { class: "who", type: "button", "aria-label": `Demo: ${name}, from ${tenant.name}. Switch`, title: `${name} · ${tenant.name}` },
    h("span", { class: "who-tag" }, "Demo"),
    face(name),
    h("span", { class: "who-name" }, name),
    caret(),
  ) as HTMLButtonElement;
  return popover(
    button,
    () =>
      h(
        "div",
        { class: "who-menu" },
        h("p", { class: "pop-label small muted" }, "Institution"),
        ...tenants.map((t) => {
          const its = t.learners as Body[];
          const count = its.length === 1 ? "1 learner" : `${its.length} learners`;
          const pick = h(
            "button",
            { class: "who-card", type: "button", "aria-current": t.id === tenant.id ? "true" : undefined, disabled: its.length === 0 },
            face(t.name, "who-face inst-face"),
            h("span", { class: "who-text" }, h("strong", {}, t.name), h("span", { class: "small muted" }, count)),
          );
          pick.addEventListener("click", () => {
            if (t.id !== tenant.id && its.length) open(its[0].id);
          });
          return pick;
        }),
        h("p", { class: "pop-label small muted" }, `${tenant.name} learner`),
        ...learners.map((l) => {
          const pick = h("button", { class: "who-card", type: "button", "aria-current": l.id === current?.id ? "true" : undefined }, face(l.name), h("span", { class: "who-text" }, h("strong", {}, l.name), h("span", { class: "small muted" }, l.goal)));
          pick.addEventListener("click", () => {
            if (l.id !== current?.id) open(l.id);
          });
          return pick;
        }),
      ),
    "end",
  );
}

function searchButton(): HTMLElement {
  const button = h("button", { class: "search-open-btn", type: "button", "aria-keyshortcuts": "Control+K Meta+K", title: "Search" }, lineIcon("search", 16), h("span", { class: "tool-label" }, "Search"), h("kbd", {}, SEARCH_SHORTCUT));
  button.addEventListener("click", () => openSearch());
  return button;
}

function toggleDrawer(button: HTMLElement): void {
  const open = drawer.hidden === true;
  drawer.hidden = !open as boolean;
  button.setAttribute("aria-expanded", String(open));
  document.body.classList.toggle("drawer-open", open);
}

drawer.append(
  ...backstagePanel(feed, () => {
    const button = topbar.querySelector<HTMLElement>(".bs-toggle");
    if (button) toggleDrawer(button);
  }),
);

// Router ----------------------------------------------------------------------------------------

let rendering = 0;
async function render(opts: { keepScroll?: boolean } = {}): Promise<void> {
  const ticket = ++rendering;
  // "#/leccion/p/u/section?q=…&apunte=…": the part after "?" is where the learner came from (search).
  const [path, query = ""] = location.hash.split("?");
  const [, view, a, b, rawSection] = path.split("/");
  const section = rawSection === "-" ? undefined : rawSection;
  const y = window.scrollY;
  let el: HTMLElement;
  try {
    if (view === "leccion" && a && b) el = await lessonView(a, b);
    else if (view === "ruta") el = await routeView(a ?? ((await get("/me")).primary?.slug as string));
    else if (view === "apuntes") el = await notesView(a);
    else if (view === "studio") el = await studioView([a, b]);
    else el = await todayView();
  } catch (err) {
    el = h("div", { class: "error" }, h("h1", {}, "We couldn't find this page"), h("p", {}, (err as Error).message), h("a", { class: "btn secondary", href: "#/" }, "Go to Today"));
  }
  if (ticket !== rendering) return;
  app.replaceChildren(el);
  // Reading a lesson is a white page edge to edge; the other screens sit on the canvas. Programas and
  // Apuntes also span the window, with the programs panel against the left edge like the syllabus.
  document.body.classList.toggle("reading", el.classList.contains("lesson"));
  document.body.classList.toggle("edge", el.classList.contains("with-programs"));
  document.body.classList.toggle("studio-mode", view === "studio");
  deferred = false;
  markNav();
  connectFeed();
  window.scrollTo(0, opts.keepScroll ? y : 0);
  // A deep link to one section of a lesson: #/leccion/<program>/<unit>/<section>.
  if (view === "leccion" && section && !opts.keepScroll) document.getElementById(decodeURIComponent(section))?.scrollIntoView();
  if (query && !opts.keepScroll) landFromSearch(new URLSearchParams(query), section);
}

/**
 * Arriving from a search result: open and show the note, or mark the searched words in the section.
 * The context then leaves the URL, so a reload shows the page as it is, without marks.
 */
function landFromSearch(params: URLSearchParams, section?: string): void {
  const q = params.get("q") ?? "";
  const noteId = params.get("apunte");
  if (noteId) {
    const note = app.querySelector<HTMLElement>(`[data-note-id="${CSS.escape(noteId)}"]`);
    if (note) {
      revealNote(note);
      highlightTerms([note], q);
    }
  } else if (section) {
    const heading = document.getElementById(decodeURIComponent(section));
    if (heading) {
      heading.classList.add("found-heading");
      highlightTerms(sectionNodes(heading), q);
    }
  } else {
    // A result at the start of the lesson, before any section heading.
    const prose = app.querySelector(".lesson .prose");
    if (prose) highlightTerms(introNodes(prose), q);
  }
  const url = new URL(location.href);
  url.hash = location.hash.split("?")[0].replace(/\/-$/, "");
  history.replaceState(null, "", url);
  clearOnInteraction();
}

window.addEventListener("hashchange", () => void render());
// A view asks to be drawn again in place (a check sent in the lesson), keeping the scroll.
window.addEventListener("lp:redraw", () => void render({ keepScroll: true }));

// Live: progress made in the chat shows up here without reloading ------------------------------
// "Behind the scenes" follows the screen: in the studio, its institution's content events and its creator's agent;
// everywhere else, the learner's. It reconnects when the route or the studio's person changes.

const REFRESH_ON = new Set(["check_graded", "achievement_earned", "module_completed", "note_proposed", "note_saved", "note_discarded", "note_edited", "note_deleted", "unit_skipped", "ide_tests_reported", "unit_opened"]);
const STUDIO_REFRESH_ON = new Set(["proposal_drafted", "proposal_ready_for_acceptance", "proposal_accepted", "proposal_rejected", "proposal_withdrawn", "acceptance_denied", "version_published", "usage_signal_raised"]);
let pending = 0;
let feedKey = "";
/** Rigobot's turns this page saw, per learner, for the feed to show again after a navigation. */
const rigobotTurns = new TurnLog();
let closeFeed: (() => void) | null = null;
/** A studio redraw skipped because someone was typing or acting: it happens once they stop. */
let deferred = false;

/**
 * Whether redrawing now would pull something out from under the person: a check being answered, a note being
 * edited, the tutor's panel answering, a studio action half done, a text box in use or with text typed in it.
 */
function inUse(): boolean {
  if (app.querySelector(".check-zone[data-touched], .note-editor, .tutor-chat[data-busy], .studio-actions[data-busy]")) return true;
  if (document.activeElement?.tagName === "TEXTAREA") return true;
  return [...app.querySelectorAll<HTMLTextAreaElement>(".studio-actions textarea")].some((t) => t.value.trim() !== "");
}

function redrawSoon(): void {
  window.clearTimeout(pending);
  pending = window.setTimeout(() => void render({ keepScroll: true }), 350);
}

/** The skipped redraw, once nothing is in use any more (a text box left empty, an action that ended). */
function flushDeferred(): void {
  if (deferred && !inUse()) redrawSoon();
}
// focusout fires before focus moves on: look once it has.
app.addEventListener("focusout", () => window.setTimeout(flushDeferred, 0));
window.addEventListener("lp:idle", flushDeferred);

function onLive(studio: boolean) {
  return (type: "domain_event" | "agent_action", data: Body) => {
    placeInFeed(backstageEntry(type, data));
    if (type === "agent_action") document.body.classList.add("agent-active");
    if (type !== "domain_event" || !(studio ? STUDIO_REFRESH_ON : REFRESH_ON).has(data.type)) return;
    // Right after our own write its events come back: the action redraws by itself. In the studio someone else's
    // event in that moment isn't lost: it waits for the quiet to end (a redraw of our own meanwhile clears it).
    if (isQuiet()) {
      if (studio) {
        deferred = true;
        window.setTimeout(flushDeferred, 2600);
      }
      return;
    }
    if (data.type === "achievement_earned") toast(`New achievement: ${data.payload.title}`);
    // Don't pull a check out from under the learner while they're answering one here, nor the tutor's panel while
    // it is answering (its calls are live events too), nor a studio action or a note someone is typing. In the
    // studio the redraw is kept for when they stop, so the page doesn't stay behind the server.
    if (inUse()) {
      if (studio) deferred = true;
      return;
    }
    redrawSoon();
  };
}

function connectFeed(): void {
  const inStudio = location.hash.startsWith("#/studio");
  const studio = inStudio ? staffSession() : null;
  const key = inStudio ? `studio:${studio ?? ""}` : `learner:${learner()}`;
  if (key === feedKey) return;
  feedKey = key;
  closeFeed?.();
  closeFeed = null;
  feed.replaceChildren();
  // Rigobot's turns aren't in LearnPack's replay: the ones this page saw for this learner come back (newest first).
  if (!inStudio) feed.append(...rigobotTurns.of(learner()).map(rigobotTurnEntry));
  backstageScope(inStudio ? "studio" : "learner");
  // In the studio without a person yet, there is no feed to follow.
  if (studio) {
    closeFeed = studioEvents(studio, onLive(true));
    // The feed names people by id: the studio's staff directory gives their names.
    studioGet("/staff")
      .then(({ tenants }) => backstageNames(Object.fromEntries((tenants as Body[]).flatMap((t) => (t.people as Body[]).map((p) => [p.user, p.name])))))
      .catch(() => {
        /* without names, the feed shows ids */
      });
  }
  else if (!inStudio) closeFeed = liveEvents(onLive(false));
}

// A Rigobot turn ended in the lesson's chat: what it used goes to the learner's feed (Rigobot said it; LearnPack
// never records it), and only while the drawer follows that learner. Kept for when the feed is rebuilt.
window.addEventListener(RIGOBOT_TURN_EVENT, (e) => {
  const turn = (e as CustomEvent<RigobotTurn>).detail;
  if (!turn) return;
  rigobotTurns.add(turn);
  if (feedKey !== `learner:${turn.learner}`) return;
  placeInFeed(rigobotTurnEntry(turn));
});

/**
 * Newest first, by each entry's time: a live entry goes on top, but the feed's replay after a navigation lands under
 * the Rigobot turns kept here that are newer than it. ISO times in UTC compare as text.
 */
function placeInFeed(entry: HTMLElement): void {
  const at = (el: Element) => el.querySelector("time")?.getAttribute("datetime") ?? "";
  const mine = at(entry);
  const older = [...feed.children].find((el) => at(el) <= mine);
  feed.insertBefore(entry, older ?? null);
  while (feed.children.length > 60) feed.lastElementChild?.remove();
}

// The studio's person changed (picked, or the session expired): its feed is another one.
window.addEventListener("lp:staff", () => connectFeed());

installSearch();
await renderTopbar();
await render();
