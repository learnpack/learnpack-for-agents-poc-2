// Importer for real 4Geeks content: BreatheCode syllabi composed into programs, their items resolved to LearnPack
// packages (Creator and classic), readings and projects in the sources under imports/4geeks/. What to take and
// how to compose it is authored in imports/4geeks/slice.yaml; what's wrong in the sources becomes findings
// (imports/4geeks/AUDIT.md). It runs after the legacy importer, on the same registry, and adds one commit.
import { existsSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { parse as parseYaml, stringify } from "yaml";
import { formatAudit, type Finding } from "./audit.js";
import { formatIssue, type Issue } from "./issues.js";
import { RegistryRepo } from "./repo.js";
import type { Objective, Provenance } from "./schema.js";
import { createCtx, json, type Ctx } from "./sources/context.js";
import { contextFiles, readCompany } from "./sources/contexts.js";
import { isCreatorPackage, readCreatorPackage } from "./sources/creator.js";
import { writePackage, writeProgram, type ActivityDraft, type LangMap, type PackageDraft, type ProgramDraft } from "./sources/draft.js";
import { DiskFS, type SourceFS } from "./sources/fs.js";
import { readLegacyPackage } from "./sources/learnpack-legacy.js";
import { Assets } from "./sources/normalize.js";
import { readProject, type VariantSet } from "./sources/project.js";
import { readReading } from "./sources/readings.js";
import { planningDays, type PlanningDay } from "./sources/csv.js";
import { syllabusDay, type SyllabusItem } from "./sources/syllabus.js";
import { validateRegistry } from "./validate.js";
import { kebab, provenance, treeDigest, writer } from "./write.js";

/** Bumped when the same sources would give another registry: built registries then rebuild themselves. */
export const FOURGEEKS_IMPORTER_VERSION = 2;
const VERSION = "1.0.0";
const IMPORT_DATE = "2026-10-03T00:00:00Z";
const IMPORTER = { name: "4Geeks importer", email: "importer-4geeks@learnpack.invalid" };

type ItemSource =
  | { creator: string }
  | { legacy: string }
  | { reading: Record<string, string> }
  | { project: string };

interface SliceModule {
  key: string;
  title?: string;
  summary?: string;
  /** A day of a syllabus, optionally patched by a macro syllabus' module. */
  day?: { file: string; position: number };
  overlay?: { file: string; module: string };
  /** The planning CSV's day for this module's objective and pedagogy, the language its skill is written in, and that skill in others. */
  csv?: { day: number; lang: string; translations?: Record<string, string> };
  /** Packages that group this module's readings and projects. */
  readings?: string;
  projects?: string;
  /** A module made of a companies package's briefings (optional steps). */
  companies?: string;
}

export interface Slice {
  /** GitHub "org/repo" → its folder in the sources. */
  repos: Record<string, string>;
  /** Packages whose READMEs hold quizzes outside QUIZ steps. */
  quizzes?: string[];
  /** Folders where AI Engineering lessons live as <slug>/<slug>.md. */
  lessons?: string[];
  csv?: string;
  packages: Record<string, { title: LangMap; kind: "readings" | "projects" | "companies"; contexts?: string }>;
  /** A syllabus item's source, when its Asset doesn't say. */
  items?: Record<string, ItemSource>;
  programs: (Omit<ProgramDraft, "modules" | "teacher" | "slug" | "provenance"> & { syllabus: { file: string; slug: string; version: number }; modules: SliceModule[] })[];
}

export interface Collected {
  packages: PackageDraft[];
  programs: ProgramDraft[];
  findings: Finding[];
}

/** Reads every source the slice needs and composes the programs. Writes nothing. */
export function collect4geeks(fs: SourceFS, slice: Slice): Collected {
  const ctx = createCtx(fs);
  const packages = new Map<string, PackageDraft>();
  const grouped = (key: string): PackageDraft => {
    const def = slice.packages[key];
    if (!def) throw new Error(`slice.yaml: no package "${key}"`);
    if (!packages.has(key)) {
      packages.set(key, {
        key,
        title: def.title,
        source_language: "en",
        provenance: provenance({ origin: "imported", snapshot: { path: "slice.yaml" } }),
        activities: [],
        objectives: [],
        assets: new Assets(),
      });
    }
    return packages.get(key)!;
  };
  const companyPackage = (key: string): PackageDraft => {
    const pkg = grouped(key);
    const folder = slice.packages[key].contexts!;
    if (!pkg.activities.length) {
      const root = posix.dirname(folder);
      for (const company of contextFiles(ctx, folder).keys()) pkg.activities.push(readCompany(ctx, root, company));
    }
    return pkg;
  };
  const variants = (url: string, path: string): VariantSet | null => {
    const folder = githubPath(slice, url);
    const key = Object.keys(slice.packages).find((k) => slice.packages[k].kind === "companies" && slice.packages[k].contexts === folder);
    if (!folder || !key) return null;
    const items = contextFiles(ctx, folder);
    const known = new Set(companyPackage(key).activities.map((a) => a.key));
    for (const co of items.keys()) if (!known.has(co)) throw new Error(`${path}: company "${co}" has no briefing`);
    return { set: key, version: VERSION, items };
  };
  const planning = slice.csv ? planningDays(ctx, slice.csv) : new Map<number, PlanningDay>();

  const programs: ProgramDraft[] = [];
  for (const p of slice.programs) {
    const stepKeys = new Set<string>();
    const stepKey = (pkg: string, activity: string) => {
      const key = stepKeys.has(activity) ? `${pkg}-${activity}` : activity;
      stepKeys.add(key);
      return key;
    };
    const teacher: Record<string, string> = {};
    const modules: ProgramDraft["modules"] = [];
    for (const m of p.modules) {
      const steps: ProgramDraft["modules"][number]["steps"] = [];
      let title = m.title ?? m.key;
      let summary = m.summary ?? "";
      let objectives: Objective[] | undefined;
      const notes: string[] = [];

      if (m.companies) {
        for (const a of companyPackage(m.companies).activities) {
          steps.push({ key: stepKey(m.companies, a.key), ref: `${m.companies}@${VERSION}/${a.key}`, role: "optional" });
        }
      }
      if (m.day) {
        const day = syllabusDay(ctx, m.day.file, m.day.position, m.overlay);
        title = m.title ?? day.label[p.conversation_language] ?? day.label.en ?? m.key;
        summary = m.summary ?? firstParagraph(day.description[p.conversation_language] ?? day.description.en ?? "");
        if (day.teacher) notes.push(day.teacher);
        for (const item of day.items) {
          const placed = place(ctx, slice, item, m, packages, grouped, variants);
          if (!placed) continue;
          for (const a of placed.activities) {
            steps.push({ key: stepKey(placed.pkg.key, a.key), ref: `${placed.pkg.key}@${VERSION}/${a.key}`, role: item.mandatory ? "required" : "optional" });
          }
        }
      }
      if (m.csv) {
        const plan = planning.get(m.csv.day);
        if (!plan) throw new Error(`${slice.csv}: no day ${m.csv.day}`);
        objectives = [{ id: kebab(plan.skill).slice(0, 60).replace(/-+$/, ""), text: { [m.csv.lang]: plan.skill, ...m.csv.translations } }];
        notes.push(pedagogy(plan));
      }
      if (notes.length) teacher[m.key] = `# ${title}\n\n${notes.join("\n\n")}`;
      modules.push({ key: m.key, title, summary, requires: [], objectives, steps });
    }
    programs.push({
      key: p.key,
      slug: p.key,
      title: p.title,
      summary: p.summary,
      kind: p.kind,
      conversation_language: p.conversation_language,
      pass_ratio: p.pass_ratio,
      modules,
      teacher,
      provenance: provenance({
        origin: "imported",
        snapshot: { path: p.syllabus.file },
        external: { system: "breathecode", syllabus: { slug: p.syllabus.slug, version: p.syllabus.version } },
      }),
    });
  }
  return { packages: [...packages.values()].sort((a, b) => a.key.localeCompare(b.key)), programs, findings: ctx.findings };
}

/** Where a syllabus item's content comes from, read into its package (once); null when it isn't in the sources. */
function place(
  ctx: Ctx,
  slice: Slice,
  item: SyllabusItem,
  m: SliceModule,
  packages: Map<string, PackageDraft>,
  grouped: (key: string) => PackageDraft,
  variants: (url: string, path: string) => VariantSet | null,
): { pkg: PackageDraft; activities: ActivityDraft[] } | null {
  const source = resolve(ctx, slice, item);
  const external: Provenance["external"] = { system: "breathecode", asset_id: item.id, slugs: { en: item.slug, ...item.slugs } };
  if (!source) {
    ctx.find("missing_in_sample", `syllabus:${item.slug}`, `${item.type} "${item.title}"`);
    return null;
  }
  if ("creator" in source || "legacy" in source) {
    const dir = "creator" in source ? source.creator : source.legacy;
    const key = dir.split("/").pop()!;
    if (!packages.has(key)) {
      const pkg =
        "creator" in source
          ? readCreatorPackage(ctx, dir)
          : readLegacyPackage(ctx, dir, { quizzes: (slice.quizzes ?? []).includes(key), repository: assetRepository(ctx, item.slug) });
      pkg.provenance = { ...pkg.provenance, external };
      packages.set(key, pkg);
    }
    return { pkg: packages.get(key)!, activities: packages.get(key)!.activities };
  }
  const groupKey = "reading" in source ? m.readings : m.projects;
  if (!groupKey) throw new Error(`slice.yaml: module "${m.key}" has a ${"reading" in source ? "reading" : "project"} (${item.slug}) but no package for it`);
  const pkg = grouped(groupKey);
  const key = kebab(item.slug);
  let activity = pkg.activities.find((a) => a.key === key);
  if (!activity) {
    activity = "reading" in source ? readReading(ctx, key, source.reading, pkg.assets, item.titles) : readProject(ctx, source.project, key, { assets: pkg.assets, variants });
    activity.provenance = { ...activity.provenance, external };
    pkg.activities.push(activity);
  }
  return { pkg, activities: [activity] };
}

/** An item's source: the slice says, or its BreatheCode Asset does, or (Creator packages) its title does. */
function resolve(ctx: Ctx, slice: Slice, item: SyllabusItem): ItemSource | null {
  const authored = slice.items?.[item.slug];
  if (authored) return authored;

  const assetPath = `assets/${item.slug}.json`;
  if (ctx.fs.exists(assetPath)) {
    const asset = json<{ asset_type?: string; url?: string; readme_url?: string; solution_url?: string; all_translations?: Record<string, string> }>(ctx.fs, assetPath);
    const project = [asset.readme_url, asset.solution_url].map((u) => u && githubPath(slice, u)?.match(/^(.*\/content\/projects\/[^/]+)\//)?.[1]).find(Boolean);
    if (project) return { project };
    const repo = asset.url ? githubPath(slice, asset.url) : null;
    const en = asset.readme_url ? githubPath(slice, asset.readme_url) : null;
    const isPackage = repo && ctx.fs.isDir(repo) && asset.asset_type !== "lesson" && (!en || en === `${repo}/README.md`);
    if (isPackage) {
      if (asset.asset_type === "project") return { project: repo };
      return isCreatorPackage(ctx, repo) ? { creator: repo } : { legacy: repo };
    }
    if (en?.endsWith(".md") && ctx.fs.exists(en)) {
      const files: Record<string, string> = { en };
      const base = en.replace(/\.md$/, "");
      if (posix.basename(base) !== item.slug) ctx.find("slug_folder_mismatch", assetPath, `slug "${item.slug}", file ${posix.basename(en)}`);
      const esSlug = asset.all_translations?.es;
      const renamed = esSlug ? `${posix.dirname(en)}/${esSlug}.md` : null;
      if (ctx.fs.exists(`${base}.es.md`)) files.es = `${base}.es.md`;
      else if (renamed && ctx.fs.exists(renamed)) {
        files.es = renamed;
        ctx.find("translation_file_renamed", renamed, `Spanish of ${posix.basename(en)}`);
      } else ctx.find("translation_missing", en, "no Spanish version");
      return { reading: files };
    }
  }

  for (const dir of slice.lessons ?? []) {
    const en = `${dir}/${item.slug}/${item.slug}.md`;
    if (ctx.fs.exists(en)) {
      const es = `${dir}/${item.slug}/${item.slug}.es.md`;
      return { reading: ctx.fs.exists(es) ? { en, es } : { en } };
    }
  }

  // Creator packages: BreatheCode names them slugify(title)[:47] + "-en"; the title is the only link.
  const bare = item.slug.replace(/-(en|es)$/, "");
  for (const folder of ctx.fs.list("learnpack-packages")) {
    const dir = `learnpack-packages/${folder}`;
    if (!isCreatorPackage(ctx, dir)) continue;
    const title = kebab(json<{ title: Record<string, string> }>(ctx.fs, `${dir}/learn.json`).title.en ?? "");
    if (title !== bare && title.slice(0, 47).replace(/-+$/, "") !== bare) continue;
    ctx.find("link_by_title", `syllabus:${item.slug}`, `→ ${dir} (title "${title}")`);
    if (title !== bare) ctx.find("slug_truncated", `syllabus:${item.slug}`, `"${bare}" is "${title}" cut at 47 characters`);
    if (bare !== item.slug) ctx.find("language_in_slug", `syllabus:${item.slug}`, `the "-${item.slug.slice(-2)}" suffix names the language`);
    return { creator: dir };
  }
  return null;
}

function assetRepository(ctx: Ctx, slug: string): string | undefined {
  const path = `assets/${slug}.json`;
  return ctx.fs.exists(path) ? json<{ url?: string }>(ctx.fs, path).url?.replace(/\/$/, "") : undefined;
}

/** A github.com URL (blob or tree, any scheme typo) → the path of that file or folder in the sources. */
export function githubPath(slice: Slice, url: string): string | null {
  const m = url.match(/github\.com\/([^/]+)\/([^/#?]+?)(?:\.git)?(?:\/(?:blob|tree)\/[^/]+\/([^#?]*))?\/?(?:[#?].*)?$/);
  if (!m) return null;
  const repo = Object.keys(slice.repos).find((r) => r.toLowerCase() === `${m[1]}/${m[2]}`.toLowerCase());
  if (!repo) return null;
  return m[3] ? `${slice.repos[repo]}/${decodeURIComponent(m[3]).replace(/\/$/, "")}` : slice.repos[repo];
}

function firstParagraph(text: string): string {
  return text.trim().split(/\n\s*\n/)[0]?.replace(/\s+/g, " ").trim() ?? "";
}

function pedagogy(plan: PlanningDay): string {
  const section = (title: string, cells: string[]) => (cells.length ? `### ${title}\n\n${cells.join("\n\n")}` : "");
  return [
    `## Pedagogía (planificación, día ${plan.day})`,
    `**Skill:** ${plan.skill}`,
    section("Cómo pensar", plan.pedagogy.how_to_think),
    section("Buenas prácticas", plan.pedagogy.best_practices),
    section("Patrones", plan.pedagogy.patterns),
    section("Antipatrones", plan.pedagogy.anti_patterns),
    section("Limitaciones", plan.pedagogy.limitations),
  ]
    .filter(Boolean)
    .join("\n\n");
}

export interface FourGeeksResult {
  digest: string;
  rev: string;
  packages: string[];
  programs: string[];
  findings: Finding[];
  warnings: Issue[];
}

/**
 * Adds the 4Geeks slice to a registry the legacy importer already built: new packages and programs, registry.yaml's
 * `importers`, validation of the whole tree, one commit and a tag per new package. Refuses to overwrite anything.
 */
export async function import4geeks(opts: { sourceRoot: string; registryPath: string; commit?: boolean }): Promise<FourGeeksResult> {
  const fs = new DiskFS(opts.sourceRoot);
  const slice = parseYaml(fs.read("slice.yaml")) as Slice;
  const digest = treeDigest(opts.sourceRoot);
  const { packages, programs, findings } = collect4geeks(fs, slice);
  const out = opts.registryPath;
  const put = writer(out);

  for (const p of packages) if (existsSync(join(out, "packages", p.key))) throw new Error(`package "${p.key}" is already in the registry`);
  for (const p of programs) if (existsSync(join(out, "programs", p.key))) throw new Error(`program "${p.key}" is already in the registry`);
  for (const p of packages) writePackage(put, p, VERSION);
  for (const p of programs) writeProgram(put, p);

  const meta = parseYaml(readFileSync(join(out, "registry.yaml"), "utf-8")) as { format: 1; languages: string[]; importer?: unknown; importers?: Record<string, unknown> };
  const languages = new Set(meta.languages);
  for (const p of packages) for (const a of p.activities) for (const l of Object.keys(a.content)) languages.add(l);
  put(
    "registry.yaml",
    stringify(
      {
        format: 1,
        languages: [...languages].sort(),
        importers: { ...(meta.importers ?? (meta.importer ? { legacy: meta.importer } : {})), "4geeks": { version: FOURGEEKS_IMPORTER_VERSION, input_digest: digest } },
      },
      { lineWidth: 0 },
    ),
  );

  const result = validateRegistry(out);
  const errors = result.issues.filter((i) => i.severity === "error");
  if (errors.length) throw new Error(`The 4Geeks import has ${errors.length} error(s):\n${errors.map(formatIssue).join("\n")}`);

  let rev = "uncommitted";
  if (opts.commit !== false && RegistryRepo.available() && existsSync(join(out, ".git"))) {
    const repo = new RegistryRepo(out);
    const tags = new Set(repo.tags());
    for (const p of packages) if (tags.has(`${p.key}@${VERSION}`)) throw new Error(`tag ${p.key}@${VERSION} already exists`);
    rev = repo.commitAll(
      `[Author: importer-4geeks] [Import] 4Geeks slice → registry v${FOURGEEKS_IMPORTER_VERSION}\n\ninput: ${digest}\naudit: imports/4geeks/AUDIT.md`,
      IMPORTER,
      IMPORT_DATE,
    );
    for (const p of packages) repo.tag(`${p.key}@${VERSION}`);
  }
  return { digest, rev, packages: packages.map((p) => p.key), programs: programs.map((p) => p.key), findings, warnings: result.issues };
}

/** The audit report for a set of findings (what `npm run import:audit` and the snapshot write). */
export function auditReport(findings: Finding[]): string {
  return formatAudit(
    findings,
    "# 4Geeks import audit\n\nWhat the importer found in the sources of this slice, and what the registry does instead. Generated by `npm run import:snapshot`; don't edit by hand.",
  );
}
