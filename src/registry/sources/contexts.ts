// AI Engineering's companies: each learner works for one (Brasaland, HealthCore…) through the whole program.
// A company is an activity, its briefing the text and its knowledge base the files: the facts live once. A
// milestone's per-company CONTEXT becomes that milestone's variant text.
import { provenance } from "../write.js";
import type { Ctx } from "./context.js";
import { emptyActivity, type ActivityDraft } from "./draft.js";
import { iframesToLinks, plainFences, readingMinutes, takeTitle, tidy } from "./normalize.js";

/** CONTEXT-<company>.<lang>.md (or CONTEXT-<company>.md for English) in a milestone's context folder. */
export function contextFiles(ctx: Ctx, folder: string): Map<string, Record<string, string>> {
  const out = new Map<string, Record<string, string>>();
  for (const f of ctx.fs.list(folder)) {
    const m = f.match(/^CONTEXT-([a-z0-9-]+?)(?:\.(en|es))?\.md$/);
    if (!m) continue;
    const lang = m[2] ?? "en";
    if (!out.has(m[1])) out.set(m[1], {});
    out.get(m[1])![lang] = tidy(plainFences(ctx.fs.read(`${folder}/${f}`)));
  }
  return out;
}

/** One company: its briefing (00-general-contexts/CONTEXT-<co>-briefing.<lang>.md) and its documents as files. */
export function readCompany(ctx: Ctx, contextsRoot: string, company: string): ActivityDraft {
  const general = `${contextsRoot}/00-general-contexts`;
  const origin = (path: string) => {
    const o = ctx.origin(path);
    return provenance({ source: o ? { repo: o.repo, path: o.path, sha: o.sha } : undefined, snapshot: { path } });
  };
  const a = emptyActivity(company, origin(`${general}/CONTEXT-${company}-briefing.en.md`));
  a.kind = "lesson";
  for (const lang of ["en", "es"]) {
    const path = `${general}/CONTEXT-${company}-briefing.${lang}.md`;
    if (!ctx.fs.exists(path)) {
      ctx.find("translation_missing", general, `no CONTEXT-${company}-briefing.${lang}.md`);
      continue;
    }
    const { title, rest } = takeTitle(ctx.fs.read(path));
    // "Welcome to Brasaland" / "Bienvenido a Brasaland": the company's name is the title.
    a.title[lang] = title.replace(/^(Welcome to|Bienvenid[oa]s? a)\s+/i, "").trim() || company;
    a.content[lang] = tidy(iframesToLinks(plainFences(rest), ctx, path));
    if (lang === "en") a.minutes = readingMinutes({}, rest);
  }
  for (const f of ctx.fs.list(`${general}/${company}`)) {
    if (f.endsWith(".md")) a.files.set(f, ctx.fs.read(`${general}/${company}/${f}`));
  }
  return a;
}
