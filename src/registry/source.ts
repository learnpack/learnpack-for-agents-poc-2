// The platform's content, read from the registry. It builds the same Program / Module / Unit objects the
// legacy FileContentSource builds (test/registry-source.test.ts proves it for every program), plus where each
// unit comes from and in which version.
import { resolve } from "node:path";
import { assertStrategiesExist, defaultStrategies, type ContentSource } from "../domain/content.js";
import { openPlaceholder, sectionsOf } from "../domain/markdown.js";
import type { ContentFix, Module, OpenPrompt, Program, QuizQuestion, Unit, UnitExercise, UnitProject, UnitVariants } from "../domain/types.js";
import { formatIssue } from "./issues.js";
import { unitKindOf, type ActivityEntry, type PackageEntry, type ProgramEntry, type RegistryModel } from "./read.js";
import { RegistryRepo } from "./repo.js";
import { ASSET_NAME, parseRef, type ProgramFile } from "./schema.js";
import { validateRegistry } from "./validate.js";

type Step = ProgramFile["modules"][number]["steps"][number];

export class RegistryContentSource implements ContentSource {
  private model: RegistryModel | null = null;
  private rev = "uncommitted";

  /**
   * `validated`: the registry as the publisher just validated it at commit `rev` (it reads the same tree), so it is
   * neither read nor validated again.
   */
  constructor(
    readonly root: string,
    validated?: { model: RegistryModel; rev: string },
  ) {
    if (validated) {
      this.model = validated.model;
      this.rev = validated.rev;
    }
  }

  /** Read and validated once per instance; a registry with errors doesn't start. */
  private registry(): RegistryModel {
    if (!this.model) {
      const { ok, issues, model } = validateRegistry(this.root);
      if (!ok) {
        const errors = issues.filter((i) => i.severity === "error");
        throw new Error(`The registry at ${this.root} has ${errors.length} error(s):\n${errors.map(formatIssue).join("\n")}`);
      }
      this.model = model;
      this.rev = RegistryRepo.revOf(this.root);
    }
    return this.model;
  }

  /** Only a name the package's assets/ really holds, in the version the registry has: nothing else can be reached. */
  asset(pkg: string, version: string, name: string): string | null {
    const entry = this.registry().packages.get(pkg);
    if (!ASSET_NAME.test(name) || !entry || entry.meta.version !== version || !entry.assets.has(name)) return null;
    return resolve(this.root, "packages", entry.key, "assets", name);
  }

  async listPrograms(): Promise<string[]> {
    return [...this.registry().programs.keys()].sort();
  }

  async loadProgram(slug: string): Promise<Program> {
    const registry = this.registry();
    const entry =
      registry.programs.get(slug) ?? [...registry.programs.values()].find((p) => p.meta.slug === slug || p.meta.aliases.includes(slug));
    if (!entry) throw new Error(`Unknown program "${slug}"`);
    const meta = entry.meta;
    const own = meta.strategies ?? registry.strategies;
    const strategies = Object.fromEntries(Object.entries(own).map(([id, s]) => [id, { id, ...s }]));

    const fixes: ContentFix[] = [];
    const modules: Module[] = meta.modules.map((m) => ({
      slug: m.key,
      title: m.title,
      summary: m.summary,
      ...(m.kind ? { kind: m.kind } : {}),
      requires: m.requires,
      achievement: m.achievement,
      units: m.steps.map((step) => {
        const { unit, fixes: unitFixes } = this.unit(registry, entry, m.key, step);
        fixes.push(...unitFixes);
        return unit;
      }),
    }));

    const program: Program = {
      slug: entry.key,
      title: meta.title,
      summary: meta.summary,
      kind: meta.kind,
      cohort: entry.cohort,
      conversation_language: meta.conversation_language,
      pass_ratio: meta.pass_ratio,
      strategies,
      content_fixes: fixes,
      modules,
    };
    assertStrategiesExist(program);
    return program;
  }

  private unit(registry: RegistryModel, program: ProgramEntry, module: string, step: Step): { unit: Unit; fixes: ContentFix[] } {
    const ref = parseRef(step.ref)!; // the validators resolved every ref
    const pkg = registry.packages.get(ref.package)!;
    const activity = pkg.activities.get(ref.activity)!;
    const language = program.meta.conversation_language;
    const src = pkg.meta.source_language;
    const check = activity.check ?? { quiz: [], open: [] };
    const answers = activity.answers ?? { quiz: {}, open: {} };

    const fixes: ContentFix[] = [];
    const quiz: QuizQuestion[] = check.quiz.map((q, i) => {
      const key = answers.quiz[q.id!];
      const base = { id: q.id, n: i + 1, prompt: q.prompt, options: q.options };
      if (!key.fix) return { ...base, correct: key.correct };
      fixes.push({ unit: step.key, question: i + 1, also_accept: key.also_accept ?? [], note: key.fix.note });
      return { ...base, correct: [...new Set([...key.correct, ...(key.also_accept ?? [])])].sort(), fix_note: key.fix.note };
    });
    const open: OpenPrompt[] = check.open.map((o, i) => {
      const key = answers.open[o.id!];
      const base = { id: o.id, n: i + 1, prompt: o.prompt, rubric: key.rubric, examples: key.examples };
      return key.grading ? { ...base, grading: { ...key.grading } } : base;
    });

    const kind = unitKindOf(activity);
    const criteria = (lang: string) => (activity.project?.criteria ?? []).map((c) => c.text[lang] ?? c.text[src] ?? Object.values(c.text)[0]);
    const source = splitContent(activity.content[src] ?? "", check.open, criteria(src));
    const localized =
      language !== src && activity.content[language] !== undefined ? splitContent(activity.content[language], check.open, criteria(language)) : null;
    const tutor = step.overrides?.tutor ?? activity.tutor;
    const objectives = new Map(pkg.objectives.map((o) => [o.id, o.text[language] ?? Object.values(o.text)[0]]));

    return {
      fixes,
      unit: {
        slug: step.key,
        title: step.overrides?.title ?? activity.meta.title[language] ?? activity.meta.title[src] ?? activity.key,
        module,
        kind,
        minutes: step.overrides?.minutes ?? activity.meta.minutes ?? 0, // 0: unknown
        objectives: (step.overrides?.objectives ?? activity.meta.objectives).map((id) => objectives.get(id) ?? id),
        ref: { package: pkg.key, step: activity.meta.provenance?.legacy?.step ?? activity.key, ...(kind === "ide" ? { kind: "ide" as const } : {}) },
        source_title: source.title,
        source_language: src,
        body: (localized ?? source).body,
        body_language: localized ? language : src,
        sections: sectionsOf((localized ?? source).body),
        quiz,
        open,
        playbook: {
          misconceptions: tutor?.misconceptions ?? [],
          hints: tutor?.hints ?? [],
          rubric: tutor?.rubric ?? [],
          strategies: tutor?.strategies ?? defaultStrategies(kind),
        },
        ide_url: kind === "ide" && pkg.meta.ide ? pkg.meta.ide.repository.replace("https://github.com/", "https://codespaces.new/") : undefined,
        translations: translations(activity, pkg, language),
        source: {
          package: pkg.key,
          package_version: pkg.meta.version,
          activity: activity.key,
          activity_version: activity.meta.version,
          activity_kind: activity.meta.kind,
          registry_rev: this.rev,
        },
        ...(step.role !== "required" ? { role: step.role } : {}),
        ...(activity.meta.exercise ? { exercise: exerciseOf(activity) } : {}),
        ...(activity.project ? { project: projectOf(activity, language, src) } : {}),
        ...(activity.meta.variants ? { variants: variantsOf(registry, activity, language, src) } : {}),
      },
    };
  }
}

/** What an exercise starts from: its text files (never key/), and how it's checked. */
function exerciseOf(activity: ActivityEntry): UnitExercise {
  const ex = activity.meta.exercise!;
  const files = [...activity.files].flatMap(([path, text]) => (text === null ? [] : [{ path, text }]));
  return { assessment: ex.assessment, ...(ex.runtime ? { runtime: ex.runtime } : {}), ...(ex.entry ? { entry: ex.entry } : {}), files };
}

function projectOf(activity: ActivityEntry, language: string, src: string): UnitProject {
  const p = activity.project!;
  return {
    ...(p.template_url ? { template_url: p.template_url } : {}),
    delivery: p.delivery,
    criteria: p.criteria.map((c) => ({ id: c.id, text: c.text[language] ?? c.text[src] ?? Object.values(c.text)[0] })),
  };
}

/** Each option: its title (the activity it uses, e.g. the company) and this activity's own text for it, without its heading. */
function variantsOf(registry: RegistryModel, activity: ActivityEntry, language: string, src: string): UnitVariants {
  const v = activity.meta.variants!;
  const set = registry.packages.get(v.set)!;
  return {
    set: v.set,
    options: v.items.map((item) => {
      const option = set.activities.get(parseRef(item.uses)!.activity)!;
      const text = activity.variants[item.key]?.[language] ?? activity.variants[item.key]?.[src] ?? "";
      return {
        key: item.key,
        title: option.meta.title[language] ?? option.meta.title[set.meta.source_language] ?? item.key,
        body: text.replace(/^# .*\n+/, "").trim(),
      };
    }),
  };
}

/** The question translations a unit shows: the program's language (when the activity has it) and any other translated check. */
function translations(activity: ActivityEntry, pkg: PackageEntry, language: string): Unit["translations"] {
  const out: Unit["translations"] = {};
  const langs = new Set(Object.keys(activity.checkTranslations));
  if (language !== pkg.meta.source_language && activity.content[language] !== undefined) langs.add(language);
  for (const lang of [...langs].sort()) {
    const t = activity.checkTranslations[lang];
    out[lang] = {
      quiz: t?.quiz.length ? t.quiz.map(({ prompt, options }) => ({ prompt, options })) : undefined,
      open: t?.open.length ? t.open.map(({ prompt }) => ({ prompt })) : undefined,
    };
  }
  return out;
}

/**
 * "# Title\n\n<body>\n" back into its title and the body the platform shows: open questions where their markers
 * are, a project's criteria as a list. A variant's marker stays: its text depends on the learner's choice (bodyFor).
 */
function splitContent(text: string, open: { id?: string }[], criteria: string[]): { title: string; body: string } {
  const m = text.match(/^# (.*)\n\n/);
  const rest = (m ? text.slice(m[0].length) : text).replace(/\n$/, "");
  const body = rest
    .replace(/<!-- check: ([a-z0-9-]+) -->/g, (marker, id: string) => {
      const n = open.findIndex((o) => o.id === id) + 1;
      return n > 0 ? openPlaceholder(n) : marker;
    })
    .replace("<!-- criteria -->", criteria.map((c) => `- ${c}`).join("\n"));
  return { title: m ? m[1] : "", body };
}
