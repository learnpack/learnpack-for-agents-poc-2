import type { GradingIdea, OpenGrading, OpenPrompt, QuizQuestion } from "./types.js";

export interface QuizGrade {
  score: number;
  passed: boolean;
  correct: number;
  total: number;
  /** Question numbers answered wrong. The correct option is never returned here. */
  wrong: number[];
  unanswered: number[];
}

/** Deterministic, server-side grading. `answers` maps question number → chosen option (1-based). */
export function gradeQuiz(questions: QuizQuestion[], answers: Record<number, number>, passRatio: number): QuizGrade {
  const wrong: number[] = [];
  const unanswered: number[] = [];
  let correct = 0;
  for (const q of questions) {
    const chosen = answers[q.n];
    if (chosen === undefined) unanswered.push(q.n);
    else if (q.correct.includes(chosen)) correct++;
    else wrong.push(q.n);
  }
  const total = questions.length;
  const score = total === 0 ? 0 : correct / total;
  return { score, passed: unanswered.length === 0 && score >= passRatio - 1e-9, correct, total, wrong, unanswered };
}

export interface ExplanationCheck {
  /** Every prompt got a real attempt, long enough to correct. */
  attempted: boolean;
  missing: number[];
  too_short: number[];
}

export const MIN_WORDS = 8;

/** Before grading: each prompt needs a real attempt, as long as that question needs. */
export function checkExplanations(prompts: OpenPrompt[], answers: Record<number, string>): ExplanationCheck {
  const missing: number[] = [];
  const tooShort: number[] = [];
  for (const p of prompts) {
    const text = answers[p.n]?.trim() ?? "";
    if (!text) missing.push(p.n);
    else if (text.split(/\s+/).length < (p.grading?.min_words ?? MIN_WORDS)) tooShort.push(p.n);
  }
  return { attempted: missing.length === 0 && tooShort.length === 0, missing, too_short: tooShort };
}

export interface ExplanationGrade {
  passed: boolean;
  /** Per question: passed or not, and short feedback that guides without giving the answer. */
  prompts: { n: number; passed: boolean; feedback: string }[];
}

/**
 * Who corrects open answers. In 4Geeks it's Rigobot, in seconds; here a simulated grader stands in, and
 * swapping one for the other changes nothing else. The chat model never grades.
 */
export interface ExplanationGrader {
  grade(prompts: OpenPrompt[], answers: Record<number, string>): ExplanationGrade;
}

/**
 * The stand-in: deterministic, free and instant. It checks the key ideas authored for each question
 * (content/grading) and builds the feedback from their labels and hints. A question without them passes
 * on a real attempt, as before.
 */
export const simulatedGrader: ExplanationGrader = {
  grade(prompts, answers) {
    const graded = prompts.map((p) => gradeOne(p.n, p.grading, answers[p.n] ?? ""));
    return { passed: graded.every((g) => g.passed), prompts: graded };
  },
};

function gradeOne(n: number, spec: OpenGrading | undefined, answer: string): ExplanationGrade["prompts"][number] {
  if (!spec || spec.ideas.length === 0) return { n, passed: true, feedback: spec?.pass ?? "Good: you answered in your own words." };
  const text = normalize(answer);
  const words = text.split(" ").filter(Boolean);
  const met = spec.ideas.filter((i) => meets(i, text, words));
  const missing = spec.ideas.filter((i) => !met.includes(i));
  const required = missing.filter((i) => !i.optional);
  const good = met.map((i) => i.label);
  if (required.length === 0) {
    const extra = missing[0] ? ` To round it off: ${missing[0].hint}` : "";
    return { n, passed: true, feedback: `Good: ${list(good)}.${extra}` };
  }
  // One hint at a time: the next thing to work on, not a checklist of the answer.
  const hint = required[0].hint;
  return { n, passed: false, feedback: good.length ? `On the right track: ${list(good)}. Still missing: ${lowerFirst(hint)}` : hint };
}

function meets(idea: GradingIdea, text: string, words: string[]): boolean {
  if (idea.any.some((t) => has(t, text, words))) return true;
  if (!idea.repeat) return false;
  return words.filter((w) => idea.repeat!.any.some((t) => wordMatches(t, w))).length >= idea.repeat.n;
}

const NUMBER_WORDS = new Set(["uno", "una", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "medio", "media", "doce", "veinte", "cien", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "half", "twelve", "twenty", "hundred"]);

/** A term with spaces or symbols matches as written; "x$" a whole word; any other the start of a word. */
function has(term: string, text: string, words: string[]): boolean {
  if (term === "#num") return words.some((w) => /^\d/.test(w) || NUMBER_WORDS.has(w));
  if (/\s/.test(term) || /[^a-z0-9$]/i.test(fold(term))) return ` ${text} `.includes(fold(term).replace(/\s+/g, " "));
  return words.some((w) => wordMatches(term, w));
}

function wordMatches(term: string, word: string): boolean {
  const t = fold(term);
  return t.endsWith("$") ? word === t.slice(0, -1) : word.startsWith(t);
}

function fold(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function normalize(s: string): string {
  return fold(s).replace(/[^a-z0-9_%\s]/g, " ").replace(/\s+/g, " ").trim();
}

function list(items: string[]): string {
  return items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items.at(-1)}` : items[0];
}

/** "Still missing: what is…". */
function lowerFirst(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}
