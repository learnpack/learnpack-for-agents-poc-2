// A classic LearnPack package: learn.json and exercises/<NNN-slug>/ with README(.es).md, app.py, solution.hide.py
// and test.py. The solution and the tests move to key/ (server only); the starter file stays the learner's.
import { posix } from "node:path";
import { activityKey, natural, provenance } from "../write.js";
import { extractChecks, sameChecks } from "./checks.js";
import { json, type Ctx } from "./context.js";
import { emptyActivity, type ActivityDraft, type PackageDraft } from "./draft.js";
import { Assets, frontMatter, iframesToLinks, plainFences, readingMinutes, rewriteImages, stripHidden, takeTitle, tidy } from "./normalize.js";

interface LearnJson {
  slug?: string;
  title?: Record<string, string> | string;
  repository?: string;
  difficulty?: string;
  duration?: number;
}

export function readLegacyPackage(ctx: Ctx, dir: string, opts: { quizzes: boolean; repository?: string }): PackageDraft {
  const key = dir.split("/").pop()!;
  const learn = json<LearnJson>(ctx.fs, `${dir}/learn.json`);
  const learnPath = `${dir}/learn.json`;
  if (learn.slug && learn.slug !== key) ctx.find("slug_folder_mismatch", learnPath, `slug "${learn.slug}" in folder "${key}"`);
  const titles = typeof learn.title === "string" ? { en: learn.title } : (learn.title ?? {});
  if ("us" in titles) ctx.find("language_code_us", learnPath, "title { us: … }");
  const dropped = [learn.difficulty && `difficulty: ${learn.difficulty}`, learn.duration !== undefined && `duration: ${learn.duration} (no unit)`].filter(Boolean);
  if (dropped.length) ctx.find("default_as_data", learnPath, dropped.join(", "));

  const assets = new Assets();
  const origin = (rel: string) => {
    const snapshot = `${dir}/${rel}`.replace(/\/$/, "");
    const o = ctx.origin(snapshot);
    return provenance({ source: o ? { repo: o.repo, path: o.path, sha: o.sha } : undefined, snapshot: { path: snapshot } });
  };

  const activities: ActivityDraft[] = [];
  const taken = new Set<string>();
  let numberedTitles = 0;
  let videos = 0;
  for (const step of ctx.fs.list(`${dir}/exercises`).filter((s) => ctx.fs.isDir(`${dir}/exercises/${s}`)).sort(natural)) {
    const stepDir = `${dir}/exercises/${step}`;
    let k = activityKey(step);
    for (let n = 2; taken.has(k); n++) k = `${activityKey(step)}-${n}`;
    taken.add(k);
    const a = emptyActivity(k, origin(`exercises/${step}`));
    const checks: Record<string, ReturnType<typeof extractChecks>["check"]> = {};
    for (const [lang, file] of [["en", "README.md"], ["es", "README.es.md"]] as const) {
      const path = `${stepDir}/${file}`;
      if (!ctx.fs.exists(path)) {
        ctx.find("translation_missing", stepDir, `no ${file}`);
        continue;
      }
      const fm = frontMatter(ctx.fs.read(path));
      const { title, numbered, rest } = takeTitle(stripHidden(fm.body));
      if (numbered) numberedTitles++;
      a.title[lang] = title || step;
      let body = iframesToLinks(plainFences(rest), ctx, path);
      body = rewriteImages(body, ctx, assets, path, (src) => (/^[a-z]+:/i.test(src) ? null : posix.normalize(posix.join(stepDir, src))));
      const video = [fm.data.tutorial, fm.data.intro].find((v): v is string => typeof v === "string" && /^https?:\/\//.test(v));
      if (video) {
        videos++;
        body = `▶ [Video](${video})\n\n${body}`;
      }
      const extracted = extractChecks(body, { quiz: opts.quizzes }, ctx, path);
      a.content[lang] = tidy(extracted.body);
      checks[lang] = extracted.check;
      if (lang === "en") a.minutes = readingMinutes({}, rest);
    }
    if (!a.content.en) throw new Error(`${stepDir}: no README.md`);

    const src = checks.en;
    if (src.quiz.length || src.open.length) {
      a.check = src;
      const es = checks.es;
      if (es && sameChecks(src, es)) a.checkTranslations.es = { quiz: es.quiz.map(({ prompt, options }) => ({ prompt, options })), open: es.open.map(({ prompt }) => ({ prompt })) };
      else if (es) ctx.find("translation_answer_mismatch", stepDir, "the Spanish questions or answers differ from the English ones");
    }

    readExerciseFiles(ctx, stepDir, a);
    if (a.exercise) {
      a.kind = "exercise";
      delete a.minutes; // reading the instructions isn't doing the exercise
    } else {
      a.kind = a.check ? "check" : "lesson";
    }
    activities.push(a);
  }

  if (numberedTitles) ctx.find("step_number_in_title", `${dir}/exercises`, `${numberedTitles} README title(s) start with the step number`);
  if (videos) ctx.find("video_in_frontmatter", `${dir}/exercises`, `${videos} README(s) declare a video in front-matter`);
  const repository = learn.repository ?? opts.repository;
  return {
    key,
    title: Object.fromEntries(Object.entries(titles).map(([l, t]) => [l === "us" ? "en" : l, t])),
    source_language: "en",
    ide: repository ? { repository } : undefined,
    provenance: origin(""),
    activities,
    objectives: [],
    assets,
  };
}

/** app.py for the learner; solution.hide.py and test.py for the server. */
function readExerciseFiles(ctx: Ctx, stepDir: string, a: ActivityDraft): void {
  const names = ctx.fs.list(stepDir).filter((f) => !/^README(\.[a-z]{2})?\.md$/.test(f) && !ctx.fs.isDir(`${stepDir}/${f}`));
  const tests = names.filter((f) => /^test[^/]*\.py$/.test(f));
  const solutions = names.filter((f) => /(^|\.)solution\.hide\./.test(f));
  const starters = names.filter((f) => !tests.includes(f) && !solutions.includes(f));
  if (!starters.length && !solutions.length) return;
  const entry = starters.includes("app.py") ? "app.py" : starters[0];
  for (const f of starters) a.files.set(f, ctx.fs.read(`${stepDir}/${f}`));
  for (const f of solutions) a.keyFiles.set(`solution/${solutions.length === 1 && entry ? entry : f.replace(/\.?solution\.hide/, "")}`, ctx.fs.read(`${stepDir}/${f}`));
  for (const f of tests) a.keyFiles.set(`tests/${f}`, ctx.fs.read(`${stepDir}/${f}`));
  if (tests.length) {
    const unittest = tests.every((t) => /import unittest/.test(ctx.fs.read(`${stepDir}/${t}`)));
    a.exercise = { assessment: "tests", runtime: "python", entry, tests, framework: unittest ? "unittest" : "pytest-learnpack" };
  } else {
    a.exercise = { assessment: "none", runtime: "python", entry };
    ctx.find("exercise_without_tests", stepDir, `${entry ?? "the step"}: no tests`);
  }
}
