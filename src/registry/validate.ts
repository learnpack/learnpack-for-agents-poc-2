// Cross-file checks over a registry read into memory. Each one guards against a known content
// problem; the importer runs them before committing and `registry:check` runs them on demand.
import { defaultStrategies } from "../domain/content.js";
import { issue, type Issue } from "./issues.js";
import { readRegistry, unitKindOf, type ActivityEntry, type PackageEntry, type RegistryModel } from "./read.js";
import { ASSET_REF, parseRef, sourceHash, type CheckFile } from "./schema.js";

const KNOWN_KINDS = new Set(["lesson", "check", "exercise", "project"]);
/** What only the server may see: a marked option, a rubric block, a solution, a pointer to a server-only file. */
const LEAKS: [RegExp, string][] = [
  [/^\s*[-*]\s+\[[xX]\]/m, "a marked option (- [x])"],
  [/```question/, "an open-question block with its rubric"],
  [/\beval="/, "an eval= rubric"],
  [/\.key\.(ya?ml|md)\b/, "a reference to a key file"],
  [/\bkey\/(solution|tests)\//, "a path into key/"],
  [/solution\.hide\./, "a hidden solution file"],
];
/** A solution's file name, wherever it sits under files/. */
const SOLUTION_FILE = /(^|\/)[^/]*(\.hide\.|solution)[^/]*$/i;

export interface ValidationResult {
  ok: boolean;
  issues: Issue[];
  model: RegistryModel;
}

export function validateRegistry(root: string): ValidationResult {
  const { model, issues } = readRegistry(root);
  issues.push(...crossCheck(model));
  issues.sort((a, b) => a.path.localeCompare(b.path) || a.code.localeCompare(b.code) || a.message.localeCompare(b.message));
  return { ok: !issues.some((i) => i.severity === "error"), issues, model };
}

export function crossCheck(model: RegistryModel): Issue[] {
  const issues: Issue[] = [];
  const badLang = (code: string) => !/^[a-z]{2}$/.test(code) || code === "us";

  for (const code of model.meta?.languages ?? []) if (badLang(code)) issues.push(issue("language_code_invalid", "registry.yaml", `"${code}"`));
  aliasCheck(
    [...model.packages.values()].map((p) => ({ key: p.key, slug: p.meta.slug, aliases: p.meta.aliases, path: `${p.path}/package.yaml` })),
    issues,
  );
  aliasCheck(
    [...model.programs.values()].map((p) => ({ key: p.key, slug: p.meta.slug, aliases: p.meta.aliases, path: `${p.path}/program.yaml` })),
    issues,
  );

  for (const pkg of model.packages.values()) {
    const pkgFile = `${pkg.path}/package.yaml`;
    for (const code of [pkg.meta.source_language, ...pkg.meta.languages, ...Object.keys(pkg.meta.title)]) {
      if (badLang(code)) issues.push(issue("language_code_invalid", pkgFile, `"${code}"`));
    }
    for (const key of pkg.meta.path) {
      if (!pkg.activities.has(key)) issues.push(issue("path_unknown_activity", pkgFile, `"${key}" is not in activities/`));
    }
    const objectiveIds = new Set<string>();
    for (const o of pkg.objectives) {
      if (objectiveIds.has(o.id)) issues.push(issue("duplicate_key", `${pkg.path}/objectives.yaml`, `objective "${o.id}" twice`));
      objectiveIds.add(o.id);
    }
    aliasCheck(
      [...pkg.activities.values()].map((a) => ({ key: a.key, slug: a.meta.slug ?? a.key, aliases: a.meta.aliases, path: `${a.path}/activity.yaml` })),
      issues,
    );
    for (const a of pkg.activities.values()) {
      activityCheck(a, pkg.meta.source_language, pkg.meta.languages, objectiveIds, issues);
      variantCheck(a, pkg.meta.source_language, model, issues);
    }
    assetCheck(pkg, issues);
  }

  for (const prog of model.programs.values()) {
    const file = `${prog.path}/program.yaml`;
    if (badLang(prog.meta.conversation_language)) issues.push(issue("language_code_invalid", file, `"${prog.meta.conversation_language}"`));
    const strategies = { ...model.strategies, ...(prog.meta.strategies ?? {}) };
    const moduleKeys = new Set<string>();
    const stepKeys = new Set<string>();
    for (const m of prog.meta.modules) {
      if (moduleKeys.has(m.key)) issues.push(issue("duplicate_key", file, `module "${m.key}" twice`));
      moduleKeys.add(m.key);
      for (const s of m.steps) {
        if (stepKeys.has(s.key)) issues.push(issue("duplicate_key", file, `step "${s.key}" twice`));
        stepKeys.add(s.key);
        const ref = parseRef(s.ref);
        const pkg = ref && model.packages.get(ref.package);
        if (!ref || !pkg || !pkg.activities.has(ref.activity)) {
          issues.push(issue("ref_unresolved", file, `step "${s.key}" → ${s.ref}`));
          continue;
        }
        if (pkg.meta.version !== ref.version) issues.push(issue("pin_mismatch", file, `step "${s.key}" pins ${ref.version}; ${ref.package} is ${pkg.meta.version}`));
        // The strategies the tutor will get for this step: the step's, the activity's or the platform's default for its kind.
        const activity = pkg.activities.get(ref.activity)!;
        const [where, ids] = s.overrides?.tutor?.strategies
          ? [`${file} (step "${s.key}")`, s.overrides.tutor.strategies]
          : activity.tutor?.strategies
            ? [`${activity.path}/layers/tutor.yaml`, activity.tutor.strategies]
            : [`${activity.path}/activity.yaml (default for its kind)`, defaultStrategies(unitKindOf(activity))];
        for (const id of ids) if (!strategies[id]) issues.push(issue("unknown_strategy", where, `"${id}" isn't defined for program ${prog.key}`));
      }
    }
    for (const m of prog.meta.modules) {
      for (const r of m.requires) if (!moduleKeys.has(r)) issues.push(issue("requires_unknown_module", file, `module "${m.key}" requires "${r}"`));
    }
  }
  return issues;
}

function activityCheck(
  a: ActivityEntry,
  sourceLanguage: string,
  languages: string[],
  objectiveIds: Set<string>,
  issues: Issue[],
): void {
  const file = `${a.path}/activity.yaml`;
  if (!KNOWN_KINDS.has(a.meta.kind)) issues.push(issue("unknown_activity_kind", file, `kind "${a.meta.kind}"`));
  for (const code of Object.keys(a.meta.title)) if (!/^[a-z]{2}$/.test(code) || code === "us") issues.push(issue("language_code_invalid", file, `title "${code}"`));
  for (const id of a.meta.objectives) if (!objectiveIds.has(id)) issues.push(issue("ref_unresolved", file, `objective "${id}" isn't in objectives.yaml`));

  // Nothing a learner can see may carry an answer.
  for (const [path, text] of learnerFacing(a)) {
    for (const [pattern, what] of LEAKS) if (pattern.test(text)) issues.push(issue("server_only_leak", path, what));
  }
  for (const f of a.files.keys()) if (SOLUTION_FILE.test(f)) issues.push(issue("solution_in_files", `${a.path}/files/${f}`, "a solution's file name"));

  // Exercises say how they're checked; projects say where their criteria go.
  const ex = a.meta.exercise;
  if (ex?.entry && !a.files.has(ex.entry)) issues.push(issue("exercise_entry_missing", file, `"${ex.entry}" isn't in files/`));
  if (ex?.assessment === "tests") {
    const missing = (ex.tests ?? []).filter((t) => !a.keyFiles.includes(`tests/${t}`));
    if (!ex.tests?.length || missing.length) issues.push(issue("exercise_tests_missing", file, ex.tests?.length ? `not in key/tests/: ${missing.join(", ")}` : "no tests listed"));
  }
  if (a.meta.kind === "project" && !a.project) issues.push(issue("schema_invalid", a.path, "a project without project.yaml"));
  if (a.project?.criteria.length && !Object.values(a.content).some((t) => t.includes("<!-- criteria -->"))) {
    issues.push(issue("criteria_marker_missing", file, `${a.project.criteria.length} criteria`));
  }

  // Questions and their keys, by id.
  const check = a.check ?? { quiz: [], open: [] };
  const ids = new Set<string>();
  for (const [kind, list] of [["quiz", check.quiz], ["open", check.open]] as const) {
    list.forEach((q, i) => {
      if (!q.id) {
        issues.push(issue("question_id_missing", `${a.path}/check.yaml`, `${kind} question ${i + 1}`));
        return;
      }
      if (ids.has(q.id)) issues.push(issue("duplicate_key", `${a.path}/check.yaml`, `question "${q.id}" twice`));
      ids.add(q.id);
      const keyed = kind === "quiz" ? a.answers?.quiz[q.id] : a.answers?.open[q.id];
      if (!keyed) issues.push(issue("question_without_key", `${a.path}/check.key.yaml`, `"${q.id}" has no key`));
      if (kind === "quiz" && keyed) {
        const max = (q as CheckFile["quiz"][number]).options.length;
        const k = a.answers!.quiz[q.id];
        for (const n of [...k.correct, ...(k.also_accept ?? [])]) {
          if (n > max) issues.push(issue("schema_invalid", `${a.path}/check.key.yaml`, `"${q.id}" accepts option ${n} of ${max}`));
        }
      }
    });
  }
  for (const [kind, keyed] of [["quiz", a.answers?.quiz ?? {}], ["open", a.answers?.open ?? {}]] as const) {
    for (const id of Object.keys(keyed)) {
      const exists = (kind === "quiz" ? check.quiz : check.open).some((q) => q.id === id);
      if (!exists) issues.push(issue("key_without_question", `${a.path}/check.key.yaml`, `${kind} "${id}"`));
    }
  }

  // Translations: present, same questions, made from the current source.
  const source = a.content[sourceLanguage];
  if (source === undefined) issues.push(issue("translation_missing", file, `no content.${sourceLanguage}.md (the package's source language)`));
  for (const lang of languages) {
    if (lang !== sourceLanguage && a.content[lang] === undefined) issues.push(issue("translation_missing", file, `no content.${lang}.md`));
  }
  for (const [lang, t] of Object.entries(a.checkTranslations)) {
    const path = `${a.path}/check.${lang}.yaml`;
    const sameQuiz = t.quiz.length === check.quiz.length && t.quiz.every((q, i) => q.id === check.quiz[i].id && q.options.length === check.quiz[i].options.length);
    const sameOpen = t.open.length === check.open.length && t.open.every((q, i) => q.id === check.open[i].id);
    // A translation may cover only part of a check (quiz or open), never ask something else.
    if ((t.quiz.length > 0 && !sameQuiz) || (t.open.length > 0 && !sameOpen)) issues.push(issue("translation_shape_mismatch", path, `doesn't match check.yaml`));
    const text = [...t.quiz.flatMap((q) => [q.prompt, ...q.options]), ...t.open.map((q) => q.prompt)].join("\n");
    for (const [pattern, what] of LEAKS) if (pattern.test(text)) issues.push(issue("server_only_leak", path, what));
  }
  if (source !== undefined) {
    const current = sourceHash(sourceLanguage, source, a.checkText);
    for (const [lang, t] of Object.entries(a.meta.translations)) {
      if (t.translated_from !== current) issues.push(issue("translation_stale", file, `${lang} was made from ${t.translated_from}; the source is now ${current}`));
    }
  }
}

/** Every text of an activity a learner can see, by registry path. */
export function learnerFacing(a: ActivityEntry): [string, string][] {
  const out: [string, string][] = Object.entries(a.content).map(([lang, text]) => [`${a.path}/content.${lang}.md`, text]);
  if (a.checkText !== null) out.push([`${a.path}/check.yaml`, a.checkText]);
  if (a.projectText !== null) out.push([`${a.path}/project.yaml`, a.projectText]);
  for (const [f, text] of a.files) if (text !== null) out.push([`${a.path}/files/${f}`, text]);
  for (const [v, langs] of Object.entries(a.variants)) {
    for (const [lang, text] of Object.entries(langs)) out.push([`${a.path}/variants/${v}/content.${lang}.md`, text]);
  }
  return out;
}

function variantCheck(a: ActivityEntry, sourceLanguage: string, model: RegistryModel, issues: Issue[]): void {
  const variants = a.meta.variants;
  if (!variants) return;
  const file = `${a.path}/activity.yaml`;
  const set = model.packages.get(variants.set);
  if (!set) issues.push(issue("variant_unresolved", file, `set "${variants.set}" isn't a package`));
  for (const item of variants.items) {
    const ref = parseRef(item.uses);
    if (!ref || ref.package !== variants.set || !set?.activities.has(ref.activity) || set.meta.version !== ref.version) {
      issues.push(issue("variant_unresolved", file, `"${item.key}" → ${item.uses}`));
    }
    if (a.variants[item.key]?.[sourceLanguage] === undefined) issues.push(issue("variant_content_missing", file, `no variants/${item.key}/content.${sourceLanguage}.md`));
  }
}

/** Images: every reference resolves, every image is used, every image says what it shows. */
function assetCheck(pkg: PackageEntry, issues: Issue[]): void {
  const used = new Set<string>();
  for (const a of pkg.activities.values()) {
    for (const [path, text] of learnerFacing(a)) {
      for (const [, alt, name] of text.matchAll(ASSET_REF)) {
        used.add(name);
        if (!pkg.assets.has(name)) issues.push(issue("asset_missing", path, `asset:${name}`));
        else if (!alt.trim()) issues.push(issue("image_alt_missing", path, `asset:${name}`));
      }
    }
  }
  for (const name of pkg.assets.keys()) if (!used.has(name)) issues.push(issue("asset_unused", `${pkg.path}/assets/${name}`, "no activity shows it"));
}

function aliasCheck(entities: { key: string; slug: string; aliases: string[]; path: string }[], issues: Issue[]): void {
  const owner = new Map<string, string>();
  for (const e of entities) {
    owner.set(e.key, e.key);
    owner.set(e.slug, e.key);
  }
  for (const e of entities) {
    for (const alias of e.aliases) {
      const taken = owner.get(alias);
      if (taken && taken !== e.key) issues.push(issue("alias_collision", e.path, `alias "${alias}" is ${taken}'s name`));
    }
  }
}
