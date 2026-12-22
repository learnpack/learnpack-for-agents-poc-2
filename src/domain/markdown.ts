import type { OpenPrompt, QuizQuestion, Section } from "./types.js";

export interface ParsedStep {
  title: string;
  /** Markdown safe to show the learner and the agent: no answer keys, no frontmatter, no images. */
  body: string;
  quiz: QuizQuestion[];
  open: OpenPrompt[];
  sections: Section[];
}

const FRONTMATTER = /^---\n[\s\S]*?\n---\n/;
const OPEN_BLOCK = /```question(?:\s+eval="([^"]*)")?[ \t]*\n([\s\S]*?)```/g;
// Numbered ("1. …") or bulleted ("- …") question lines; seen both in real packages.
const QUESTION_LINE = /^\s*(?:\d+\.|-(?!\s+\[))\s+(.*\S)\s*$/;
const OPTION_LINE = /^\s*-\s+\[( |x|X)\]\s+(.*\S)\s*$/;

/**
 * Parses one LearnPack step README. Understands the two check formats LearnPack uses:
 * - quiz: a numbered question followed by `- [x]` / `- [ ]` options (rendered by the IDE as a quiz);
 * - open question: a ```question eval="rubric"``` block with CORRECT:/INCORRECT: examples.
 */
export function parseStep(markdown: string): ParsedStep {
  const text = markdown.replace(/\r\n/g, "\n").replace(FRONTMATTER, "");
  const title = (text.match(/^#\s+(.+)$/m)?.[1] ?? "").trim();

  const open: OpenPrompt[] = [];
  const withoutOpen = text.replace(OPEN_BLOCK, (_match, rubric: string | undefined, inner: string, offset: number) => {
    const examples = inner
      .split("\n")
      .map((line) => line.match(/^\s*(CORRECT|INCORRECT):\s*(.+)$/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map((m) => ({ verdict: m[1] === "CORRECT" ? ("correct" as const) : ("incorrect" as const), text: m[2].trim() }));
    open.push({ n: open.length + 1, prompt: promptBefore(text, offset), rubric: rubric ?? "", examples });
    return `\n${openPlaceholder(open.length)}\n`;
  });

  const lines = withoutOpen.split("\n");
  const quiz: QuizQuestion[] = [];
  const kept: string[] = [];
  let current: QuizQuestion | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const option = line.match(OPTION_LINE);
    if (option && current) {
      current.options.push(option[2]);
      if (option[1] !== " ") current.correct.push(current.options.length);
      continue;
    }
    const question = line.match(QUESTION_LINE);
    if (question && OPTION_LINE.test(nextNonEmpty(lines, i) ?? "")) {
      current = { n: quiz.length + 1, prompt: question[1], options: [], correct: [] };
      quiz.push(current);
      continue;
    }
    if (current && line.trim() === "") continue;
    current = null;
    kept.push(line);
  }

  const body = kept
    .join("\n")
    .replace(/!\[[^\]]*\]\([^)]*\)\n?/g, "")
    .replace(/^#\s+.+\n/m, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { title, body, quiz, open, sections: sectionsOf(body) };
}

/**
 * A package's images in a body (`![alt](asset:name)`), replaced by what each surface can show: a URL for the web,
 * a mention for an agent, or nothing. The body keeps the reference; only the surface decides.
 */
export function replaceAssetImages(body: string, replace: (name: string, alt: string) => string): string {
  return body.replace(/!\[([^\]]*)\]\(asset:([^)\s]+)\)/g, (_m, alt: string, name: string) => replace(name, alt));
}

/** The line that stands where an open question was in the lesson body. */
export function openPlaceholder(n: number): string {
  return `> ✍️ Pregunta abierta ${n}: se responde con tus palabras.`;
}

/**
 * The body's `##` and `###` headings, in order, with a stable id each: what a search result or a note
 * points to. Headings inside code fences don't count. The web assigns these ids to the rendered
 * headings in the same order, so the id rule lives only here.
 */
export function sectionsOf(body: string): Section[] {
  return sectionChunks(body).flatMap((c) => (c.section ? [c.section] : []));
}

/**
 * The body cut at its `##`/`###` headings: the intro (no section) and then each section with its own
 * text, heading excluded. What search indexes, with the same ids the lesson's anchors use.
 */
export function sectionChunks(body: string): { section: Section | null; text: string }[] {
  const chunks: { section: Section | null; lines: string[] }[] = [{ section: null, lines: [] }];
  const used = new Set<string>();
  let fenced = false;
  for (const line of body.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    const m = fenced ? null : line.match(/^(#{2,3})\s+(.+?)\s*#*\s*$/);
    if (!m) {
      chunks[chunks.length - 1].lines.push(line);
      continue;
    }
    const title = m[2].replace(/[*_`]/g, "").trim();
    const base = sectionId(title);
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    chunks.push({ section: { id, title, level: m[1].length as 2 | 3 }, lines: [] });
  }
  return chunks.map((c) => ({ section: c.section, text: c.lines.join("\n").trim() }));
}

/** "¿Qué es una variable?" → "que-es-una-variable". */
export function sectionId(title: string): string {
  const id = title
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  return id || "seccion";
}

function nextNonEmpty(lines: string[], from: number): string | undefined {
  for (let j = from + 1; j < lines.length; j++) {
    if (lines[j].trim() !== "") return lines[j];
  }
  return undefined;
}

/**
 * The prose right before an open-question block: what follows the closest heading. The heading itself
 * is usually a label ("Open Question", "Your Turn: …"), so it's only used when nothing follows it.
 */
function promptBefore(text: string, offset: number): string {
  const before = text.slice(0, offset);
  const headingAt = before.lastIndexOf("\n#");
  if (headingAt < 0) return before.slice(-400).replace(/\n{2,}/g, "\n").trim();
  const [heading, ...rest] = before.slice(headingAt + 1).split("\n");
  const body = rest.join("\n").replace(/\n{2,}/g, "\n").trim();
  return body || heading.replace(/^#+\s*/, "").trim();
}
