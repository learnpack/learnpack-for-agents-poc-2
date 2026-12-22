// Lección: "¿qué dice esto y qué hice yo?". The content in the program's language, the check with your
// last attempt inside it (the same card as in the chat, graded on the server), your notes in the margin,
// and the tutor in a panel beside it. The page around it (panels, bar) is in reading.ts.
import { Marked } from "marked";
import { ruleOrigin } from "../../ui/_shared/policy-rule.js";
import { lastExplanationCard, lastQuizCard, openForm, quizForm, type PastExplanation, type PastQuiz } from "../../ui/_shared/check-form.js";
import { get, post, put, type Body } from "../api.js";
import { checkFormBody, lessonCheckDeps } from "../check-deps.js";
import { noteComposer, noteItem, proposalItem } from "../notes-ui.js";
import { currentSection, icon, readingLayout, revealNote, setProposals } from "../reading.js";
import { tutorChat, tutorNameFor } from "../tutor-chat.js";
import { ago, caret, h, KIND, lessonHref, routeHref, surfaceChip, toast, unitMark } from "../ui.js";

// Package markdown is ours, but raw HTML never reaches the page.
const md = new Marked({ gfm: true, renderer: { html: () => "" } });

export async function lessonView(program: string, unit: string): Promise<HTMLElement> {
  // Landing here is evidence, as opening a unit in the chat: a reading counts as done.
  const d = await post(`/programs/${program}/units/${unit}/open`);
  const u = d.unit as Body;

  const content = h("div", { class: "prose" });
  content.innerHTML = await md.parse(u.content);
  anchorSections(content, u.sections as Body[]);
  marginNotes(content, d.notes as Body[]);

  const main = h(
    "article",
    { class: "lesson-main" },
    h(
      "div",
      { class: "reading-col" },
      h("p", { class: "crumbs small" }, h("a", { href: routeHref(program) }, d.program.title), h("span", { "aria-hidden": "true" }, "/"), h("span", {}, d.module.title)),
      h("h1", { class: "display lesson-title" }, u.title),
      h("p", { class: "lesson-meta small muted" }, [KIND[u.kind], u.minutes ? `${u.minutes} min` : null, u.role === "optional" ? "optional" : null].filter(Boolean).join(" · ")),
      (d.module.recommended_before as Body[]).length && d.status.status !== "completed"
        ? h("p", { class: "advice small" }, `Better first: ${(d.module.recommended_before as Body[]).map((r) => r.title).join(" and ")}. It's a recommendation: you can go on here.`)
        : null,
      u.objectives.length ? h("div", { class: "objectives" }, h("p", { class: "objectives-title" }, "When you finish, you will be able to"), h("ul", {}, ...u.objectives.map((o: string) => h("li", {}, o)))) : null,
      variantPicker(program, u),
      // A unit that is only a check (no reading) goes straight to it.
      u.content.trim() ? content : null,
      checkBlock(program, d),
    ),
  );

  return readingLayout({
    syllabus: syllabus(program, d),
    notes: notesTab(program, d, content),
    proposals: (d.proposed as Body[]).length,
    main,
    tutor: tutorPanel(program, d),
    tutorName: tutorNameFor(program, u.slug),
    bar: lessonBar(program, d),
  });
}

/**
 * Gives each rendered `##`/`###` heading the id the server computed for it, so a search result or a
 * note can point at a section. Matched in order and by text: a heading the server didn't count (one
 * inside a blockquote, say) is skipped instead of shifting every id after it.
 */
function anchorSections(content: HTMLElement, sections: Body[]): void {
  let next = 0;
  for (const heading of content.querySelectorAll<HTMLElement>("h2, h3")) {
    const s = sections[next];
    if (!s) break;
    if ((heading.textContent ?? "").trim() !== s.title) continue;
    heading.id = s.id;
    heading.dataset.title = s.title;
    next++;
  }
}

/** The module's units, and under the one you're in, its sections: the one in view is marked as you read. */
function syllabus(program: string, d: Body): HTMLElement {
  const u = d.unit as Body;
  const sections = (u.sections as Body[]).filter((x) => x.level <= 3);
  const list = sections.length
    ? h(
        "ol",
        { class: "syllabus-sections" },
        ...sections.map((x) => {
          const a = h("a", { href: `${lessonHref(program, u.slug)}/${x.id}`, class: `lvl${x.level}`, "data-section": x.id }, x.title);
          // Same page: scroll there without reloading the lesson (which would count as opening it again).
          a.addEventListener("click", (e) => {
            const heading = document.getElementById(x.id);
            if (!heading) return;
            e.preventDefault();
            heading.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
            history.replaceState(null, "", a.getAttribute("href"));
          });
          return h("li", {}, a);
        }),
      )
    : null;
  return h(
    "nav",
    { class: "syllabus", "aria-label": "Module syllabus" },
    h("a", { class: "syllabus-back small", href: routeHref(program) }, "‹ The whole path"),
    h("p", { class: "syllabus-program small muted" }, d.program.title),
    h("p", { class: "syllabus-module" }, d.module.title),
    h(
      "ol",
      { class: "syllabus-units" },
      ...(d.outline as Body[]).map((x) => {
        const here = x.slug === u.slug;
        return h(
          "li",
          { class: here ? "here" : "" },
          h("a", { href: lessonHref(program, x.slug), "aria-current": here ? "page" : undefined }, unitMark(x), h("span", {}, x.title)),
          here ? list : null,
        );
      }),
    ),
  );
}

/** Notes on a section sit in the margin next to it; a click opens them in the Apuntes tab. */
function marginNotes(content: HTMLElement, notes: Body[]): void {
  content.querySelectorAll(".margin-note").forEach((m) => m.remove());
  const bySection = new Map<string, Body[]>();
  for (const n of notes) if (n.section) bySection.set(n.section.id, [...(bySection.get(n.section.id) ?? []), n]);
  for (const [id, list] of bySection) {
    const heading = content.querySelector<HTMLElement>(`[id="${CSS.escape(id)}"]`);
    if (!heading) continue;
    const label = list.length === 1 ? "Your note" : `${list.length} notes`;
    const mark = h(
      "button",
      { class: "margin-note", type: "button", "aria-label": `${label} on «${heading.dataset.title}»: ${list[0].text}` },
      icon("note"),
      h("span", { class: "margin-text" }, list[0].text),
      h("span", { class: "margin-label" }, label),
    );
    mark.addEventListener("click", () => {
      const item = document.querySelector<HTMLElement>(`.toc [data-note-id="${CSS.escape(list[0].id)}"]`);
      if (!item) return;
      revealNote(item);
      window.setTimeout(() => item.classList.remove("found-note"), 2400);
    });
    heading.after(mark);
  }
}

/**
 * The learner's notes on this lesson, in the panel's Apuntes tab: what the tutor proposed first, then
 * what they kept, then a way to write one. A change redraws the tab and the margin.
 */
function notesTab(program: string, d: Body, content: HTMLElement): HTMLElement {
  const u = d.unit as Body;
  const tab = h("div", { class: "notes-tab" });
  const draw = (x: Body) => {
    const saved = x.notes as Body[];
    const proposed = x.proposed as Body[];
    tab.replaceChildren(
      ...[
        h("p", { class: "small muted" }, "What you save here, your tutor also sees when you study together."),
        proposed.length ? h("ul", { class: "notes" }, ...proposed.map((n) => proposalItem(n, { onChange: () => void redraw() }))) : null,
        saved.length
          ? h("ul", { class: "notes" }, ...saved.map((n) => noteItem(n, { onChange: () => void redraw(), sectionHref: lessonHref(program, u.slug) })))
          : h("p", { class: "small muted" }, "You have no notes on this lesson yet."),
        noteComposer({ program, unit: u.slug, sections: u.sections as Body[], inView: () => currentSection()?.id }, () => void redraw()),
        h("a", { class: "small all-notes", href: `#/apuntes/${program}` }, "See all your notes"),
      ].filter((x): x is HTMLElement => x !== null),
    );
    setProposals(tab.closest(".lesson"), proposed.length);
  };
  const redraw = async () => {
    const fresh = await get(`/programs/${program}/units/${u.slug}`);
    draw(fresh);
    marginNotes(content, fresh.notes as Body[]);
  };
  draw(d);
  return tab;
}

/**
 * Quizzes and open questions use the chat's own card. Once there is an attempt (here or with the tutor),
 * the card shows it: what you answered and whether it was right, with a way to try again.
 * Code runs in the IDE, which reports back.
 */
function checkBlock(program: string, d: Body): HTMLElement | null {
  const u = d.unit as Body;
  const w = d.work as Body;
  if (u.kind === "practice") return practiceBlock(program, u);
  if (u.kind === "project") return projectBlock(program, u);
  if (u.kind === "ide") {
    const last = (w.ide_results as Body[]).at(-1);
    return h(
      "section",
      { class: "check-zone" },
      h("h2", {}, "Code exercise"),
      h("p", {}, "The tests run in the LearnPack IDE. When they pass, your progress updates by itself, here and in your chat."),
      last
        ? h("p", { class: "past-meta small" }, h("strong", { class: last.passed ? "pass" : "retry" }, last.passed ? "Last result: tests passing" : "Last result: tests failing"), h("span", { class: "muted" }, ago(last.at)))
        : null,
      starterFiles(u),
      u.ide_url ? h("a", { class: "btn primary", href: u.ide_url, target: "_blank", rel: "noopener" }, "Open the exercise") : null,
    );
  }
  if (!d.check) return null;

  const quiz = d.check.kind === "quiz";
  const zone = h("section", { class: "check-zone" });
  // Answering marks the zone, so a live redraw doesn't pull the check out from under the learner.
  zone.addEventListener("click", () => (zone.dataset.touched = "1"));
  zone.addEventListener("input", () => (zone.dataset.touched = "1"));
  // The card says how many questions there are; the heading only names the moment.
  const intro = h("div", { class: "check-intro" }, h("h2", {}, quiz ? "Check what you know" : "Explain it in your own words"));

  // The check, ready to answer. The attempt starts on the server when the learner sends it, so opening
  // the page doesn't leave an attempt behind; it opens on the version the page shows (web/check-deps.ts).
  const form = () => {
    const body = checkFormBody(u as { slug: string; title: string }, d.check);
    const deps = lessonCheckDeps({ program, unit: u.slug, contentRef: body.content_ref }, { get, post }, (result) => {
      // In the chat the result card is how you see your progress. Here the page shows it: the
      // lesson redraws with the check done (or what to review) and the syllabus up to date.
      const earned = (result.new_achievements ?? []) as Body[];
      if (earned.length) toast(earned.length === 1 ? `New achievement: ${earned[0].title}` : `New achievements: ${earned.map((a) => a.title).join(" and ")}`);
      window.dispatchEvent(new CustomEvent("lp:redraw"));
    });
    return quiz ? quizForm(body, deps) : openForm(body, deps);
  };

  // With a past attempt, that comes first (what you answered), and trying again is a click away.
  const done = d.status.status === "completed";
  const again = h("button", { class: "btn primary", type: "button" }, done ? (quiz ? "Do it again" : "Write it again") : "Retry");
  again.addEventListener("click", () => zone.replaceChildren(intro, form()));
  const lastQuiz = (w.attempts as Body[]).at(-1);
  const lastExplanation = (w.explanations as Body[]).at(-1);
  const when = (x: Body) => [surfaceChip(x.surface), h("span", {}, ago(x.at))];
  if (quiz && lastQuiz) zone.append(intro, lastQuizCard(u.title, lastQuiz as PastQuiz, when(lastQuiz), [again]));
  else if (!quiz && lastExplanation) zone.append(intro, lastExplanationCard(u.title, lastExplanation as PastExplanation, when(lastExplanation), [again]));
  else zone.append(intro, form());
  return zone;
}

/** A practice isn't graded here yet: it says so, and the learner marks it done ("I did it"). */
function practiceBlock(program: string, u: Body): HTMLElement {
  const done = h("button", { class: "btn primary", type: "button" }, "I did it");
  done.addEventListener("click", () => void act(done, () => post(`/programs/${program}/units/${u.slug}/done`)));
  return h(
    "section",
    { class: "check-zone" },
    h("h2", {}, "Practice"),
    h(
      "p",
      {},
      u.exercise?.entry
        ? "This practice isn't graded here yet: do it in your editor and mark it when you finish."
        : "It is done in another tool and can't be graded from here: mark it when you finish.",
    ),
    starterFiles(u),
    u.reported_at
      ? h("p", { class: "past-meta small" }, h("strong", { class: "pass" }, "Marked as done"), h("span", { class: "muted" }, ago(u.reported_at)))
      : done,
  );
}

/** A project is delivered as a link to the learner's work: it counts as done, and a mentor reviews it later. */
function projectBlock(program: string, u: Body): HTMLElement {
  const p = u.project as Body;
  const delivered = p.delivered as Body | null;
  const input = h("input", { type: "url", required: "", placeholder: "https://github.com/…", "aria-label": "Link to your repository", class: "deliver-url" }) as HTMLInputElement;
  const send = h("button", { class: "btn primary", type: "submit" }, delivered ? "Submit again" : "Submit");
  const form = h("form", { class: "deliver" }, input, send);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    void act(send, () => post(`/programs/${program}/units/${u.slug}/deliver`, { url: input.value }));
  });
  return h(
    "section",
    { class: "check-zone" },
    h("h2", {}, "Submission"),
    h("p", {}, "Submit it with the link to your repository. It counts as done when you submit it; a mentor reviews it later."),
    p.template_url ? h("a", { class: "small", href: p.template_url, target: "_blank", rel: "noopener" }, "Project template") : null,
    delivered
      ? h(
          "p",
          { class: "past-meta small" },
          h("strong", { class: "pass" }, "Submitted"),
          h("a", { href: delivered.url, target: "_blank", rel: "noopener" }, delivered.url),
          h("span", { class: "muted" }, `${ago(delivered.at)} · mentor review pending`),
        )
      : null,
    form,
  );
}

/** A project on the learner's company: they pick it once and every milestone shows that company's context. */
function variantPicker(program: string, u: Body): HTMLElement | null {
  const v = u.variants as Body | null;
  if (!v) return null;
  const options = v.options as Body[];
  const chosen = options.find((o) => o.key === v.chosen);
  const buttons = options.map((o) => {
    const b = h("button", { class: `btn small ${o.key === v.chosen ? "primary" : "ghost"}`, type: "button", "aria-pressed": String(o.key === v.chosen) }, o.title);
    b.addEventListener("click", () => void act(b, () => put(`/programs/${program}/choices/${v.set}`, { option: o.key })));
    return b;
  });
  return h(
    "section",
    { class: "variant-picker" },
    chosen
      ? h("p", { class: "small" }, "You work for ", h("strong", {}, chosen.title), ". What follows is your company's context.")
      : h("p", { class: "small" }, "This project is about your company. Choose one to see its context:"),
    h("div", { class: "variant-options" }, ...buttons),
  );
}

/** The files an exercise starts from, to read before opening the editor. */
function starterFiles(u: Body): HTMLElement | null {
  const files = (u.exercise?.files ?? []) as Body[];
  if (!files.length) return null;
  return h("div", { class: "starter-files" }, ...files.map((f) => h("details", {}, h("summary", { class: "small" }, `Starter file: ${f.path}`), h("pre", {}, h("code", {}, f.text)))));
}

/** Sends, then redraws the lesson with what changed; a refusal (a bad link) is said, not swallowed. */
async function act(button: HTMLElement, send: () => Promise<Body>): Promise<void> {
  button.setAttribute("disabled", "");
  try {
    await send();
    window.dispatchEvent(new CustomEvent("lp:redraw"));
  } catch (err) {
    toast((err as Error).message);
    button.removeAttribute("disabled");
  }
}

/**
 * The tutor's panel: a chat with the tutor the institution embeds (Rigobot), under what an AI may do here. The
 * learner's own agent stays a click away (the same session code as before, in a new chat).
 */
function tutorPanel(program: string, d: Body): HTMLElement {
  const u = d.unit as Body;
  return tutorChat({ program, unit: u.slug, codeAsk: Boolean(u.exercise) || ["ide", "practice", "project"].includes(u.kind), policy: aiPolicyLine(d.ai_policy as Body | undefined) });
}

/**
 * What an AI may do on this lesson, decided by the learner's institution, and why: the rule's origin as the server
 * worded it (the same block as the chat's help card). It folds to one line, to leave the chat its room; this
 * browser remembers the choice from lesson to lesson.
 */
function aiPolicyLine(p: Body | undefined): HTMLElement | null {
  if (!p) return null;
  const toggle = h(
    "button",
    { class: "ai-policy-toggle", type: "button", "aria-controls": "ai-policy-why" },
    h("span", { class: "ai-policy-text" }, "Here the AI can: ", h("strong", {}, p.allowed_text), "."),
    caret(),
  );
  const why = h("details", { id: "ai-policy-why" }, h("summary", {}, "Why?"), ruleOrigin(p.origin as Body));
  const card = h("div", { class: "ai-policy small" }, toggle, why);
  const show = (open: boolean) => {
    card.classList.toggle("folded", !open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.title = open ? "Fold" : "See it all, and why";
    why.hidden = !open;
  };
  show(policyOpen());
  toggle.addEventListener("click", () => {
    const open = card.classList.contains("folded");
    show(open);
    try {
      localStorage.setItem(POLICY_FOLD, open ? "open" : "folded");
    } catch {
      /* the choice lasts until reload */
    }
  });
  return card;
}

const POLICY_FOLD = "lp-web-ai-policy";
function policyOpen(): boolean {
  try {
    return localStorage.getItem(POLICY_FOLD) !== "folded";
  } catch {
    return true;
  }
}

/** Previous and next, and where you are. It steps aside while you read (see reading.ts). */
function lessonBar(program: string, d: Body): HTMLElement {
  const end = (cls: string, label: string, x: Body | null) =>
    x ? h("a", { class: cls, href: lessonHref(program, x.slug) }, h("span", { class: "small muted" }, label), h("span", { class: "bar-title" }, x.title)) : h("span", { class: cls });
  return h(
    "nav",
    { class: "lesson-bar", "aria-label": "Previous and next unit" },
    end("bar-prev", "‹ Previous", d.prev),
    h("div", { class: "bar-here" }, h("span", { class: "bar-title" }, d.unit.title), h("span", { class: "small muted" }, d.module.title)),
    end("bar-next", "Next ›", d.next),
  );
}
