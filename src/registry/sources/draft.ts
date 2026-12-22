// What the 4Geeks readers produce, before it is written: packages of activities and programs of steps, in the
// registry's terms. Writing is one function per kind of file, so every reader's output has the same shape.
import { stringify } from "yaml";
import { sourceHash, type ActivityFile, type Objective, type ProgramFile, type ProjectFile, type Provenance } from "../schema.js";
import type { Assets } from "./normalize.js";

export type LangMap = Record<string, string>;

export interface CheckDraft {
  quiz: { prompt: string; options: string[]; correct: number[] }[];
  open: { prompt: string; rubric: string; examples: { verdict: "correct" | "incorrect"; text: string }[] }[];
}

/** Questions as a translation shows them: same ids and options count as the source, never an answer. */
export interface CheckTranslation {
  quiz: { prompt: string; options: string[] }[];
  open: { prompt: string }[];
}

export interface ActivityDraft {
  key: string;
  kind: "lesson" | "check" | "exercise" | "project";
  title: LangMap;
  minutes?: number;
  objectives: string[];
  /** The body by language, without its title; open questions as `<!-- check: oN -->`. */
  content: LangMap;
  /** The source language's questions, with their answers. */
  check?: CheckDraft;
  checkTranslations: Record<string, CheckTranslation>;
  exercise?: ActivityFile["exercise"];
  /** files/: what the learner starts from. */
  files: Map<string, string | Buffer>;
  /** key/: server only (solution/…, tests/…, solution.md). */
  keyFiles: Map<string, string | Buffer>;
  project?: ProjectFile;
  variants?: { set: string; items: { key: string; uses: string }[]; content: Record<string, LangMap> };
  /** layers/teacher.<lang>.md */
  teacher: LangMap;
  provenance: Provenance;
  translationProvenance: Provenance;
}

export interface PackageDraft {
  key: string;
  title: LangMap;
  source_language: string;
  ide?: { repository: string };
  provenance: Provenance;
  activities: ActivityDraft[];
  objectives: Objective[];
  assets: Assets;
}

export type ProgramDraft = Omit<ProgramFile, "aliases" | "strategies"> & { teacher: Record<string, string> };

export function emptyActivity(key: string, provenance: Provenance): ActivityDraft {
  return {
    key,
    kind: "lesson",
    title: {},
    objectives: [],
    content: {},
    checkTranslations: {},
    files: new Map(),
    keyFiles: new Map(),
    teacher: {},
    provenance,
    translationProvenance: provenance,
  };
}

export function writePackage(put: (rel: string, data: unknown) => void, pkg: PackageDraft, version: string): void {
  const dir = `packages/${pkg.key}`;
  const languages = new Set<string>();
  for (const a of pkg.activities) {
    writeActivity(put, `${dir}/activities/${a.key}`, a, pkg.source_language, version);
    for (const lang of Object.keys(a.content)) languages.add(lang);
  }
  for (const [name, bytes] of [...pkg.assets.files].sort(([a], [b]) => a.localeCompare(b))) put(`${dir}/assets/${name}`, bytes);
  put(`${dir}/objectives.yaml`, pkg.objectives);
  put(`${dir}/package.yaml`, {
    key: pkg.key,
    version,
    title: pkg.title,
    slug: pkg.key,
    aliases: [],
    source_language: pkg.source_language,
    languages: [...languages].sort(),
    ide: pkg.ide,
    path: pkg.activities.map((a) => a.key),
    provenance: pkg.provenance,
  });
}

function writeActivity(put: (rel: string, data: unknown) => void, dir: string, a: ActivityDraft, src: string, version: string): void {
  const text = (lang: string) => `# ${a.title[lang] ?? a.title[src]}\n\n${a.content[lang]}\n`;
  for (const lang of Object.keys(a.content).sort()) put(`${dir}/content.${lang}.md`, text(lang));

  let checkText: string | null = null;
  if (a.check && (a.check.quiz.length || a.check.open.length)) {
    const { quiz, open } = a.check;
    checkText = stringify(
      { quiz: quiz.map((q, i) => ({ id: `q${i + 1}`, prompt: q.prompt, options: q.options })), open: open.map((o, i) => ({ id: `o${i + 1}`, prompt: o.prompt })) },
      { lineWidth: 0 },
    );
    put(`${dir}/check.yaml`, checkText);
    put(`${dir}/check.key.yaml`, {
      quiz: Object.fromEntries(quiz.map((q, i) => [`q${i + 1}`, { correct: q.correct }])),
      open: Object.fromEntries(open.map((o, i) => [`o${i + 1}`, { rubric: o.rubric, examples: o.examples }])),
    });
    for (const [lang, t] of Object.entries(a.checkTranslations).sort(([x], [y]) => x.localeCompare(y))) {
      put(`${dir}/check.${lang}.yaml`, {
        quiz: t.quiz.map((q, i) => ({ id: `q${i + 1}`, prompt: q.prompt, options: q.options })),
        open: t.open.map((o, i) => ({ id: `o${i + 1}`, prompt: o.prompt })),
      });
    }
  }

  const hash = a.content[src] !== undefined ? sourceHash(src, text(src), checkText) : null;
  put(`${dir}/activity.yaml`, {
    key: a.key,
    kind: a.kind,
    version,
    title: a.title,
    aliases: [],
    minutes: a.minutes,
    objectives: a.objectives,
    exercise: a.exercise,
    variants: a.variants ? { set: a.variants.set, items: a.variants.items } : undefined,
    translations: hash
      ? Object.fromEntries(
          Object.keys(a.content)
            .filter((l) => l !== src)
            .sort()
            .map((l) => [l, { translated_from: hash, provenance: a.translationProvenance }]),
        )
      : {},
    provenance: a.provenance,
  });

  for (const [path, data] of [...a.files].sort(([x], [y]) => x.localeCompare(y))) put(`${dir}/files/${path}`, data);
  for (const [path, data] of [...a.keyFiles].sort(([x], [y]) => x.localeCompare(y))) put(`${dir}/key/${path}`, data);
  if (a.project) put(`${dir}/project.yaml`, a.project);
  for (const [key, langs] of Object.entries(a.variants?.content ?? {})) {
    for (const [lang, body] of Object.entries(langs)) put(`${dir}/variants/${key}/content.${lang}.md`, `${body}\n`);
  }
  for (const [lang, body] of Object.entries(a.teacher)) put(`${dir}/layers/teacher.${lang}.md`, `${body}\n`);
}

export function writeProgram(put: (rel: string, data: unknown) => void, p: ProgramDraft): void {
  const { teacher, ...file } = p;
  const { key, slug, provenance, ...rest } = file;
  put(`programs/${p.key}/program.yaml`, { key, slug, aliases: [], ...rest, provenance });
  for (const [module, text] of Object.entries(teacher)) put(`programs/${p.key}/teacher/${module}.md`, `${text}\n`);
}
