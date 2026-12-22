// The check card: a quiz one question per step, or open questions, and the graded result.
// One piece for every surface: the chat card sends through MCP, the 4Geeks web through REST.
import { h, plural, rich } from "./dom.js";
import { achievementIcon } from "./icons.js";
import "./check-form.css";

export type Body = Record<string, any>;

export interface Question {
  n: number;
  prompt: string;
  options: { n: number; text: string }[];
}
interface Prompt {
  n: number;
  prompt: string;
  /** The shortest real answer for this question (8 words unless the question asks for less). */
  min_words?: number;
}

export interface CheckDeps {
  /** Grades on the server; null when it couldn't be sent. */
  send(attemptId: string, answers: Record<string, number | string>): Promise<Body | null>;
  /** What to add under a result the learner submitted here (the chat prepares a message for the tutor). */
  afterSubmit?(result: Body): HTMLElement[];
  /** A new attempt on the current version of the unit (its start_check body); null when it couldn't be opened. */
  restart?(unit: string): Promise<Body | null>;
}

/** The server closed the attempt because the piece got a new version while it was open (submit_check's answer). */
export function contentChanged(result: Body | null | undefined): boolean {
  return result?.action_required === "content_changed";
}

/**
 * The attempt can't be graded: the questions changed while it was open. Said plainly. When the learner sent it from
 * this card, the card can open the new attempt itself (`deps.restart`); when the tutor sent it, the tutor opens it.
 */
export function contentChangedCard(title: string, unit: string | undefined, deps: CheckDeps): HTMLElement {
  const restart = h("button", { class: "primary", type: "button" }, "Start again") as HTMLButtonElement;
  const status = h("span", { class: "small muted" });
  const card = h(
    "section",
    { class: "card" },
    header(title, "There is a new version"),
    h("p", { class: "verdict retry" }, "This check changed while you were answering it, so this attempt wasn't graded. Start a new one with the current questions."),
    deps.restart && unit ? h("footer", { class: "actions" }, status, restart) : h("p", { class: "small muted" }, "Your tutor opens a new one for you."),
  );
  restart.addEventListener("click", async () => {
    restart.disabled = true;
    restart.textContent = "Opening…";
    const fresh = unit ? await deps.restart?.(unit) : null;
    if (fresh?.questions) return void card.replaceWith(quizForm(fresh, deps));
    if (fresh?.prompts) return void card.replaceWith(openForm(fresh, deps));
    restart.disabled = false;
    restart.textContent = "Start again";
    status.textContent = "Couldn't open it. Ask your tutor to open it again.";
  });
  return card;
}

const MIN_WORDS = 8;
const ADVANCE_MS = 380;

/**
 * One question per step. Picking an option moves on to the next unanswered question after a short
 * pause (so the choice is seen); the step strip on top jumps anywhere; Send appears on the last step.
 * Keys: 1–9 pick an option, ←/→ move between questions.
 */
export function quizForm(body: Body, deps: CheckDeps): HTMLElement {
  const questions = body.questions as Question[];
  const answers = new Map<number, number>();
  let index = 0;
  let timer = 0;

  const stepButtons = questions.map((q, i) => {
    const b = h("button", { class: `step${i >= questions.length / 2 ? " tip-end" : ""}`, type: "button", "data-tip": `Question ${q.n}`, "aria-label": `Go to question ${q.n}` });
    b.addEventListener("click", () => show(i));
    return b;
  });
  const position = h("span", { class: "small muted num" });
  const stage = h("div", { class: "stage" });
  const prev = h("button", { class: "ghost", type: "button" }, "Previous") as HTMLButtonElement;
  const next = h("button", { class: "ghost", type: "button" }, "Next") as HTMLButtonElement;
  const submit = h("button", { class: "primary", type: "button" }, "Send answers") as HTMLButtonElement;
  const missing = h("span", { class: "small muted" });
  prev.addEventListener("click", () => show(index - 1));
  next.addEventListener("click", () => show(index + 1));

  const card = h(
    "section",
    { class: "card quiz" },
    h("header", { class: "check-head" }, h("h1", {}, body.unit.title), h("div", { class: "progress-row" }, position, h("span", { class: "small muted" }, "Graded on the server"))),
    h("div", { class: "steps" }, ...stepButtons),
    stage,
    h("footer", { class: "actions" }, prev, h("div", { class: "actions-end" }, missing, next, submit)),
  );

  function show(i: number): void {
    window.clearTimeout(timer);
    index = Math.max(0, Math.min(questions.length - 1, i));
    render();
  }

  function pick(q: Question, option: number): void {
    answers.set(q.n, option);
    render();
    const after = questions.findIndex((x, j) => j > index && !answers.has(x.n));
    const target = after >= 0 ? after : questions.findIndex((x) => !answers.has(x.n));
    if (target >= 0) timer = window.setTimeout(() => show(target), ADVANCE_MS);
    else timer = window.setTimeout(() => show(questions.length - 1), ADVANCE_MS);
  }

  function render(): void {
    const q = questions[index];
    const last = index === questions.length - 1;
    const pending = questions.filter((x) => !answers.has(x.n)).map((x) => x.n);

    position.textContent = `Question ${index + 1} of ${questions.length}`;
    stepButtons.forEach((b, i) => {
      b.classList.toggle("answered", answers.has(questions[i].n));
      b.classList.toggle("current", i === index);
      b.setAttribute("aria-current", String(i === index));
    });

    const options = q.options.map((o) => {
      const chosen = answers.get(q.n) === o.n;
      const btn = h(
        "button",
        { class: "option", type: "button", role: "radio", "aria-checked": String(chosen) },
        h("span", { class: "key num", "aria-hidden": "true" }, String(o.n)),
        rich(o.text),
      );
      btn.addEventListener("click", () => pick(q, o.n));
      return btn;
    });
    stage.replaceChildren(
      h("fieldset", { class: "question" }, h("legend", { id: `q${q.n}` }, rich(q.prompt)), h("div", { class: "options", role: "radiogroup", "aria-labelledby": `q${q.n}` }, ...options)),
    );

    prev.disabled = index === 0;
    next.hidden = last;
    submit.hidden = !last;
    submit.disabled = pending.length > 0;
    missing.textContent = last && pending.length ? `Still to answer: ${pending.join(", ")}` : "";
  }

  const onKey = (e: KeyboardEvent) => {
    if (!card.isConnected) return document.removeEventListener("keydown", onKey);
    if (submit.textContent !== "Send answers" || (e.target as HTMLElement | null)?.closest("input, textarea")) return;
    const q = questions[index];
    const n = Number(e.key);
    if (n >= 1 && n <= q.options.length) pick(q, n);
    else if (e.key === "ArrowRight") show(index + 1);
    else if (e.key === "ArrowLeft") show(index - 1);
  };
  document.addEventListener("keydown", onKey);

  submit.addEventListener("click", async () => {
    submit.disabled = true;
    submit.textContent = "Grading…";
    card.querySelectorAll<HTMLButtonElement>("button").forEach((b) => (b.disabled = true));
    const result = await deps.send(body.attempt_id, Object.fromEntries(answers));
    if (!result) {
      card.querySelectorAll<HTMLButtonElement>("button").forEach((b) => (b.disabled = false));
      return fail(submit, "Send answers");
    }
    if (contentChanged(result)) return void card.replaceWith(contentChangedCard(body.unit.title, body.unit.slug, deps));
    card.replaceChildren(h("header", { class: "check-head" }, h("h1", {}, body.unit.title)), ...resultBlock(result, questions), ...(deps.afterSubmit?.(result) ?? []));
  });

  render();
  return card;
}

export function openForm(body: Body, deps: CheckDeps): HTMLElement {
  const prompts = body.prompts as Prompt[];
  const submit = h("button", { class: "primary", type: "button", disabled: true }, "Submit answers") as HTMLButtonElement;
  const areas = prompts.map((p) => {
    const min = p.min_words ?? MIN_WORDS;
    const area = h("textarea", { rows: 4, placeholder: "In your own words…", "aria-labelledby": `p${p.n}` }) as HTMLTextAreaElement;
    const count = h("span", { class: "small muted num word-hint" }, wordHint(0, min));
    area.addEventListener("input", () => {
      count.textContent = wordHint(words(area.value), min);
      submit.disabled = areas.some((a) => words(a.area.value) < (a.p.min_words ?? MIN_WORDS));
    });
    return { p, area, block: h("div", { class: "question" }, h("p", { id: `p${p.n}`, class: "prompt" }, rich(p.prompt)), area, count) };
  });

  const card = h(
    "section",
    { class: "card" },
    header(body.unit.title, plural(prompts.length, "open question", "open questions")),
    ...areas.map((a) => a.block),
    h("footer", { class: "actions" }, h("span", { class: "small muted" }, "In your own words: the tutor can't write them for you."), submit),
  );

  submit.addEventListener("click", async () => {
    submit.disabled = true;
    submit.textContent = "Grading…";
    areas.forEach((a) => (a.area.readOnly = true));
    const result = await deps.send(body.attempt_id, Object.fromEntries(areas.map((a) => [a.p.n, a.area.value.trim()])));
    if (!result) return fail(submit, "Submit answers");
    if (contentChanged(result)) return void card.replaceWith(contentChangedCard(body.unit.title, body.unit.slug, deps));
    card.querySelector(".actions")?.replaceWith(...resultBlock(result), ...(deps.afterSubmit?.(result) ?? []));
  });
  return card;
}

/** The graded result: verdict, right or wrong per question, the module moving, new achievements. */
export function resultBlock(result: Body, questions: Question[] = []): HTMLElement[] {
  const blocks: HTMLElement[] = [];
  const p = result.module_progress as { title: string; before: number; after: number } | undefined;

  const verdict = verdictLine(result);
  if (verdict) blocks.push(verdict);

  const marks = (result.question_results ?? []) as { n: number; correct: boolean }[];
  if (marks.length) blocks.push(resultSteps(marks, questions));

  // Open questions: per question, what the correction said.
  const feedback = (result.feedback ?? []) as Feedback[];
  if (feedback.length) blocks.push(feedbackList(feedback, feedback.length > 1));

  if (p) blocks.push(moduleBar(p));

  const fresh = (result.new_achievements ?? []) as { slug?: string; title: string; reason?: string }[];
  if (fresh.length) {
    blocks.push(
      h("div", { class: "chips" }, ...fresh.map((a) => h("span", { class: "chip new tip-up", tabindex: 0, "data-tip": a.reason ?? a.title }, achievementIcon(a.slug, 14), `New achievement: ${a.title}`))),
    );
  }
  return blocks;
}

function verdictLine(result: Body): HTMLElement | null {
  const open = !result.score;
  if (result.result === "passed") return h("p", { class: "verdict pass" }, open ? "Passed." : `Passed: ${result.score.replace("/", " of ")}.`);
  if (result.result === "failed") {
    return h("p", { class: "verdict retry" }, open ? "Not enough to pass yet." : `${result.score.replace("/", " of ")}. Not enough to pass yet; review the marked ones.`);
  }
  if (result.message) return h("p", { class: "verdict retry" }, result.message);
  return null;
}

export interface PastQuiz {
  passed: boolean;
  score: string;
  /** What they picked and whether it was right. Never which option was right. */
  questions: { n: number; prompt: string; chosen: string | null; correct: boolean }[];
}

export interface PastExplanation {
  passed: boolean;
  answers: { prompt: string; text: string; passed: boolean; feedback: string | null }[];
}

type Feedback = { n: number; passed: boolean; feedback: string };

/** The correction's words, per question: what went well, or what to look at next. */
function feedbackList(feedback: Feedback[], numbered: boolean): HTMLElement {
  return h(
    "div",
    { class: "feedback" },
    ...feedback.map((f) => h("p", { class: `feedback-item${f.passed ? "" : " to-review"}` }, numbered ? h("strong", {}, `${f.n}. `) : null, f.feedback)),
  );
}

/**
 * The learner's last attempt, read-only, where the check lives: the verdict, and per question what
 * they answered and whether it was right. `meta` says where and when (the tutor's chat, here…);
 * `actions` is what they can do next (try again).
 */
export function lastQuizCard(title: string, attempt: PastQuiz, meta: Node[], actions: Node[]): HTMLElement {
  const marks = attempt.questions.map((q) => ({ n: q.n, correct: q.correct }));
  return h(
    "section",
    { class: "card past" },
    h("header", { class: "check-head" }, h("h1", {}, title), h("p", { class: "small muted past-meta" }, "Your last attempt", ...meta)),
    verdictLine({ result: attempt.passed ? "passed" : "failed", score: attempt.score }),
    resultSteps(marks, []),
    h(
      "ol",
      { class: "review" },
      ...attempt.questions.map((q) =>
        h(
          "li",
          { class: q.correct ? "right" : "wrong" },
          h("p", { class: "prompt" }, rich(q.prompt)),
          h(
            "p",
            { class: "small" },
            h("span", { class: "muted" }, "You answered: "),
            q.chosen ? rich(q.chosen) : h("span", { class: "muted" }, "no answer"),
            h("span", { class: `mark-word ${q.correct ? "pass" : "retry"}` }, q.correct ? "right" : "to review"),
          ),
        ),
      ),
    ),
    h("footer", { class: "actions" }, ...actions),
  );
}

export function lastExplanationCard(title: string, explanation: PastExplanation, meta: Node[], actions: Node[]): HTMLElement {
  return h(
    "section",
    { class: "card past" },
    h("header", { class: "check-head" }, h("h1", {}, title), h("p", { class: "small muted past-meta" }, "Your last attempt", ...meta)),
    explanation.passed ? h("p", { class: "verdict pass" }, "Passed.") : h("p", { class: "verdict retry" }, "Not enough to pass yet."),
    ...explanation.answers.map((a) =>
      h(
        "div",
        { class: "question" },
        h("p", { class: "prompt" }, rich(a.prompt)),
        h("blockquote", { class: "answer" }, a.text),
        a.feedback ? h("p", { class: `feedback-item${a.passed ? "" : " to-review"}` }, a.feedback) : null,
      ),
    ),
    h("footer", { class: "actions" }, ...actions),
  );
}

/** The same step strip, now right or wrong per question. The tooltip names the question, never the answer. */
function resultSteps(marks: { n: number; correct: boolean }[], questions: Question[]): HTMLElement {
  return h(
    "div",
    { class: "steps result", role: "list", "aria-label": "Result per question" },
    ...marks.map((m, i) => {
      const prompt = questions.find((q) => q.n === m.n)?.prompt;
      const tip = `Question ${m.n}: ${m.correct ? "right" : "to review"}${prompt ? `. ${prompt}` : ""}`;
      return h("span", { class: `step ${m.correct ? "right" : "wrong"}${i >= marks.length / 2 ? " tip-end" : ""}`, role: "listitem", tabindex: 0, "data-tip": tip, "aria-label": tip });
    }),
  );
}

/** The module's line, growing from where it was to where the server now says it is. */
function moduleBar(p: { title: string; before: number; after: number }): HTMLElement {
  const fill = h("div", { class: "fill" });
  fill.style.width = `${p.before}%`;
  if (p.after !== p.before) requestAnimationFrame(() => requestAnimationFrame(() => (fill.style.width = `${p.after}%`)));
  return h(
    "div",
    { class: "module" },
    h("div", { class: "module-head small" }, h("span", {}, p.title), h("span", { class: "num muted" }, p.after === p.before ? `${p.after}%` : `${p.before}% → ${p.after}%`)),
    h("div", { class: `bar${p.after > p.before ? " up" : ""}`, role: "img", "aria-label": `${p.title}: ${p.after}%` }, fill),
  );
}

function header(title: string, note: string): HTMLElement {
  return h("header", { class: "check-head" }, h("h1", {}, title), h("p", { class: "small muted" }, note));
}

function fail(button: HTMLButtonElement, label: string): void {
  button.disabled = false;
  button.textContent = label;
  button.after(h("span", { class: "small verdict retry" }, " Couldn't send it. Try again."));
}

/** Only useful while the minimum is missing; once met, the enabled button says it all. */
function wordHint(n: number, min = MIN_WORDS): string {
  return n >= min ? "" : `Write at least ${min} words (${n} so far)`;
}

function words(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}
