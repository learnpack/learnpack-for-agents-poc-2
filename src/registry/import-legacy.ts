// Importer v0: the POC's legacy content/ (LearnPack packages + program YAML + grading files) into the registry
// format. It reads through FileContentSource, so every check the platform ran on those files still runs, and
// reads raw only what the domain drops (each language's title and body, what a program authored by hand).
// Same input, same output, same commit: iteration is sorted and nothing depends on the clock.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, sep } from "node:path";
import { parse as parseYaml, stringify } from "yaml";
import { FileContentSource } from "../domain/content.js";
import { parseStep, type ParsedStep } from "../domain/markdown.js";
import type { Playbook, Program, Unit, UnitRef } from "../domain/types.js";
import { formatIssue, issue, type Issue } from "./issues.js";
import { RegistryRepo } from "./repo.js";
import { sourceHash, type Provenance } from "./schema.js";
import { validateRegistry } from "./validate.js";
import { activityKey, kebab, markOpen, natural, provenance, treeDigest, writer } from "./write.js";

export { activityKey, markOpen } from "./write.js";

export const IMPORTER_VERSION = 1;
const VERSION = "1.0.0";
const IMPORT_DATE = "2026-10-03T00:00:00Z";
const IMPORTER: { name: string; email: string } = { name: "LearnPack importer", email: "importer@learnpack.invalid" };

interface RawUnit {
  slug: string;
  title: string;
  ref: UnitRef;
  minutes: number;
  objectives: string[];
  playbook?: Partial<Playbook>;
  translations?: Unit["translations"];
}

interface RawProgram {
  slug: string;
  title: string;
  summary: string;
  kind?: Program["kind"];
  cohort?: unknown;
  conversation_language: string;
  pass_ratio: number;
  strategies?: Record<string, unknown>;
  content_fixes?: { unit: string; question: number; also_accept: number[]; note: string }[];
  modules: { slug: string; title: string; summary: string; kind?: string; requires?: string[]; achievement?: unknown; units: RawUnit[] }[];
}

/** One legacy step as an activity, from the first program that uses it. */
interface ActivityDraft {
  pkg: string;
  step: string;
  key: string;
  unit: Unit;
  raw: RawUnit;
  program: string;
  language: string;
  objectiveIds: string[];
}

export interface ImportResult {
  digest: string;
  rev: string;
  warnings: Issue[];
  /** Legacy step folders no program uses (not imported). */
  skipped: string[];
}

/** sha256 over every file under the legacy root: what the registry was built from. */
export function legacyDigest(contentRoot: string): string {
  return treeDigest(contentRoot);
}

export async function importLegacy(opts: { contentRoot: string; registryPath: string; commit?: boolean }): Promise<ImportResult> {
  const root = opts.contentRoot.endsWith(sep) || opts.contentRoot.endsWith("/") ? opts.contentRoot : opts.contentRoot + sep;
  const out = opts.registryPath;
  const warnings: Issue[] = [];
  const digest = legacyDigest(root);
  const source = new FileContentSource(root);
  const sources = readSources(join(root, "packages", "SOURCES.md"));

  const put = writer(out);

  // Programs in key order: the first one to use a step defines its activity; the others override what differs.
  const programKeys = await source.listPrograms();
  const programs = new Map<string, { program: Program; raw: RawProgram }>();
  for (const key of programKeys) {
    const raw = parseYaml(readFileSync(join(root, "programs", `${key}.yaml`), "utf-8")) as RawProgram;
    programs.set(key, { program: await source.loadProgram(key), raw });
  }

  // Activity keys per package, in the legacy folders' natural order.
  const used = new Map<string, Set<string>>();
  for (const { program } of programs.values()) {
    for (const u of program.modules.flatMap((m) => m.units)) {
      if (!used.has(u.ref.package)) used.set(u.ref.package, new Set());
      used.get(u.ref.package)!.add(u.ref.step);
    }
  }
  const keyOf = new Map<string, string>(); // "pkg/step" → activity key
  const paths = new Map<string, string[]>();
  const skipped: string[] = [];
  for (const pkg of [...used.keys()].sort()) {
    const steps = readdirSync(join(root, "packages", pkg, "exercises")).sort(natural);
    const taken = new Set<string>();
    const path: string[] = [];
    for (const step of steps) {
      if (!used.get(pkg)!.has(step)) {
        skipped.push(`${pkg}/${step}`);
        continue;
      }
      const base = activityKey(step);
      let key = base;
      for (let n = 2; taken.has(key); n++) key = `${base}-${n}`;
      if (key !== base) warnings.push(issue("key_collision_renamed", `packages/${pkg}/activities/${key}`, `legacy step "${step}" would be "${base}"`));
      taken.add(key);
      keyOf.set(`${pkg}/${step}`, key);
      path.push(key);
    }
    paths.set(pkg, path);
  }

  // Objectives: one id per text and package, assigned once.
  const objectives = new Map<string, Map<string, { id: string; lang: string; program: string }>>();
  const objectiveIds = (pkg: string, texts: string[], lang: string, program: string): string[] => {
    if (!objectives.has(pkg)) objectives.set(pkg, new Map());
    const byText = objectives.get(pkg)!;
    return texts.map((text) => {
      const known = byText.get(text);
      if (known) return known.id;
      const ids = new Set([...byText.values()].map((o) => o.id));
      const base = kebab(text);
      let id = base;
      for (let n = 2; ids.has(id); n++) id = `${base}-${n}`;
      byText.set(text, { id, lang, program });
      return id;
    });
  };

  const activities = new Map<string, ActivityDraft>();
  const programFiles: [string, unknown, unknown][] = [];
  for (const [progKey, { program, raw }] of programs) {
    const rawUnits = new Map(raw.modules.flatMap((m) => m.units).map((u) => [u.slug, u]));
    const modules = program.modules.map((m) => {
      const rawModule = raw.modules.find((rm) => rm.slug === m.slug)!;
      return {
        key: m.slug,
        title: m.title,
        summary: m.summary,
        kind: m.kind,
        requires: m.requires,
        achievement: rawModule.achievement,
        steps: m.units.map((u) => {
          const id = `${u.ref.package}/${u.ref.step}`;
          const ru = rawUnits.get(u.slug)!;
          const ids = objectiveIds(u.ref.package, u.objectives, program.conversation_language, progKey);
          const first = activities.get(id);
          const overrides: Record<string, unknown> = {};
          if (!first) {
            activities.set(id, { pkg: u.ref.package, step: u.ref.step, key: keyOf.get(id)!, unit: u, raw: ru, program: progKey, language: program.conversation_language, objectiveIds: ids });
          } else {
            if (first.unit.kind !== u.kind) throw new Error(`${id}: ${first.program} uses it as ${first.unit.kind}, ${progKey} as ${u.kind}`);
            if (u.title !== first.unit.title) overrides.title = u.title;
            if (u.minutes !== first.unit.minutes) overrides.minutes = u.minutes;
            if (ids.join() !== first.objectiveIds.join()) overrides.objectives = ids;
            if (JSON.stringify(ru.playbook ?? null) !== JSON.stringify(first.raw.playbook ?? null)) overrides.tutor = tutorLayer(ru.playbook, progKey) ?? {};
            if (JSON.stringify(ru.translations ?? null) !== JSON.stringify(first.raw.translations ?? null)) {
              throw new Error(`${id}: ${first.program} and ${progKey} translate its questions differently`);
            }
            const fixes = (p: RawProgram, slug: string) => JSON.stringify((p.content_fixes ?? []).filter((f) => f.unit === slug).map(({ unit: _u, ...f }) => f));
            if (fixes(raw, u.slug) !== fixes(programs.get(first.program)!.raw, first.unit.slug)) {
              throw new Error(`${id}: ${first.program} and ${progKey} fix its answers differently`);
            }
          }
          return {
            key: u.slug,
            ref: `${u.ref.package}@${VERSION}/${keyOf.get(id)}`,
            role: "required",
            overrides: Object.keys(overrides).length ? overrides : undefined,
          };
        }),
      };
    });
    programFiles.push([
      progKey,
      {
        key: progKey,
        slug: program.slug,
        aliases: [],
        title: program.title,
        summary: program.summary,
        kind: program.kind,
        conversation_language: program.conversation_language,
        pass_ratio: program.pass_ratio,
        strategies: raw.strategies,
        modules,
        provenance: provenance({ legacy: { path: `content/programs/${progKey}.yaml` } }),
      },
      raw.cohort,
    ]);
  }

  // Packages and their activities.
  const languages = new Set<string>();
  for (const pkg of [...paths.keys()]) {
    const pkgDir = join(root, "packages", pkg);
    const learn = JSON.parse(readFileSync(join(pkgDir, "learn.json"), "utf-8")) as { title?: Record<string, string> | string; repository?: string; derived_from?: string };
    // A copy made to diverge: new ids, and the provenance of the package and step it was copied from.
    const derived = learn.derived_from;
    if (derived && !paths.has(derived)) throw new Error(`${pkg}: derived from "${derived}", which no program uses`);
    const derivedFrom = (step?: string) => {
      if (!derived) return undefined;
      const activity = step ? keyOf.get(`${derived}/${step}`) : undefined;
      if (step && !activity) throw new Error(`${pkg}: step "${step}" is not in "${derived}", which it is derived from`);
      return { package: derived, version: VERSION, ...(activity ? { activity, activity_version: VERSION } : {}) };
    };
    const pkgLanguages = new Set<string>();
    let sourceLanguage = "";
    for (const key of paths.get(pkg)!) {
      const draft = [...activities.values()].find((a) => a.pkg === pkg && a.key === key)!;
      const written = writeActivity(draft, root, put, programs.get(draft.program)!.raw, derivedFrom(draft.step));
      sourceLanguage = written.sourceLanguage;
      for (const l of written.languages) pkgLanguages.add(l);
    }
    for (const l of pkgLanguages) languages.add(l);
    const src = sources.get(pkg);
    put(`packages/${pkg}/package.yaml`, {
      key: pkg,
      version: VERSION,
      title: typeof learn.title === "string" ? { [sourceLanguage]: learn.title } : Object.fromEntries(Object.entries(learn.title ?? { [sourceLanguage]: pkg }).map(([l, t]) => [l === "us" ? "en" : l, t])),
      slug: pkg,
      aliases: [],
      source_language: sourceLanguage,
      languages: [...pkgLanguages].sort(),
      ide: learn.repository ? { repository: learn.repository } : undefined,
      path: paths.get(pkg),
      provenance: provenance({ source: src ? { repo: src.repo, path: "", sha: src.sha } : undefined, legacy: { path: `content/packages/${pkg}` }, derived_from: derivedFrom() }),
    });
    put(
      `packages/${pkg}/objectives.yaml`,
      [...(objectives.get(pkg)?.entries() ?? [])].map(([text, o]) => ({
        id: o.id,
        text: { [o.lang]: text },
        provenance: provenance({ legacy: { path: `content/programs/${o.program}.yaml` } }),
      })),
    );
  }

  for (const [key, file, cohort] of programFiles) {
    put(`programs/${key}/program.yaml`, file);
    if (cohort) put(`programs/${key}/cohort.demo.yaml`, cohort);
  }
  put("strategies.yaml", parseYaml(readFileSync(join(root, "strategies.yaml"), "utf-8")));
  put("registry.yaml", { format: 1, languages: [...languages].sort(), importer: { version: IMPORTER_VERSION, input_digest: digest } });

  const result = validateRegistry(out);
  const errors = result.issues.filter((i) => i.severity === "error");
  if (errors.length) throw new Error(`The imported registry has ${errors.length} error(s):\n${errors.map(formatIssue).join("\n")}`);
  warnings.push(...result.issues);

  let rev = "uncommitted";
  if (opts.commit !== false && RegistryRepo.available()) {
    const repo = new RegistryRepo(out);
    repo.init();
    rev = repo.commitAll(`[Author: importer] [Import] legacy content/ → registry v${IMPORTER_VERSION}\n\ninput: ${digest}`, IMPORTER, IMPORT_DATE);
    for (const pkg of [...paths.keys()].sort()) repo.tag(`${pkg}@${VERSION}`);
  }
  return { digest, rev, warnings, skipped };
}

function writeActivity(
  a: ActivityDraft,
  root: string,
  put: (rel: string, data: unknown) => void,
  raw: RawProgram,
  derivedFrom?: Provenance["derived_from"],
): { sourceLanguage: string; languages: string[] } {
  const dir = `packages/${a.pkg}/activities/${a.key}`;
  const stepDir = join(root, "packages", a.pkg, "exercises", a.step);
  const u = a.unit;
  const src = u.source_language;
  const parsed = new Map<string, ParsedStep>([[src, parseStep(readFileSync(join(stepDir, "README.md"), "utf-8"))]]);
  for (const f of readdirSync(stepDir).sort()) {
    const lang = f.match(/^README\.([a-z]{2})\.md$/)?.[1];
    if (lang && lang !== src) parsed.set(lang === "us" ? "en" : lang, parseStep(readFileSync(join(stepDir, f), "utf-8")));
  }
  const legacy = { path: `content/packages/${a.pkg}/exercises/${a.step}`, step: a.step };

  // Prose: the title, then the body with each open question as a marker.
  const contents = new Map<string, string>();
  for (const [lang, p] of parsed) contents.set(lang, `# ${p.title}\n\n${markOpen(p.body, p.open.length)}\n`);
  for (const [lang, text] of contents) put(`${dir}/content.${lang}.md`, text);

  // Questions: ids by source position, assigned once.
  const source = parsed.get(src)!;
  const quizIds = source.quiz.map((_, i) => `q${i + 1}`);
  const openIds = source.open.map((_, i) => `o${i + 1}`);
  let checkText: string | null = null;
  if (source.quiz.length || source.open.length) {
    checkText = stringify(
      {
        quiz: source.quiz.map((q, i) => ({ id: quizIds[i], prompt: q.prompt, options: q.options })),
        open: source.open.map((o, i) => ({ id: openIds[i], prompt: o.prompt })),
      },
      { lineWidth: 0 },
    );
    put(`${dir}/check.yaml`, checkText);

    const fixes = (raw.content_fixes ?? []).filter((f) => f.unit === u.slug);
    put(`${dir}/check.key.yaml`, {
      quiz: Object.fromEntries(
        source.quiz.map((q, i) => {
          const fix = fixes.find((f) => f.question === q.n);
          return [
            quizIds[i],
            {
              correct: q.correct,
              also_accept: fix?.also_accept,
              fix: fix ? { note: fix.note, provenance: provenance({ origin: "authored", legacy: { path: `content/programs/${a.program}.yaml` } }) } : undefined,
            },
          ];
        }),
      ),
      open: Object.fromEntries(
        u.open.map((o, i) => [openIds[i], { rubric: o.rubric, examples: o.examples, grading: o.grading ? { ...o.grading } : undefined }]),
      ),
    });
  }

  // Translations of the questions: the unit's merged view (what the program authored wins over the package's).
  const translationLangs = new Set([...contents.keys()].filter((l) => l !== src));
  for (const [lang, t] of Object.entries(u.translations)) {
    if (!t.quiz?.length && !t.open?.length) continue;
    translationLangs.add(lang);
    put(`${dir}/check.${lang}.yaml`, {
      quiz: (t.quiz ?? []).map((q, i) => ({ id: quizIds[i], prompt: q.prompt, options: q.options })),
      open: (t.open ?? []).map((o, i) => ({ id: openIds[i], prompt: o.prompt })),
    });
  }

  const hash = sourceHash(src, contents.get(src)!, checkText);
  const title: Record<string, string> = { [a.language]: u.title };
  if (src !== a.language) title[src] = source.title;
  put(`${dir}/activity.yaml`, {
    key: a.key,
    kind: u.kind === "ide" ? "exercise" : u.kind === "lesson" ? "lesson" : "check",
    version: VERSION,
    title,
    aliases: [],
    minutes: u.minutes,
    objectives: a.objectiveIds,
    translations: Object.fromEntries(
      [...translationLangs].sort().map((lang) => {
        const authored = a.raw.translations?.[lang];
        return [
          lang,
          {
            translated_from: hash,
            provenance: authored
              ? provenance({ origin: "authored", legacy: { path: `content/programs/${a.program}.yaml` } })
              : provenance({ legacy: { path: `${legacy.path}/README.${lang}.md` } }),
          },
        ];
      }),
    ),
    provenance: provenance({ legacy, derived_from: derivedFrom }),
  });

  const tutor = tutorLayer(a.raw.playbook, a.program);
  if (tutor) put(`${dir}/layers/tutor.yaml`, tutor);
  return { sourceLanguage: src, languages: [...contents.keys()] };
}

/** The program's playbook for a unit, as a tutor layer. Only what was authored: defaults stay in the platform. */
function tutorLayer(playbook: Partial<Playbook> | undefined, program: string): Record<string, unknown> | null {
  if (!playbook) return null;
  return {
    misconceptions: playbook.misconceptions,
    hints: playbook.hints,
    rubric: playbook.rubric,
    strategies: playbook.strategies,
    provenance: provenance({ legacy: { path: `content/programs/${program}.yaml` } }),
  };
}

function readSources(file: string): Map<string, { repo: string; sha: string }> {
  const map = new Map<string, { repo: string; sha: string }>();
  if (!existsSync(file)) return map;
  for (const line of readFileSync(file, "utf-8").split("\n")) {
    const m = line.match(/^\|\s*`([^`]+)`\s*\|\s*(https?:\/\/\S+)\s*\|\s*`([0-9a-f]+)`/);
    if (m) map.set(m[1], { repo: m[2], sha: m[3] });
  }
  return map;
}
