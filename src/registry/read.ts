// Reads a registry working tree into memory. What doesn't parse is reported, not thrown: the validators and
// `registry:check` want every problem at once, and the content source refuses to start on any error.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { parse as parseYaml } from "yaml";
import type { ZodType } from "zod";
import type { Cohort, UnitKind } from "../domain/types.js";
import { issue, type Issue } from "./issues.js";
import {
  ActivityFile,
  CheckFile,
  CheckKeyFile,
  CohortDemoFile,
  ASSET_NAME,
  ObjectivesFile,
  PackageFile,
  ProgramFile,
  ProjectFile,
  RegistryFile,
  Strategies,
  TutorLayer,
  type Objective,
} from "./schema.js";

export interface ActivityEntry {
  key: string;
  /** Registry-relative folder, forward slashes. */
  path: string;
  meta: ActivityFile;
  /** Prose by language (content.<lang>.md). */
  content: Record<string, string>;
  check: CheckFile | null;
  /** check.yaml as written: part of what a translation is made from. */
  checkText: string | null;
  checkTranslations: Record<string, CheckFile>;
  answers: CheckKeyFile | null;
  tutor: TutorLayer | null;
  /** files/: what the learner starts from, by path. Text up to 256 KB is kept (leak checks); otherwise null. */
  files: Map<string, string | null>;
  /** key/: server-only paths (solution/…, tests/…, solution.md). Never read for a learner. */
  keyFiles: string[];
  project: ProjectFile | null;
  /** project.yaml as written: learner-facing, so it's scanned for leaks. */
  projectText: string | null;
  /** variants/<key>/content.<lang>.md */
  variants: Record<string, Record<string, string>>;
  /** layers/teacher.<lang>.md: for staff only. */
  teacher: Record<string, string>;
}

export interface PackageEntry {
  key: string;
  path: string;
  meta: PackageFile;
  objectives: Objective[];
  activities: Map<string, ActivityEntry>;
  /** assets/<name> → size in bytes. */
  assets: Map<string, number>;
}

export interface ProgramEntry {
  key: string;
  path: string;
  meta: ProgramFile;
  cohort?: Cohort;
  teacher: { program?: string; modules: Record<string, string> };
}

export interface RegistryModel {
  root: string;
  meta: RegistryFile | null;
  strategies: Strategies;
  packages: Map<string, PackageEntry>;
  programs: Map<string, ProgramEntry>;
}

/** Legacy LearnPack and BreatheCode metadata files: their content belongs in package.yaml or activity.yaml. */
const LEGACY_METADATA = new Set(["learn.json", "bc.json", "sidebar.json", "config.json", "initialSyllabus.json", "package-manifest.json"]);
const TEXT = new Set([".md", ".yaml", ".yml", ".json", ".py", ".ts", ".js", ".txt", ".csv", ".sql", ".html", ".css"]);
const TEXT_LIMIT = 256 * 1024;
const ACTIVITY_FILE = /^(activity\.yaml|project\.yaml|check\.yaml|check\.key\.yaml|content\.[a-z]+\.md|check\.[a-z]+\.yaml)$/;

export function readRegistry(root: string): { model: RegistryModel; issues: Issue[] } {
  const issues: Issue[] = [];
  const model: RegistryModel = { root, meta: null, strategies: {}, packages: new Map(), programs: new Map() };

  const load = <T>(rel: string, schema: ZodType<T>): T | null => {
    const file = join(root, rel);
    if (!existsSync(file)) return null;
    let raw: unknown;
    try {
      raw = parseYaml(readFileSync(file, "utf-8"));
    } catch (err) {
      issues.push(issue("schema_invalid", rel, `not valid YAML: ${(err as Error).message.split("\n")[0]}`));
      return null;
    }
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      issues.push(issue("schema_invalid", rel, `${first.path.join(".") || "(root)"}: ${first.message}`));
      return null;
    }
    return parsed.data;
  };

  model.meta = load("registry.yaml", RegistryFile);
  if (!model.meta) issues.push(issue("schema_invalid", "registry.yaml", "missing or invalid registry.yaml"));
  model.strategies = load("strategies.yaml", Strategies) ?? {};

  for (const pkgKey of dirs(join(root, "packages"))) {
    const pkgPath = `packages/${pkgKey}`;
    const meta = load(`${pkgPath}/package.yaml`, PackageFile);
    if (!meta) {
      if (!existsSync(join(root, pkgPath, "package.yaml"))) issues.push(issue("schema_invalid", pkgPath, "package without package.yaml"));
      continue;
    }
    if (meta.key !== pkgKey) issues.push(issue("key_folder_mismatch", `${pkgPath}/package.yaml`, `key "${meta.key}" in folder "${pkgKey}"`));
    if (!meta.provenance) issues.push(issue("provenance_missing", `${pkgPath}/package.yaml`, "package without provenance"));
    for (const f of files(join(root, pkgPath))) {
      if (LEGACY_METADATA.has(f)) issues.push(issue("duplicate_metadata_source", `${pkgPath}/${f}`, `legacy metadata file "${f}"`));
      else if (f !== "package.yaml" && f !== "objectives.yaml") issues.push(issue("unknown_file", `${pkgPath}/${f}`, "not part of a package"));
    }
    for (const d of dirs(join(root, pkgPath))) {
      if (d !== "activities" && d !== "assets") issues.push(issue("unknown_file", `${pkgPath}/${d}/`, "not part of a package"));
    }
    const assets = new Map<string, number>();
    for (const f of files(join(root, pkgPath, "assets"))) {
      if (!ASSET_NAME.test(f)) issues.push(issue("unknown_file", `${pkgPath}/assets/${f}`, "assets are png, jpg, gif or webp images with a lowercase name"));
      else assets.set(f, statSync(join(root, pkgPath, "assets", f)).size);
    }
    for (const d of dirs(join(root, pkgPath, "assets"))) issues.push(issue("unknown_file", `${pkgPath}/assets/${d}/`, "assets/ has no subfolders"));
    const entry: PackageEntry = {
      key: pkgKey,
      path: pkgPath,
      meta,
      objectives: load(`${pkgPath}/objectives.yaml`, ObjectivesFile) ?? [],
      activities: new Map(),
      assets,
    };
    for (const actKey of dirs(join(root, pkgPath, "activities"))) {
      const activity = readActivity(root, `${pkgPath}/activities/${actKey}`, actKey, load, issues);
      if (activity) entry.activities.set(actKey, activity);
    }
    model.packages.set(pkgKey, entry);
  }

  for (const progKey of dirs(join(root, "programs"))) {
    const progPath = `programs/${progKey}`;
    const meta = load(`${progPath}/program.yaml`, ProgramFile);
    if (!meta) continue;
    if (meta.key !== progKey) issues.push(issue("key_folder_mismatch", `${progPath}/program.yaml`, `key "${meta.key}" in folder "${progKey}"`));
    if (!meta.provenance) issues.push(issue("provenance_missing", `${progPath}/program.yaml`, "program without provenance"));
    const teacher = join(root, progPath, "teacher.md");
    const modules: Record<string, string> = {};
    for (const f of files(join(root, progPath, "teacher"))) {
      const m = f.match(/^([a-z0-9-]+)\.md$/);
      if (m && meta.modules.some((mod) => mod.key === m[1])) modules[m[1]] = readFileSync(join(root, progPath, "teacher", f), "utf-8");
      else issues.push(issue("unknown_file", `${progPath}/teacher/${f}`, "teacher notes are teacher/<module key>.md"));
    }
    model.programs.set(progKey, {
      key: progKey,
      path: progPath,
      meta,
      cohort: load(`${progPath}/cohort.demo.yaml`, CohortDemoFile) ?? undefined,
      teacher: { program: existsSync(teacher) ? readFileSync(teacher, "utf-8") : undefined, modules },
    });
  }

  return { model, issues };
}

function readActivity(
  root: string,
  path: string,
  key: string,
  load: <T>(rel: string, schema: ZodType<T>) => T | null,
  issues: Issue[],
): ActivityEntry | null {
  const meta = load(`${path}/activity.yaml`, ActivityFile);
  if (!meta) {
    if (!existsSync(join(root, path, "activity.yaml"))) issues.push(issue("schema_invalid", path, "activity without activity.yaml"));
    return null;
  }
  if (meta.key !== key) issues.push(issue("key_folder_mismatch", `${path}/activity.yaml`, `key "${meta.key}" in folder "${key}"`));
  if (!meta.provenance) issues.push(issue("provenance_missing", `${path}/activity.yaml`, "activity without provenance"));

  const content: Record<string, string> = {};
  const checkTranslations: Record<string, CheckFile> = {};
  for (const f of files(join(root, path))) {
    const rel = `${path}/${f}`;
    if (LEGACY_METADATA.has(f)) {
      issues.push(issue("duplicate_metadata_source", rel, `legacy metadata file "${f}"`));
      continue;
    }
    if (!ACTIVITY_FILE.test(f)) {
      issues.push(issue("unknown_file", rel, "not part of an activity (exercise files go in files/)"));
      continue;
    }
    const contentLang = f.match(/^content\.([a-z]+)\.md$/)?.[1];
    if (contentLang) {
      if (!/^[a-z]{2}$/.test(contentLang) || contentLang === "us") issues.push(issue("language_code_invalid", rel, `"${contentLang}" in the file name`));
      const text = readFileSync(join(root, rel), "utf-8").replace(/\r\n/g, "\n");
      if (text.startsWith("---\n")) issues.push(issue("duplicate_metadata_source", rel, "front-matter in markdown"));
      content[contentLang] = text;
      continue;
    }
    const checkLang = f.match(/^check\.([a-z]+)\.yaml$/)?.[1];
    if (checkLang && checkLang !== "key") {
      if (!/^[a-z]{2}$/.test(checkLang) || checkLang === "us") issues.push(issue("language_code_invalid", rel, `"${checkLang}" in the file name`));
      const t = load(rel, CheckFile);
      if (t) checkTranslations[checkLang] = t;
    }
  }

  // Folders: exercise files, server-only files, variants and layers.
  const learnerFiles = new Map<string, string | null>();
  const keyFiles: string[] = [];
  const variants: Record<string, Record<string, string>> = {};
  const teacher: Record<string, string> = {};
  for (const d of dirs(join(root, path))) {
    const dir = join(root, path, d);
    if (d === "files") {
      for (const f of tree(dir)) {
        const full = join(dir, ...f.split("/"));
        const text = TEXT.has(extname(f).toLowerCase()) && statSync(full).size <= TEXT_LIMIT;
        learnerFiles.set(f, text ? readFileSync(full, "utf-8").replace(/\r\n/g, "\n") : null);
      }
    } else if (d === "key") {
      keyFiles.push(...tree(dir));
    } else if (d === "variants") {
      for (const v of dirs(dir)) {
        variants[v] = {};
        for (const f of files(join(dir, v))) {
          const lang = f.match(/^content\.([a-z]{2})\.md$/)?.[1];
          if (lang) variants[v][lang] = readFileSync(join(dir, v, f), "utf-8").replace(/\r\n/g, "\n");
          else issues.push(issue("unknown_file", `${path}/variants/${v}/${f}`, "a variant holds content.<lang>.md"));
        }
      }
    } else if (d === "layers") {
      for (const f of files(dir)) {
        const lang = f.match(/^teacher\.([a-z]{2})\.md$/)?.[1];
        if (lang) teacher[lang] = readFileSync(join(dir, f), "utf-8").replace(/\r\n/g, "\n");
        else if (f !== "tutor.yaml") issues.push(issue("unknown_file", `${path}/layers/${f}`, "layers are tutor.yaml and teacher.<lang>.md"));
      }
    } else {
      issues.push(issue("unknown_file", `${path}/${d}/`, "not part of an activity (files/, key/, variants/, layers/)"));
    }
  }

  const checkPath = join(root, path, "check.yaml");
  const projectPath = join(root, path, "project.yaml");
  return {
    key,
    path,
    meta,
    content,
    check: load(`${path}/check.yaml`, CheckFile),
    checkText: existsSync(checkPath) ? readFileSync(checkPath, "utf-8").replace(/\r\n/g, "\n") : null,
    checkTranslations,
    answers: load(`${path}/check.key.yaml`, CheckKeyFile),
    tutor: load(`${path}/layers/tutor.yaml`, TutorLayer),
    files: learnerFiles,
    keyFiles,
    project: load(`${path}/project.yaml`, ProjectFile),
    projectText: existsSync(projectPath) ? readFileSync(projectPath, "utf-8").replace(/\r\n/g, "\n") : null,
    variants,
    teacher,
  };
}

/** How the platform shows an activity: the one rule the content source and the validators share. */
export function unitKindOf(a: ActivityEntry): UnitKind {
  if (a.meta.kind === "project") return "project";
  if (a.meta.kind === "exercise" && (a.meta.exercise?.assessment ?? "tests") === "tests") return "ide";
  // An exercise without tests isn't graded here yet: its questions, if it has some, are the evidence; otherwise the learner's word.
  if (a.check?.quiz.length) return "quiz";
  if (a.check?.open.length) return "explain";
  if (a.meta.kind === "exercise") return "practice";
  return "lesson";
}

function entries(dir: string) {
  return existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) : [];
}

function dirs(dir: string): string[] {
  return entries(dir)
    .filter((e) => e.isDirectory())
    .map((e) => e.name);
}

/** Every file under a folder, as forward-slash paths relative to it. */
function tree(dir: string, prefix = ""): string[] {
  return entries(dir).flatMap((e) => (e.isDirectory() ? tree(join(dir, e.name), `${prefix}${e.name}/`) : [`${prefix}${e.name}`]));
}

function files(dir: string): string[] {
  return entries(dir)
    .filter((e) => e.isFile())
    .map((e) => e.name);
}
