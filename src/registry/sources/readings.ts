// A reading: one markdown file per language, from BreatheCode's content repo, the applied-ai syllabus or the AI
// Engineering lessons. Front-matter (title, authors, tags…) is metadata; the title moves to activity.yaml.
import { posix } from "node:path";
import { provenance } from "../write.js";
import { extractChecks } from "./checks.js";
import type { Ctx } from "./context.js";
import { emptyActivity, type ActivityDraft } from "./draft.js";
import { Assets, frontMatter, iframesToLinks, plainFences, readingMinutes, rewriteImages, stripHidden, takeTitle, tidy } from "./normalize.js";

/** `titles`: what the syllabus calls it, for a file that doesn't name itself. */
export function readReading(ctx: Ctx, key: string, files: Record<string, string>, assets: Assets, titles: Record<string, string> = {}): ActivityDraft {
  const origin = (path: string) => {
    const o = ctx.origin(path);
    return provenance({ source: o ? { repo: o.repo, path: o.path, sha: o.sha } : undefined, snapshot: { path } });
  };
  const a = emptyActivity(key, origin(files.en));
  if (files.es) a.translationProvenance = origin(files.es);
  for (const [lang, path] of Object.entries(files)) {
    const fm = frontMatter(ctx.fs.read(path));
    const { title, rest } = takeTitle(stripHidden(fm.body));
    a.title[lang] = (typeof fm.data.title === "string" ? fm.data.title.trim() : "") || title || titles[lang] || titles.en || key;
    let body = iframesToLinks(plainFences(rest), ctx, path);
    const dir = posix.dirname(path);
    body = rewriteImages(body, ctx, assets, path, (src) => (/^[a-z]+:/i.test(src) ? null : posix.normalize(posix.join(dir, src))));
    const { body: withMarkers, check } = extractChecks(body, { quiz: false }, ctx, path);
    a.content[lang] = tidy(withMarkers);
    if (lang === "en") {
      a.minutes = readingMinutes({}, rest);
      if (check.open.length) a.check = check;
    }
  }
  a.kind = a.check ? "check" : "lesson";
  return a;
}
