// A package made with the LearnPack Creator: learn.json, .learn/package-manifest.json (each step's type, title and
// learning objective in every language) and exercises/<NN.N-slug>/README(.es).md. Generated content: provenance
// says so, and nobody has reviewed it yet.
import { activityKey, provenance } from "../write.js";
import { extractChecks, sameChecks } from "./checks.js";
import { json, type Ctx } from "./context.js";
import { emptyActivity, type ActivityDraft, type PackageDraft } from "./draft.js";
import { Assets, frontMatter, iframesToLinks, plainFences, readingMinutes, rewriteImages, stripPlatformCta, takeTitle, tidy } from "./normalize.js";

interface Manifest {
  lessons: { id: string; slug: string; position: number; type: "READ" | "CODE" | "QUIZ"; title: Record<string, string>; description: Record<string, string> }[];
}
interface Config {
  config?: { github?: { repository: string; lastSyncSHA: string; pathPrefix: string } };
  exercises?: { slug: string; files: { name: string; hidden: boolean }[] }[];
}

export function isCreatorPackage(ctx: Ctx, dir: string): boolean {
  return ctx.fs.exists(`${dir}/.learn/package-manifest.json`);
}

export function readCreatorPackage(ctx: Ctx, dir: string): PackageDraft {
  const key = dir.split("/").pop()!;
  const learn = json<{ title: Record<string, string> }>(ctx.fs, `${dir}/learn.json`);
  const manifest = json<Manifest>(ctx.fs, `${dir}/.learn/package-manifest.json`);
  const config = ctx.fs.exists(`${dir}/.learn/config.json`) ? json<Config>(ctx.fs, `${dir}/.learn/config.json`) : {};
  const github = config.config?.github;
  for (const f of ["initialSyllabus.json", "memory_bank.txt"]) {
    if (ctx.fs.exists(`${dir}/.learn/${f}`)) ctx.find("generator_metadata", `${dir}/.learn/${f}`, "generator state shipped with the package");
  }

  const origin = (rel: string) =>
    provenance({
      origin: "generated",
      generated_by: "learnpack-creator",
      source: github ? { repo: `https://github.com/${github.repository}`, path: `${github.pathPrefix}/${rel}`.replace(/\/$/, ""), sha: github.lastSyncSHA } : undefined,
      snapshot: { path: `${dir}/${rel}`.replace(/\/$/, "") },
    });

  const assets = new Assets();
  const activities: ActivityDraft[] = [];
  const objectives: PackageDraft["objectives"] = [];
  const steps = [...manifest.lessons].sort((a, b) => a.position - b.position);
  let metrics = 0;
  let numberedTitles = 0;
  for (const step of steps) {
    const stepDir = `${dir}/exercises/${step.slug}`;
    const a = emptyActivity(activityKey(step.slug), origin(`exercises/${step.slug}`));
    a.translationProvenance = a.provenance;
    a.title = { en: step.title.en, es: step.title.es };
    const checks: Record<string, ReturnType<typeof extractChecks>["check"]> = {};
    for (const [lang, file] of [["en", "README.md"], ["es", "README.es.md"]] as const) {
      const path = `${stepDir}/${file}`;
      if (!ctx.fs.exists(path)) {
        ctx.find("translation_missing", stepDir, `no ${file}`);
        continue;
      }
      const fm = frontMatter(ctx.fs.read(path));
      if (Object.keys(fm.data).length) metrics++;
      const { numbered, rest } = takeTitle(fm.body);
      if (numbered) numberedTitles++;
      let body = stripPlatformCta(rest, ctx, path);
      body = iframesToLinks(plainFences(body), ctx, path);
      body = rewriteImages(body, ctx, assets, path, (src) => {
        const m = src.match(/(?:^|\/)\.learn\/assets\/(.+)$/);
        return m ? `${dir}/.learn/assets/${m[1]}` : null;
      });
      const extracted = extractChecks(body, { quiz: step.type === "QUIZ" }, ctx, path);
      a.content[lang] = tidy(extracted.body);
      checks[lang] = extracted.check;
      if (lang === "en" && step.type !== "CODE") a.minutes = readingMinutes(fm.data, fm.body);
    }
    const src = checks.en;
    if (src && (src.quiz.length || src.open.length)) {
      a.check = src;
      const es = checks.es;
      if (es && sameChecks(src, es)) a.checkTranslations.es = { quiz: es.quiz.map(({ prompt, options }) => ({ prompt, options })), open: es.open.map(({ prompt }) => ({ prompt })) };
      else if (es) ctx.find("translation_answer_mismatch", stepDir, "the Spanish questions differ from the English ones");
    }

    if (step.type === "CODE") {
      a.kind = "exercise";
      readCodeFiles(ctx, stepDir, a, config.exercises?.find((e) => e.slug === step.slug)?.files ?? []);
    } else {
      a.kind = a.check ? "check" : "lesson";
    }
    if (step.description?.en || step.description?.es) {
      objectives.push({ id: a.key, text: { ...(step.description.en ? { en: step.description.en } : {}), ...(step.description.es ? { es: step.description.es } : {}) }, provenance: a.provenance });
      a.objectives = [a.key];
    }
    activities.push(a);
  }
  if (metrics) ctx.find("generator_metadata", `${dir}/exercises`, `${metrics} README(s) carry readingTime/fkglResult front-matter`);
  if (numberedTitles) ctx.find("step_number_in_title", `${dir}/exercises`, `${numberedTitles} README title(s) start with the step number`);
  for (const f of ctx.fs.list(`${dir}/.learn/assets`)) {
    if (!assets.used(`${dir}/.learn/assets/${f}`)) {
      ctx.find("asset_unused_in_source", `${dir}/.learn/assets/${f}`, "no step shows it");
    }
  }

  return {
    key,
    title: { en: learn.title.en ?? learn.title.us, ...(learn.title.es ? { es: learn.title.es } : {}) },
    source_language: "en",
    provenance: origin(""),
    activities,
    objectives,
    assets,
  };
}

/** A CODE step's files: the starter file for the learner, the solution for the server. Creator steps have no tests. */
function readCodeFiles(ctx: Ctx, stepDir: string, a: ActivityDraft, listed: { name: string; hidden: boolean }[]): void {
  const names = ctx.fs.list(stepDir).filter((f) => !/^README(\.[a-z]{2})?\.md$/.test(f));
  for (const name of names) {
    const solution = name.match(/^(.+)\.solution\.hide(\.[a-z0-9]+)$/);
    if (solution) {
      a.keyFiles.set(`solution/${solution[1]}${solution[2]}`, ctx.fs.read(`${stepDir}/${name}`));
      if (listed.some((f) => f.name === name && !f.hidden)) ctx.find("solution_visible", `${stepDir}/${name}`, "listed with hidden: false");
    } else {
      a.files.set(name, ctx.fs.read(`${stepDir}/${name}`));
    }
  }
  const entry = [...a.files.keys()][0];
  const runtime = entry?.endsWith(".py") ? "python" : entry && /\.(ts|js)$/.test(entry) ? "node" : undefined;
  a.exercise = { assessment: "none", runtime, entry };
  if (entry) ctx.find("exercise_without_tests", stepDir, `${entry}: no tests`);
  else ctx.find("exercise_in_external_tool", stepDir, "no files: the work happens in another tool");
}
