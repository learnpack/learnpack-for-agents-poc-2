// The questions in a LearnPack step, through the platform's own parser (parseStep), with what it can't know:
// whether a checklist is a quiz (only where the source says the step is one), and the images it would drop.
import { parseStep } from "../../domain/markdown.js";
import { markOpen } from "../write.js";
import type { Ctx } from "./context.js";
import type { CheckDraft } from "./draft.js";
import { tasksAsBullets } from "./normalize.js";

const OPEN_BLOCK = /```question[^\n]*\n([\s\S]*?)```/g;

/** The body with open questions as markers, and its questions with their answers. */
export function extractChecks(body: string, opts: { quiz: boolean }, ctx: Ctx, path: string): { body: string; check: CheckDraft } {
  const text = opts.quiz ? body : tasksAsBullets(body, ctx, path);
  const samples = [...text.matchAll(OPEN_BLOCK)].map((m) =>
    m[1]
      .split("\n")
      .filter((l) => !/^\s*(CORRECT|INCORRECT):/.test(l))
      .join("\n")
      .trim(),
  );

  // parseStep drops the first H1 and every image: give it a title to drop, and keep the images aside.
  const images: string[] = [];
  const protectedText = text.replace(/!\[[^\]]*\]\([^)]*\)/g, (img) => `@@IMAGE${images.push(img) - 1}@@`);
  const parsed = parseStep(`# _\n\n${protectedText}`);

  const quiz: CheckDraft["quiz"] = [];
  for (const q of parsed.quiz) {
    if (!q.correct.length) ctx.find("quiz_without_answer", path, q.prompt);
    else quiz.push({ prompt: q.prompt, options: q.options, correct: q.correct });
  }
  const open: CheckDraft["open"] = parsed.open.map((o, i) => ({
    prompt: o.prompt,
    rubric: o.rubric,
    examples: o.examples.length ? o.examples : samples[i] ? [{ verdict: "correct" as const, text: samples[i] }] : [],
  }));
  const restored = markOpen(parsed.body, open.length).replace(/@@IMAGE(\d+)@@/g, (_m, n: string) => images[Number(n)]);
  return { body: restored, check: { quiz, open } };
}

/** Same questions, same options count, same answers: otherwise a translation asks something else. */
export function sameChecks(a: CheckDraft, b: CheckDraft): boolean {
  return (
    a.quiz.length === b.quiz.length &&
    a.open.length === b.open.length &&
    a.quiz.every((q, i) => q.options.length === b.quiz[i].options.length && q.correct.join() === b.quiz[i].correct.join())
  );
}
