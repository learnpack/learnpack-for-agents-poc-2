// A project: a README brief (🎯 challenge, 💻 tasks, ✅ criteria, 📦 delivery), learn.json, and in .learn/ a reference
// solution and a classroom example for the teacher. The criteria move to project.yaml (with ids, so a rubric can
// point at them later); the solution to key/; the example to layers/teacher. A brief that sends the learner to pick
// their company's CONTEXT file declares variants instead.
import { posix } from "node:path";
import type { ProjectFile } from "../schema.js";
import { provenance } from "../write.js";
import { json, type Ctx } from "./context.js";
import { emptyActivity, type ActivityDraft } from "./draft.js";
import { Assets, iframesToLinks, plainFences, rewriteImages, stripHidden, stripPlatformCta, takeTitle, tasksAsBullets, tidy } from "./normalize.js";

interface LearnJson {
  title?: Record<string, string>;
  template_url?: string;
  difficulty?: string;
  duration?: number;
}

/** The options a project's CONTEXT link points at, as the orchestrator resolved them. */
export interface VariantSet {
  set: string;
  version: string;
  /** company key → its CONTEXT text by language */
  items: Map<string, Record<string, string>>;
}

const CONTEXT_LINE = /^\*\*[^*\n]+\*\*:[^\n]*\[[^\]]*CONTEXT[^\]]*\]\(([^)]+)\)[^\n]*$/m;

export function readProject(
  ctx: Ctx,
  dir: string,
  key: string,
  opts: { assets: Assets; variants: (contextUrl: string, path: string) => VariantSet | null },
): ActivityDraft {
  const learnPath = `${dir}/learn.json`;
  const learn = json<LearnJson>(ctx.fs, learnPath);
  const dropped = [learn.difficulty && `difficulty: ${learn.difficulty}`, learn.duration !== undefined && `duration: ${learn.duration} (no unit)`].filter(Boolean);
  if (dropped.length) ctx.find("default_as_data", learnPath, dropped.join(", "));
  if (learn.title && "us" in learn.title) ctx.find("language_code_us", learnPath, "title { us: … }");

  const snapshot = (rel: string) => `${dir}/${rel}`.replace(/\/$/, "");
  const origin = (rel: string) => {
    const o = ctx.origin(snapshot(rel));
    return provenance({ source: o ? { repo: o.repo, path: o.path, sha: o.sha } : undefined, snapshot: { path: snapshot(rel) } });
  };
  const a = emptyActivity(key, origin(""));
  a.kind = "project";

  const criteria: Record<string, string[]> = {};
  let variantSet: VariantSet | null = null;
  for (const [lang, file] of [["en", "README.md"], ["es", "README.es.md"]] as const) {
    const path = `${dir}/${file}`;
    if (!ctx.fs.exists(path)) {
      ctx.find("translation_missing", dir, `no ${file}`);
      continue;
    }
    const { title, rest } = takeTitle(stripHidden(ctx.fs.read(path)));
    a.title[lang] = learn.title?.[lang] ?? (lang === "en" ? learn.title?.us : undefined) ?? title;
    let body = stripPlatformCta(rest.replace(/<\/?how-to-start>/g, ""), ctx, path);
    const context = body.match(CONTEXT_LINE);
    if (context) {
      variantSet ??= opts.variants(context[1], path);
      if (variantSet) {
        ctx.find("context_link_to_folder", path, context[1]);
        body = body.replace(CONTEXT_LINE, "<!-- variant -->");
      }
    }
    const split = takeCriteria(body);
    criteria[lang] = split.criteria;
    body = tasksAsBullets(split.body, ctx, path);
    body = iframesToLinks(plainFences(body), ctx, path);
    body = rewriteImages(body, ctx, opts.assets, path, (src) => (/^[a-z]+:/i.test(src) ? null : posix.normalize(posix.join(dir, src))));
    a.content[lang] = tidy(body);
  }

  const en = criteria.en ?? [];
  const es = criteria.es ?? [];
  if (es.length && es.length !== en.length) ctx.find("translation_answer_mismatch", dir, `${en.length} criteria in English, ${es.length} in Spanish`);
  const project: ProjectFile = {
    template_url: learn.template_url,
    delivery: { formats: ["url"] },
    criteria: en.map((text, i): ProjectFile["criteria"][number] => ({ id: `c${i + 1}`, text: es.length === en.length ? { en: text, es: es[i] } : { en: text } })),
  };
  a.project = project;
  if (variantSet) {
    const vs = variantSet;
    a.variants = {
      set: vs.set,
      items: [...vs.items.keys()].map((k) => ({ key: k, uses: `${vs.set}@${vs.version}/${k}` })),
      content: Object.fromEntries(vs.items),
    };
  }

  // Server-only: the reference solution (and its files), the tests. Staff-only: the classroom example.
  for (const f of ctx.fs.list(`${dir}/.learn/solution`)) {
    const text = ctx.fs.read(`${dir}/.learn/solution/${f}`);
    if (f === "README.md") a.keyFiles.set("solution.md", text);
    else a.keyFiles.set(`solution/${f}`, text);
  }
  for (const [lang, file] of [["en", "README.md"], ["es", "README.es.md"]] as const) {
    const path = `${dir}/.learn/example/${file}`;
    if (ctx.fs.exists(path)) a.teacher[lang] = tidy(ctx.fs.read(path));
  }
  for (const f of ctx.fs.list(dir)) {
    if (/^test[^/]*\.py$/.test(f)) a.keyFiles.set(`tests/${f}`, ctx.fs.read(`${dir}/${f}`));
    else if (/\.(py|ts|js|csv)$/.test(f)) a.files.set(f, ctx.fs.read(`${dir}/${f}`));
  }
  return a;
}

/** The ✅ section's checklist items are the criteria; the marker stands where they were. */
function takeCriteria(body: string): { body: string; criteria: string[] } {
  const lines = body.split("\n");
  const start = lines.findIndex((l) => /^##\s+✅/.test(l));
  if (start < 0) return { body, criteria: [] };
  let end = lines.findIndex((l, i) => i > start && /^##\s/.test(l));
  if (end < 0) end = lines.length;
  const criteria: string[] = [];
  const kept: string[] = [];
  for (const line of lines.slice(start + 1, end)) {
    const m = line.match(/^[-*]\s+\[[ xX]\]\s+(.+)$/);
    if (m) {
      if (!criteria.length) kept.push("<!-- criteria -->");
      criteria.push(m[1].trim());
    } else {
      kept.push(line);
    }
  }
  return { body: [...lines.slice(0, start + 1), ...kept, ...lines.slice(end)].join("\n"), criteria };
}
