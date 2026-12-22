// What the web sees of the core. Never a Unit or Snapshot as-is: they carry answer keys
// (quiz[].correct, open[].rubric/examples) that only the server may read. Every field here is chosen.
import type { AiPolicy, HelpResult, LearningCore, Snapshot, SubmitResult } from "../core/learning.js";
import type { EarnedAchievement } from "../domain/achievements.js";
import { assistanceKindLabel, helpCardWords, helpExplanation, listKinds } from "../domain/assistance.js";
import { allUnits, bodyFor, contentStamp, displayOpen, displayQuiz } from "../domain/content.js";
import { replaceAssetImages, sectionsOf } from "../domain/markdown.js";
import type { Step } from "../domain/next.js";
import type { ModuleProgress, UnitProgress } from "../domain/progress.js";
import type { Evidence, EvidenceSource, Note, Program, Unit } from "../domain/types.js";

/** Where something happened, in the learner's terms: with the tutor in their chat, here, or in the IDE. */
export type Surface = "tutor" | "web" | "ide";

export function surface(source: EvidenceSource): Surface {
  return source === "mcp" ? "tutor" : source === "ide" ? "ide" : "web";
}

export interface Activity {
  at: string;
  surface: Surface;
  unit: { slug: string; title: string };
  what: string;
}

export interface ProgramCard {
  slug: string;
  title: string;
  summary: string;
  kind: Program["kind"];
  status: "not_started" | "in_progress" | "completed";
  percent: number;
  completed: number;
  total: number;
  route: { slug: string; title: string; status: ModuleProgress["status"]; completed: number; total: number }[];
  next: { reason: string; action: Step["action"]; unit: { slug: string; title: string; kind: Unit["kind"] } | null } | null;
  last_activity: Activity | null;
  certificate: { issued_at: string } | null;
  cohort: Program["cohort"] | null;
}

export function programCard(snap: Snapshot): ProgramCard {
  const { program, progress } = snap;
  const step = snap.next.find((s) => s.priority === "required") ?? null;
  const unit = step?.unit ? allUnits(program).find((u) => u.slug === step.unit) : undefined;
  const touched = snap.evidence.length > 0;
  return {
    slug: program.slug,
    title: program.title,
    summary: program.summary,
    kind: program.kind,
    status: progress.percent === 100 ? "completed" : touched ? "in_progress" : "not_started",
    percent: progress.percent,
    completed: progress.completed,
    total: progress.total,
    route: progress.modules.map((m) => ({ slug: m.slug, title: m.title, status: m.status, completed: m.completed, total: m.total })),
    next: step && { reason: step.reason, action: step.action, unit: unit ? { slug: unit.slug, title: unit.title, kind: unit.kind } : null },
    last_activity: lastActivity(snap),
    certificate: progress.percent === 100 ? { issued_at: lastCompletion(progress.modules) } : null,
    cohort: program.cohort ?? null,
  };
}

function lastCompletion(modules: ModuleProgress[]): string {
  return modules.flatMap((m) => m.units.map((u) => u.completed_at ?? "")).sort().at(-1) ?? "";
}

/** The learner's last meaningful step. */
export function lastActivity(snap: Snapshot): Activity | null {
  const last = snap.evidence.at(-1);
  if (!last) return null;
  const unit = allUnits(snap.program).find((u) => u.slug === last.unit_slug);
  return { at: last.created_at, surface: surface(last.source), unit: { slug: last.unit_slug, title: unit?.title ?? last.unit_slug }, what: describe(last) };
}

function describe(e: Evidence): string {
  switch (e.kind) {
    case "quiz_attempt":
      return `quiz ${e.passed ? "passed" : "not passed"} (${String(e.detail.correct)}/${String(e.detail.total)})`;
    case "explanation":
      return "explanation submitted";
    case "ide_result":
      return e.passed ? "tests passing" : "tests failing";
    case "skip":
      return "unit set aside";
    case "solution_revealed":
      return "saw the solution";
    default:
      return "unit opened";
  }
}

export function achievementDto(a: EarnedAchievement, program: Program) {
  return { slug: a.slug, title: a.title, icon: a.icon, reason: a.reason, earned_at: a.earned_at, program: { slug: program.slug, title: program.title } };
}

/** The whole route of one program: modules, units, what's recommended first, achievements to earn. */
export function programDetail(snap: Snapshot) {
  const earned = new Set(snap.achievements.map((a) => a.slug));
  const titleOf = (slug: string) => snap.program.modules.find((m) => m.slug === slug)?.title ?? slug;
  return {
    ...programCard(snap),
    modules: snap.progress.modules.map((m) => {
      const def = snap.program.modules.find((d) => d.slug === m.slug);
      return {
        slug: m.slug,
        title: m.title,
        summary: def?.summary ?? "",
        status: m.status,
        completed: m.completed,
        total: m.total,
        percent: m.percent,
        recommended_before: m.recommended_before.map((s) => ({ slug: s, title: titleOf(s) })),
        achievement: def?.achievement ? { ...def.achievement, earned: earned.has(def.achievement.slug) } : null,
        units: m.units.map((u) => unitRow(u, def?.units.find((d) => d.slug === u.slug))),
      };
    }),
    achievements: snap.achievements.map((a) => achievementDto(a, snap.program)),
  };
}

function unitRow(u: UnitProgress, def: Unit | undefined) {
  return { slug: u.slug, title: u.title, kind: u.kind, role: u.role, minutes: def?.minutes ?? null, status: u.status, failed_attempts: u.failed_attempts };
}

/** One unit to study: the content, what the learner did with it and their notes on it. */
export function unitDetail(snap: Snapshot, unit: Unit, notes: { saved: Note[]; proposed: Note[] }) {
  const lang = snap.program.conversation_language;
  const module = snap.progress.modules.find((m) => m.slug === unit.module) as ModuleProgress;
  const def = snap.program.modules.find((m) => m.slug === unit.module);
  const units = allUnits(snap.program);
  const at = units.findIndex((u) => u.slug === unit.slug);
  const status = module.units.find((u) => u.slug === unit.slug) as UnitProgress;
  const mine = snap.evidence.filter((e) => e.unit_slug === unit.slug);
  const shown = displayQuiz(unit, lang);
  const prompts = displayOpen(unit, lang).prompts;
  const titleOf = (slug: string) => snap.program.modules.find((m) => m.slug === slug)?.title ?? slug;
  const body = bodyFor(unit, snap.choices);

  return {
    program: { slug: snap.program.slug, title: snap.program.title },
    module: { slug: module.slug, title: module.title, recommended_before: module.recommended_before.map((s) => ({ slug: s, title: titleOf(s) })) },
    unit: {
      slug: unit.slug,
      title: unit.title,
      kind: unit.kind,
      minutes: unit.minutes,
      objectives: unit.objectives,
      source_title: unit.source_title,
      source_language: unit.source_language,
      content_language: unit.body_language,
      content: replaceAssetImages(body, (name, alt) => (unit.source ? `![${alt}](${assetUrl(unit, name)})` : "")),
      sections: sectionsOf(body),
      ide_url: unit.ide_url ?? null,
      role: unit.role ?? "required",
      exercise: unit.exercise ?? null,
      project: unit.project ? { ...unit.project, delivered: lastDelivery(mine) } : null,
      variants: unit.variants
        ? { set: unit.variants.set, chosen: snap.choices[unit.variants.set] ?? null, options: unit.variants.options.map(({ key, title }) => ({ key, title })) }
        : null,
      reported_at: mine.find((e) => e.kind === "self_reported")?.created_at ?? null,
    },
    status: { status: status.status, failed_attempts: status.failed_attempts },
    // The version these questions are from: the web sends it back when the attempt opens.
    check:
      unit.kind === "quiz"
        ? { kind: "quiz" as const, language: shown.language, questions: shown.questions, content_ref: contentStamp(unit).content_ref ?? null }
        : unit.kind === "explain"
          ? { kind: "explain" as const, prompts, content_ref: contentStamp(unit).content_ref ?? null }
          : null,
    work: {
      attempts: mine
        .filter((e) => e.kind === "quiz_attempt")
        .map((e) => {
          const wrong = (e.detail.wrong as number[] | undefined) ?? [];
          const answers = (e.detail.answers ?? {}) as Record<string, number>;
          return {
            at: e.created_at,
            surface: surface(e.source),
            passed: e.passed === true,
            score: `${String(e.detail.correct)}/${String(e.detail.total)}`,
            // What they picked and whether it was right. Never which option was right.
            questions: shown.questions.map((q) => ({ n: q.n, prompt: q.prompt, chosen: q.options[(answers[q.n] ?? 0) - 1] ?? null, correct: !wrong.includes(q.n) })),
          };
        }),
      explanations: mine
        .filter((e) => e.kind === "explanation")
        .map((e) => ({
          at: e.created_at,
          surface: surface(e.source),
          passed: e.passed === true,
          // What they wrote, and per question what the correction said.
          answers: Object.entries((e.detail.answers ?? {}) as Record<string, string>).map(([n, text]) => {
            const fb = ((e.detail.feedback ?? []) as { n: number; passed: boolean; feedback: string }[]).find((f) => f.n === Number(n));
            return { prompt: prompts.find((p) => p.n === Number(n))?.prompt ?? "", text, passed: fb?.passed ?? e.passed === true, feedback: fb?.feedback ?? null };
          }),
        })),
      ide_results: mine.filter((e) => e.kind === "ide_result").map((e) => ({ at: e.created_at, passed: e.passed === true })),
    },
    notes: notes.saved.map((n) => noteOnUnit(n, unit)),
    proposed: notes.proposed.map((n) => noteOnUnit(n, unit)),
    outline: module.units.map((u) => unitRow(u, def?.units.find((d) => d.slug === u.slug))),
    prev: at > 0 ? { slug: units[at - 1].slug, title: units[at - 1].title } : null,
    next: at < units.length - 1 ? { slug: units[at + 1].slug, title: units[at + 1].title } : null,
  };
}

/** What an AI may do on a unit, worded for the learner, with where the rule comes from. */
export function aiPolicyDto(p: AiPolicy) {
  return {
    allowed: p.allowed,
    allowed_labels: p.allowed.map((k) => assistanceKindLabel(k, p.language)),
    /** "explain concepts" / "explain concepts, give hints and review your code". */
    allowed_text: listKinds(p.allowed, p.language),
    origin: p.origin,
  };
}

/** A help request's decision, as the web (and later a tutor through the API) reads it. */
export function helpDto(r: HelpResult) {
  return {
    help_request: r.help_request,
    decision: r.decision,
    kind: r.kind,
    kind_label: assistanceKindLabel(r.kind, r.language),
    ...(r.decision === "denied" ? { reason: r.reason } : {}),
    unit: { slug: r.unit.slug, title: r.unit.title },
    allowed: r.allowed,
    allowed_labels: r.allowed.map((k) => assistanceKindLabel(k, r.language)),
    explanation: helpExplanation(r, r.rule, r.language),
    words: helpCardWords(r, r.language),
    origin: r.origin,
    reveal_condition: r.reveal_condition,
    trace: r.trace,
  };
}

/** Where the web gets a package image: versioned, so the URL never changes. */
export function assetUrl(unit: Unit, name: string): string {
  return `/api/assets/${unit.source!.package}/${unit.source!.package_version}/${encodeURIComponent(name)}`;
}

function lastDelivery(evidence: Evidence[]): { url: string; at: string; review: string } | null {
  const e = evidence.filter((x) => x.kind === "delivered").at(-1);
  return e ? { url: String(e.detail.url), at: e.created_at, review: String(e.detail.review ?? "pending") } : null;
}

// Notes ----------------------------------------------------------------------------------------

function noteBase(n: Note) {
  return { id: n.id, text: n.text, source: n.source, status: n.status, created_at: n.created_at, updated_at: n.updated_at };
}

/** A note shown inside its lesson: only the section needs a title. */
function noteOnUnit(n: Note, unit: Unit) {
  const section = unit.sections.find((s) => s.id === n.section);
  return { ...noteBase(n), section: section ? { id: section.id, title: section.title } : null };
}

/**
 * A note with where it lives for this learner: the unit that holds its content, preferably in the
 * program where it was written, and the other programs that show the same step.
 */
export function noteDto(core: LearningCore, learnerId: string, n: Note) {
  const programs = [n.program_slug, ...core.programsOf(learnerId).filter((p) => p !== n.program_slug)].map((slug) => core.program(slug));
  const holders = n.step ? programs.flatMap((p) => allUnits(p).filter((u) => u.ref.package === n.package && u.ref.step === n.step).map((u) => ({ program: p, unit: u }))) : [];
  const home = holders[0];
  const program = home?.program ?? programs[0];
  const module = home ? program.modules.find((m) => m.slug === home.unit.module) : undefined;
  const section = home?.unit.sections.find((s) => s.id === n.section);
  return {
    ...noteBase(n),
    where: {
      program: { slug: program.slug, title: program.title },
      module: module ? { slug: module.slug, title: module.title } : null,
      unit: home ? { slug: home.unit.slug, title: home.unit.title } : null,
      section: section ? { id: section.id, title: section.title } : null,
      // Position in the program, so a list of notes can follow the route; -1 for a note on the whole program.
      order: home ? allUnits(program).indexOf(home.unit) : -1,
      also_in: holders.slice(1).map((h) => ({ slug: h.program.slug, title: h.program.title })),
    },
  };
}

/** Every note of the learner: what the tutor proposed and waits for them, then what they keep. */
export function notesPage(core: LearningCore, learnerId: string) {
  const all = core.store.notes(learnerId);
  return {
    proposed: all.filter((n) => n.status === "proposed").map((n) => noteDto(core, learnerId, n)),
    saved: all.filter((n) => n.status === "saved").map((n) => noteDto(core, learnerId, n)),
  };
}

/** A graded check, as the web shows it: the same facts the MCP adapter returns. */
export function gradedDto(result: SubmitResult, language: string) {
  const { unit, module_before, module_after } = result;
  const module_progress = { title: module_after.title, before: module_before.percent, after: module_after.percent };
  const new_achievements = result.new_achievements.map((a) => achievementDto(a, result.snapshot.program));
  if (result.explanation) {
    const { passed, prompts: feedback } = result.explanation;
    return { result: passed ? ("passed" as const) : ("failed" as const), unit: { slug: unit.slug, title: unit.title }, feedback, module_progress, new_achievements };
  }
  const quiz = result.quiz!;
  return {
    result: quiz.passed ? ("passed" as const) : ("failed" as const),
    unit: { slug: unit.slug, title: unit.title },
    score: `${quiz.correct}/${quiz.total}`,
    question_results: displayQuiz(unit, language).questions.map((q) => ({ n: q.n, correct: !quiz.wrong.includes(q.n) })),
    failed_attempts: result.unit_after.failed_attempts,
    module_progress,
    new_achievements,
  };
}

export function learnerHome(core: LearningCore, learnerId: string) {
  const learner = core.learner(learnerId);
  // A program studied in more than one Delivery has no card until the learner opens it from one.
  const snaps = core.programsOf(learnerId).flatMap((slug) => core.snapshotIfUnambiguous(learnerId, slug) ?? []);
  const cards = snaps.map(programCard);
  const primary = snaps.length ? core.primaryProgram(learnerId) : null;
  const byRecent = (a: ProgramCard, b: ProgramCard) => (b.last_activity?.at ?? "").localeCompare(a.last_activity?.at ?? "");
  const achievements = snaps
    .flatMap((s) => s.achievements.map((a) => achievementDto(a, s.program)))
    .sort((a, b) => b.earned_at.localeCompare(a.earned_at))
    // The same behaviour earned in two programs is one achievement for the learner: keep the latest.
    .filter((a, i, all) => all.findIndex((b) => b.slug === a.slug) === i);
  const tenant = core.tenant(learner.tenant_id);
  return {
    learner: { id: learner.id, name: learner.name, goal: learner.goal },
    tenant: { id: tenant.id, name: tenant.name },
    primary: cards.find((c) => c.slug === primary) ?? null,
    in_progress: cards.filter((c) => c.slug !== primary && c.status === "in_progress").sort(byRecent),
    not_started: cards.filter((c) => c.slug !== primary && c.status === "not_started"),
    completed: cards.filter((c) => c.slug !== primary && c.status === "completed").sort((a, b) => (b.certificate?.issued_at ?? "").localeCompare(a.certificate?.issued_at ?? "")),
    achievements,
  };
}
