import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import { MIN_WORDS } from "./grading.js";
import { parseStep, type ParsedStep } from "./markdown.js";
import type { ChangeClass } from "./proposals.js";
import type { Cohort, ContentFix, Module, OpenGrading, Playbook, Program, Strategy, Unit, UnitRef } from "./types.js";

/**
 * Where programs come from. The demo reads files (LearnPack packages + a program YAML), which is the
 * proposed future layout. A `BreatheCodeContentSource` would build the same `Program` from
 * `/v1/admissions/syllabus/<slug>/version/<v>` + `/v1/registry/asset/<slug>.md`, so the rest of the
 * system doesn't change during the transition.
 */
export interface ContentSource {
  listPrograms(): Promise<string[]>;
  loadProgram(slug: string): Promise<Program>;
  /** The file of one of a package's images (`asset:<name>` in a body), or null when this source has none by that name. */
  asset?(pkg: string, version: string, name: string): string | null;
}

/** The author of a commit in the content repository: a person or an agent, never an importer's address. */
export interface ContentAuthor {
  name: string;
  email: string;
}

/**
 * The one change the POC writes: a quiz's questions in one language (prompt, options) and their keys (the options
 * that count as right, `also_accept` included), on one activity.
 */
export interface QuizEdit {
  package: string;
  activity: string;
  language: string;
  questions: { id: string; prompt: string; options: string[] }[];
  keys: { id: string; accepted: number[] }[];
}

/** A proposal kept apart from the published content (a branch), at the commit it was made on. */
export interface StagedChange {
  branch: string;
  base_rev: string;
  rev: string;
  /** Validator warnings on the proposed tree (codes), e.g. a translation that is now stale. */
  warnings: string[];
}

/**
 * A new version, published: the commit, the activity's version and content_ref, the tag. `previous_rev` is where
 * main was before it, and `base_tag` the tag given then to the version it replaces (null: it had one already).
 */
export interface PublishedVersion {
  rev: string;
  version: string;
  content_ref: string;
  tag: string;
  previous_rev: string;
  base_tag: string | null;
  warnings: string[];
}

/**
 * Why the content repository refused a write: `invalid_change` (the result doesn't validate), `stale_proposal`
 * (the piece moved, or the proposal is gone), `major_not_supported` (a requirement_change is a major: the POC
 * publishes minors only).
 */
export class ContentWriteError extends Error {
  constructor(
    readonly code: "invalid_change" | "stale_proposal" | "major_not_supported",
    message: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

/**
 * Where accepted content is written (the registry, a git repository). A proposal is staged apart; accepting it
 * publishes a new minor of the activity with its provenance; `source()` reads what is published now.
 */
export interface ContentPublisher {
  /** The commit published content is at. */
  head(): string;
  stage(input: { proposal: string; edit: QuizEdit; author: ContentAuthor; message: string; date: string }): StagedChange;
  publish(input: {
    proposal: string;
    branch: string;
    base_rev: string;
    package: string;
    activity: string;
    provenance: { origin: "generated" | "authored"; generated_by: string; reviewed_by: string };
    /** The confirmed class: a requirement_change is a major and is refused (only minors are published). */
    change_class: ChangeClass;
    author: ContentAuthor;
    message: string;
    date: string;
  }): PublishedVersion;
  /**
   * Takes back a version just published when what records it couldn't be written (nothing published without
   * an Acceptance): main goes back to `previous_rev` and the tags made with it are deleted.
   */
  unpublish(version: PublishedVersion): void;
  /**
   * A source over what is published now. `expectedRev`: the commit the caller knows main is at (the version it just
   * published), which lets an implementation reuse what that publish already read and checked.
   */
  source(expectedRev?: string): ContentSource;
}

export const CONTENT_ROOT = fileURLToPath(new URL("../../content/", import.meta.url));

interface ProgramFile {
  slug: string;
  title: string;
  summary: string;
  kind?: Program["kind"];
  cohort?: Cohort;
  conversation_language: string;
  pass_ratio: number;
  /** Optional: without it the program uses content/strategies.yaml. */
  strategies?: Record<string, Omit<Strategy, "id">>;
  content_fixes?: ContentFix[];
  modules: {
    slug: string;
    title: string;
    summary: string;
    kind?: string;
    requires?: string[];
    achievement?: Module["achievement"];
    units: {
      slug: string;
      title: string;
      ref: UnitRef;
      minutes: number;
      objectives: string[];
      playbook?: Partial<Playbook>;
      translations?: Unit["translations"];
    }[];
  }[];
}

interface LearnJson {
  title?: Record<string, string>;
  repository?: string;
}

export class FileContentSource implements ContentSource {
  constructor(private readonly root = CONTENT_ROOT) {}

  private readonly gradingFiles = new Map<string, Promise<Record<string, (OpenGrading & { n: number })[]>>>();

  /** A package's grading file, read once; packages without one grade on a real attempt alone. */
  private grading(pkg: string): Promise<Record<string, (OpenGrading & { n: number })[]>> {
    if (!this.gradingFiles.has(pkg)) {
      this.gradingFiles.set(
        pkg,
        readFile(`${this.root}grading/${pkg}.yaml`, "utf-8").then(
          (text) => (parseYaml(text) ?? {}) as Record<string, (OpenGrading & { n: number })[]>,
          () => ({}),
        ),
      );
    }
    return this.gradingFiles.get(pkg)!;
  }

  async listPrograms(): Promise<string[]> {
    const files = await readdir(`${this.root}programs/`);
    return files.filter((f) => f.endsWith(".yaml")).map((f) => f.slice(0, -".yaml".length)).sort();
  }

  async loadProgram(slug: string): Promise<Program> {
    const file = parseYaml(await readFile(`${this.root}programs/${slug}.yaml`, "utf-8")) as ProgramFile;
    const fixes = file.content_fixes ?? [];
    const own = file.strategies ?? (parseYaml(await readFile(`${this.root}strategies.yaml`, "utf-8")) as NonNullable<ProgramFile["strategies"]>);
    const strategies = Object.fromEntries(Object.entries(own).map(([id, s]) => [id, { id, ...s }]));

    const modules: Module[] = [];
    for (const m of file.modules) {
      const units: Unit[] = [];
      for (const u of m.units) units.push(await this.loadUnit(m.slug, u, fixes, file.conversation_language));
      modules.push({
        slug: m.slug,
        title: m.title,
        summary: m.summary,
        ...(m.kind ? { kind: m.kind } : {}),
        requires: m.requires ?? [],
        achievement: m.achievement,
        units,
      });
    }

    const program: Program = {
      slug: file.slug,
      title: file.title,
      summary: file.summary,
      kind: file.kind ?? "course",
      cohort: file.cohort,
      conversation_language: file.conversation_language,
      pass_ratio: file.pass_ratio,
      strategies,
      content_fixes: fixes,
      modules,
    };
    assertStrategiesExist(program);
    return program;
  }

  private async loadUnit(
    module: string,
    u: ProgramFile["modules"][number]["units"][number],
    fixes: ContentFix[],
    language: string,
  ): Promise<Unit> {
    const pkgDir = `${this.root}packages/${u.ref.package}/`;
    const learn = JSON.parse(await readFile(pkgDir + "learn.json", "utf-8")) as LearnJson;
    const step = parseStep(await readFile(`${pkgDir}exercises/${u.ref.step}/README.md`, "utf-8"));
    const sourceLanguage = learn.title && ("en" in learn.title || "us" in learn.title) ? "en" : "es";
    // The package's own translation (LearnPack's README.<lang>.md), when the program speaks another language.
    const localized =
      language !== sourceLanguage
        ? await readFile(`${pkgDir}exercises/${u.ref.step}/README.${language}.md`, "utf-8").then(parseStep, () => null)
        : null;
    if (localized) assertSameChecks(u.slug, language, step, localized);

    // How the server corrects the open questions, when authored (content/grading/<package>.yaml).
    const grading = (await this.grading(u.ref.package))[u.ref.step] ?? [];
    for (const g of grading) {
      if (!step.open.some((o) => o.n === g.n)) throw new Error(`Unit ${u.slug}: grading for open question ${g.n}, which the package doesn't have`);
    }
    const open = step.open.map((o) => {
      const spec = grading.find((g) => g.n === o.n);
      return spec ? { ...o, grading: { ideas: spec.ideas, min_words: spec.min_words, pass: spec.pass, sample: spec.sample } } : o;
    });

    const quiz = step.quiz.map((q) => {
      const fix = fixes.find((f) => f.unit === u.slug && f.question === q.n);
      if (!fix) return q;
      return { ...q, correct: [...new Set([...q.correct, ...fix.also_accept])].sort(), fix_note: fix.note };
    });

    const kind = u.ref.kind === "ide" ? "ide" : quiz.length > 0 ? "quiz" : step.open.length > 0 ? "explain" : "lesson";
    const translations: Unit["translations"] = { ...u.translations };
    if (localized) {
      // What the program file authors wins over the package's translation.
      const own = translations[language] ?? {};
      translations[language] = {
        quiz: own.quiz ?? (localized.quiz.length ? localized.quiz.map(({ prompt, options }) => ({ prompt, options })) : undefined),
        open: own.open ?? (localized.open.length ? localized.open.map(({ prompt }) => ({ prompt })) : undefined),
      };
    }
    for (const [lang, t] of Object.entries(translations)) {
      const quizMatches = !t.quiz || (t.quiz.length === quiz.length && t.quiz.every((q, i) => q.options.length === quiz[i].options.length));
      if (!quizMatches) throw new Error(`Unit ${u.slug}: the "${lang}" quiz translation doesn't match the package quiz`);
      if (t.open && t.open.length !== step.open.length) throw new Error(`Unit ${u.slug}: the "${lang}" open-question translation doesn't match the package`);
    }

    return {
      slug: u.slug,
      title: u.title,
      module,
      kind,
      minutes: u.minutes,
      objectives: u.objectives,
      ref: u.ref,
      source_title: step.title,
      source_language: sourceLanguage,
      body: (localized ?? step).body,
      body_language: localized ? language : sourceLanguage,
      sections: (localized ?? step).sections,
      quiz,
      open,
      playbook: {
        misconceptions: u.playbook?.misconceptions ?? [],
        hints: u.playbook?.hints ?? [],
        rubric: u.playbook?.rubric ?? [],
        strategies: u.playbook?.strategies ?? defaultStrategies(kind),
      },
      ide_url: kind === "ide" && learn.repository ? learn.repository.replace("https://github.com/", "https://codespaces.new/") : undefined,
      translations,
    };
  }
}

/**
 * A translated README must ask the same things: same questions, same options in the same order and the
 * same right answers. The key is always read from the original, so a drifted translation would grade
 * the learner against options they never saw; refuse to start instead.
 */
function assertSameChecks(unit: string, language: string, original: ParsedStep, translated: ParsedStep): void {
  const fail = (what: string) => {
    throw new Error(`Unit ${unit}: README.${language}.md ${what} than README.md`);
  };
  if (translated.quiz.length !== original.quiz.length) fail("has a different number of quiz questions");
  original.quiz.forEach((q, i) => {
    const t = translated.quiz[i];
    if (t.options.length !== q.options.length) fail(`has a different number of options in question ${q.n}`);
    if (t.correct.join() !== q.correct.join()) fail(`marks different right answers in question ${q.n}`);
  });
  if (translated.open.length !== original.open.length) fail("has a different number of open questions");
}

export const VARIANT_MARKER = "<!-- variant -->";

/**
 * The body a learner reads: where it says `<!-- variant -->`, the text of the option they chose (their
 * company's context); nothing while they haven't chosen.
 */
export function bodyFor(unit: Unit, choices: Record<string, string>): string {
  if (!unit.body.includes(VARIANT_MARKER)) return unit.body;
  const chosen = unit.variants?.options.find((o) => o.key === choices[unit.variants!.set]);
  return unit.body
    .replace(/\n*<!-- variant -->\n*/, chosen ? `\n\n${chosen.body}\n\n` : "\n\n")
    .trim();
}

export function defaultStrategies(kind: Unit["kind"]): string[] {
  switch (kind) {
    case "quiz":
      return ["predict_first", "diagnose_prior"];
    case "explain":
      return ["explain_back", "worked_example"];
    case "ide":
      return ["worked_example", "diagnose_prior"];
    default:
      return ["diagnose_prior", "connect_goal"];
  }
}

export function assertStrategiesExist(program: Program): void {
  for (const unit of program.modules.flatMap((m) => m.units)) {
    for (const id of unit.playbook.strategies) {
      if (!program.strategies[id]) throw new Error(`Unit ${unit.slug} references unknown strategy "${id}"`);
    }
  }
}

/** Quiz questions to display in `lang`, falling back to the package's own language. Numbering never changes. */
export function displayQuiz(unit: Unit, lang: string): { language: string; questions: { n: number; prompt: string; options: string[] }[] } {
  const t = unit.translations[lang]?.quiz;
  if (!t) return { language: unit.source_language, questions: unit.quiz.map(({ n, prompt, options }) => ({ n, prompt, options })) };
  return { language: lang, questions: unit.quiz.map((q, i) => ({ n: q.n, prompt: t[i].prompt, options: t[i].options })) };
}

/** Open-question prompts to display in `lang`, falling back to the package's own language. */
export function displayOpen(unit: Unit, lang: string): { language: string; prompts: { n: number; prompt: string; min_words: number }[] } {
  const t = unit.translations[lang]?.open;
  const min = (i: number) => unit.open[i].grading?.min_words ?? MIN_WORDS;
  if (!t) return { language: unit.source_language, prompts: unit.open.map(({ n, prompt }, i) => ({ n, prompt, min_words: min(i) })) };
  return { language: lang, prompts: unit.open.map((p, i) => ({ n: p.n, prompt: t[i].prompt, min_words: min(i) })) };
}

/** What evidence about this unit records: the content version it was produced on. */
export function contentStamp(unit: Unit): { content_ref?: string; registry_rev?: string } {
  const s = unit.source;
  if (!s) return {};
  return { content_ref: `${s.package}@${s.package_version}/${s.activity}@${s.activity_version}`, registry_rev: s.registry_rev };
}

export function findUnit(program: Program, slug: string): Unit | undefined {
  return program.modules.flatMap((m) => m.units).find((u) => u.slug === slug);
}

export function allUnits(program: Program): Unit[] {
  return program.modules.flatMap((m) => m.units);
}
