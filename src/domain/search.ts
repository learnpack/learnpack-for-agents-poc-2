// Search as one more view of the core: documents built from content the learner can study and from
// their own notes. The index is a port (SQLite FTS5 in the POC, Postgres or a search engine later);
// what goes in, and how a query reads, lives here.
import { allUnits } from "./content.js";
import { sectionChunks } from "./markdown.js";
import type { Note, Program } from "./types.js";

/**
 * One searchable piece: a section of a unit (or its intro), or a learner's note. Content is keyed by
 * package + step + section, so a step that appears in two programs is indexed once.
 */
export interface SearchDoc {
  key: string;
  kind: "content" | "note";
  package: string | null;
  step: string | null;
  section: string | null;
  /** Notes only: whose it is, and the program it was written in. */
  learner: string | null;
  program: string | null;
  title: string;
  /** What frames the text: the unit's objectives, its module. Weighs more than the body. */
  context: string;
  body: string;
}

export interface SearchHit {
  key: string;
  kind: "content" | "note";
  package: string | null;
  step: string | null;
  section: string | null;
  learner: string | null;
  program: string | null;
  title: string;
  /** Lower is better (bm25). */
  rank: number;
  /** The best matching fragment, with every matched term marked. */
  snippet: Snippet;
}

export type Snippet = { text: string; hit: boolean }[];

export interface SearchIndex {
  /** Idempotent: a document with the same key replaces the previous one. */
  put(docs: SearchDoc[]): void;
  drop(key: string): void;
  /** Content for everyone, notes only for `learner`. Access to programs is the core's job. */
  search(query: string, opts: { learner: string; limit: number; kinds?: SearchDoc["kind"][] }): SearchHit[];
}

/** Every section of every unit of a program, answer keys excluded (the body never had them). */
export function contentDocs(program: Program): SearchDoc[] {
  const docs: SearchDoc[] = [];
  for (const unit of allUnits(program)) {
    const module = program.modules.find((m) => m.slug === unit.module);
    const unitContext = [unit.objectives.join(". "), module?.title, module?.summary].filter(Boolean).join(". ");
    for (const chunk of sectionChunks(unit.body)) {
      const text = plainText(chunk.text);
      if (!chunk.section && !text && !unitContext) continue;
      docs.push({
        key: `${unit.ref.package}/${unit.ref.step}#${chunk.section?.id ?? ""}`,
        kind: "content",
        package: unit.ref.package,
        step: unit.ref.step,
        section: chunk.section?.id ?? null,
        learner: null,
        program: null,
        // A section is found by its own heading first; its unit's title only frames it, so a section
        // that merely belongs to "Funciones anónimas" ranks below one that talks about them.
        title: chunk.section ? chunk.section.title : unit.title,
        context: chunk.section ? unit.title : unitContext,
        body: text,
      });
    }
  }
  return docs;
}

export function noteDoc(note: Note): SearchDoc {
  return {
    key: noteKey(note.id),
    kind: "note",
    package: note.package,
    step: note.step,
    section: note.section,
    learner: note.learner_id,
    program: note.program_slug,
    title: "",
    context: "",
    body: note.text,
  };
}

export const noteKey = (id: string) => `note:${id}`;

/** Markdown to what a reader sees: no syntax, code kept (people search for `console.log`). */
export function plainText(markdown: string): string {
  return markdown
    .replace(/^\s*(```|~~~).*$/gm, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/[*_`~]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

/**
 * The learner's words to search terms: lower case, no accents, no punctuation, and a light Spanish
 * and English plural stem so "bucles" finds "bucle" and "funciones" finds "función". Each term is a prefix.
 */
export function queryTerms(query: string): string[] {
  const words = query
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2);
  return [...new Set(words.map(stem))];
}

function stem(word: string): string {
  if (word.length <= 4) return word;
  if (word.endsWith("ones")) return word.slice(0, -2); // funciones → funcion
  if (word.endsWith("ies")) return word.slice(0, -3); // dictionaries → dictionar
  if (/(ss|x|ch|sh)es$/.test(word)) return word.slice(0, -2); // classes → class, boxes → box
  if (/[lrnd]es$/.test(word)) return word.slice(0, -2); // bucles → bucl, colores → color
  if (word.endsWith("s")) return word.slice(0, -1); // listas → lista, arrays → array
  return word;
}

/** The FTS5 expression for the terms: every term as a prefix, all of them or any of them. */
export function ftsExpression(terms: string[], mode: "all" | "any"): string {
  return terms.map((t) => `"${t}"*`).join(mode === "all" ? " AND " : " OR ");
}

/** "a \u0001hit\u0002 b" (what the index marks) to segments the adapters render without HTML. */
export function segments(marked: string): Snippet {
  const out: Snippet = [];
  for (const [i, part] of marked.split(/[\u0001\u0002]/).entries()) {
    if (part) out.push({ text: part, hit: i % 2 === 1 });
  }
  return out;
}
