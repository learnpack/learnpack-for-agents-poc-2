import type { LearningCore } from "../core/learning.js";
import { ALLOWED_ASSISTANCE, type AssistanceKind } from "../domain/assistance.js";
import { allUnits, contentStamp } from "../domain/content.js";
import { gradeQuiz, simulatedGrader } from "../domain/grading.js";
import type { PolicySetting } from "../domain/policy.js";
import type { StaffRole } from "../domain/staff.js";
import type { Academy, Delivery, EvidenceSource, Learner, PieceKind, Program, Tenant, Unit } from "../domain/types.js";
import { defaultDeliveryId, type NewEvidence } from "./store.js";

const DAY = 86_400_000;

type SeedEvidence = Omit<NewEvidence, "learner_id" | "program_slug" | "source"> & { source?: EvidenceSource };

interface SeedTenant extends Tenant {
  academies: Omit<Academy, "tenant_id">[];
  kinds: Omit<PieceKind, "tenant_id">[];
  /** Deliveries the tenant opened by name. Without one, a learner is reported in the tenant's Delivery of the program. */
  deliveries: Omit<Delivery, "tenant_id" | "ends_at" | "closed_at">[];
  /** The tenant's own policy values, set by its staff: each one a decision of that tenant, never a default. */
  policy: Omit<PolicySetting, "id" | "effective_from">[];
}

interface SeedLearner extends Learner {
  /**
   * Per program slug: when the tenant reported them in it, in which Delivery (the tenant's one for the program when
   * not named), and what they did. A learner has a membership only where listed.
   */
  programs: Record<string, { enrolled: number; delivery?: string; history: (h: Helpers) => SeedEvidence[] }>;
}

interface Helpers {
  ago: (days: number, hours?: number) => string;
  units: (moduleSlug: string) => Unit[];
  unit: (slug: string) => Unit;
  complete: (u: Unit, at: string, source?: EvidenceSource) => SeedEvidence[];
}

/**
 * Two institutions over the same content, and fictional learners with history, so the tutor has something to
 * personalise from the first message. Idempotent per learner and program: an existing membership is left untouched
 * (its evidence is real demo state), and a program added later is seeded without touching the others. Each tenant's
 * policy values go in through the core, as its staff would set them, once: a value already set is left alone.
 */
export function seed(core: LearningCore, programs: Program[], now = new Date()): string[] {
  const store = core.store;
  const ago = (days: number, hours = 0) => new Date(now.getTime() - days * DAY - hours * 3_600_000).toISOString();
  const created: string[] = [];

  for (const t of TENANTS) {
    store.upsertTenant({ id: t.id, name: t.name });
    for (const a of t.academies) store.upsertAcademy({ ...a, tenant_id: t.id });
    for (const k of t.kinds) store.upsertPieceKind({ ...k, tenant_id: t.id });
    for (const d of t.deliveries) if (!store.getDelivery(d.id)) store.upsertDelivery({ ...d, tenant_id: t.id });
    for (const p of t.policy) {
      const set = store.policySettings(p.point).some((s) => s.layer === p.layer && JSON.stringify(s.scope) === JSON.stringify(p.scope));
      // Decided before the term started, so every seeded learner's history already ran under it.
      if (!set) core.setPolicy(p.point, { ...p, effective_from: ago(POLICY_SET_DAYS_AGO) });
    }
    // A Delivery opened from an enrollment (migration v6) is named after its program's slug: give it the title.
    for (const program of programs) {
      const d = store.getDelivery(defaultDeliveryId(t.id, program.slug));
      if (d && d.name === program.slug) store.upsertDelivery({ ...d, name: program.title });
    }
  }

  for (const l of LEARNERS) {
    if (!store.getLearner(l.id)) store.upsertLearner({ id: l.id, name: l.name, goal: l.goal, locale: l.locale, tenant_id: l.tenant_id });
    const enrolled = new Set(store.memberships(l.id).map((m) => m.delivery.root_program));
    for (const program of programs) {
      const plan = l.programs[program.slug];
      if (!plan || enrolled.has(program.slug)) continue;
      const delivery = plan.delivery ?? defaultDeliveryId(l.tenant_id, program.slug);
      if (!store.getDelivery(delivery)) {
        const academy = TENANTS.find((t) => t.id === l.tenant_id)!.academies[0];
        store.upsertDelivery({ id: delivery, tenant_id: l.tenant_id, academy_id: academy.id, root_program: program.slug, name: program.title });
      }
      store.recordMembership({ delivery_id: delivery, user_id: l.id, type: "learner", status: "active", source: "integration", recorded_at: ago(plan.enrolled) });
      for (const e of plan.history(helpers(program, ago))) {
        const unit = allUnits(program).find((u) => u.slug === e.unit_slug);
        store.addEvidence({ ...e, learner_id: l.id, program_slug: program.slug, source: e.source ?? "seed", ...(unit ? contentStamp(unit) : {}) });
      }
      for (const [i, n] of (NOTES[l.id]?.[program.slug] ?? []).entries()) {
        const unit = allUnits(program).find((u) => u.slug === n.unit) as Unit;
        const at = ago(n.days, i);
        store.addNote({
          id: `n_seed_${l.id}_${i}`,
          learner_id: l.id,
          program_slug: program.slug,
          package: unit.ref.package,
          step: unit.ref.step,
          unit_slug: unit.slug,
          section: n.section ?? null,
          text: n.text,
          source: n.source,
          status: "saved",
          created_at: at,
          updated_at: at,
        });
      }
      created.push(`${l.id}@${program.slug}`);
    }
  }
  return created;
}

/** Notes the learner kept: one of their own, one the tutor proposed in the chat and they accepted. */
const NOTES: Record<string, Record<string, { unit: string; section?: string; text: string; source: "web" | "tutor"; days: number }[]>> = {
  ana: {
    "fundamentos-programacion": [
      {
        unit: "tipos-de-datos",
        section: "common-data-types-explained",
        text: "Count → integer (5 boxes). Measure → float (2.5 kg). If I can have \"half\", it's a float.",
        source: "tutor",
        days: 2,
      },
      { unit: "tipos-de-datos", text: "At work: a shipment ID looks like a number but it's a string (I don't do math with it).", source: "web", days: 1 },
    ],
  },
};

function helpers(program: Program, ago: Helpers["ago"]): Helpers {
  const complete: Helpers["complete"] = (u, at, source) => {
    const opened: SeedEvidence = { unit_slug: u.slug, kind: "opened", created_at: at, source };
    if (u.kind === "explain") {
      // The answer each question's grading holds as a passing one, corrected like a real attempt.
      const answers = Object.fromEntries(u.open.map((p) => [p.n, p.grading?.sample ?? `In my own words: ${u.objectives[0].toLowerCase()}. I relate it to examples from my daily work.`]));
      const graded = simulatedGrader.grade(u.open, answers);
      return [opened, { unit_slug: u.slug, kind: "explanation", passed: graded.passed, detail: { answers, feedback: graded.prompts, grader: "simulated" }, created_at: at, source }];
    }
    if (u.kind === "quiz") {
      const answers = Object.fromEntries(u.quiz.map((q) => [q.n, q.correct[0]]));
      return [opened, { unit_slug: u.slug, kind: "quiz_attempt", passed: true, score: 1, detail: { correct: u.quiz.length, total: u.quiz.length, wrong: [], answers }, created_at: at, source }];
    }
    if (u.kind === "ide") return [{ unit_slug: u.slug, kind: "ide_result", passed: true, score: 1, detail: { telemetry: "learnpack_ide", tests: "passing" }, created_at: at, source: "ide" }];
    if (u.kind === "practice") return [opened, { unit_slug: u.slug, kind: "self_reported", created_at: at, source }];
    if (u.kind === "project") {
      return [opened, { unit_slug: u.slug, kind: "delivered", detail: { url: `https://github.com/ana-demo/${u.slug}`, review: "pending" }, created_at: at, source }];
    }
    return [opened];
  };
  return {
    ago,
    units: (moduleSlug) => program.modules.find((m) => m.slug === moduleSlug)?.units ?? [],
    unit: (slug) => allUnits(program).find((u) => u.slug === slug) as Unit,
    complete,
  };
}

const POLICY_SET_DAYS_AGO = 60;

/** Who set each seeded value: a staff member of that tenant (4Geeks' admin is a staff User, see seedStaff; the faculty's is only an id). */
export const SEED_POLICY_SETTERS = { fourGeeks: "4geeks-admin", facultad: "facultad-ingenieria-admin" } as const;

const TENANTS: SeedTenant[] = [
  {
    id: "4geeks",
    name: "4Geeks",
    academies: [{ id: "4geeks-academy", name: "4Geeks Academy" }],
    kinds: [],
    deliveries: [],
    policy: [
      // 4Geeks' bootcamp: the tutor may also write code with the learner, and give a solution once it is released to them.
      {
        point: ALLOWED_ASSISTANCE.name,
        layer: "tenant",
        scope: { kind: "tenant", id: "4geeks" },
        value: ["explain_concept", "hint", "review_learner_code", "write_code", "revealed_material"] satisfies AssistanceKind[],
        locked: false,
        set_by: SEED_POLICY_SETTERS.fourGeeks,
      },
    ],
  },
  {
    id: "universidad-demo",
    name: "Universidad Demo",
    academies: [{ id: "facultad-ingenieria", name: "Faculty of Engineering" }],
    kinds: [{ key: "final-exam", name_es: "Examen final", name_en: "Final exam" }],
    deliveries: [{ id: "programacion-1-2026-2", academy_id: "facultad-ingenieria", root_program: "programacion-1", name: "Programming I · 2026-2" }],
    policy: [
      // The faculty's final exams: the AI only explains concepts, and no professor's group can change it.
      {
        point: ALLOWED_ASSISTANCE.name,
        layer: "kind",
        scope: { kind: "academy", id: "facultad-ingenieria", pieceKind: "final-exam" },
        value: ["explain_concept"] satisfies AssistanceKind[],
        locked: true,
        set_by: SEED_POLICY_SETTERS.facultad,
      },
    ],
  },
];

/** The tenant a seeded learner belongs to, or null when there is no such learner (the bench checks it before a run). */
export function seededLearnerTenant(learner: string): string | null {
  return LEARNERS.find((l) => l.id === learner)?.tenant_id ?? null;
}

const LEARNERS: SeedLearner[] = [
  {
    id: "ana",
    name: "Ana",
    goal: "Moving from logistics to web development. I want to automate my company's shipment tracking.",
    locale: "en",
    tenant_id: "4geeks",
    programs: {
      "fundamentos-programacion": {
        enrolled: 30,
        history: ({ ago, units, unit, complete }) => [
          ...units("pensar-como-programador").flatMap((u, i) => complete(u, ago(12 - i * 0.4))),
          ...complete(unit("variables"), ago(4)),
          ...complete(unit("nombrar-variables"), ago(3)),
          ...complete(unit("cambiar-valores"), ago(2, 2), "web"),
          { unit_slug: "tipos-de-datos", kind: "opened", created_at: ago(2, 1), source: "mcp" },
          // Integer vs float and boolean vs character: the misconceptions the tutor should pick up.
          {
            unit_slug: "tipos-de-datos",
            kind: "quiz_attempt",
            passed: false,
            score: 0.6,
            detail: { correct: 3, total: 5, wrong: [1, 3], answers: { 1: 1, 2: 3, 3: 1, 4: 2, 5: 3 } },
            created_at: ago(2),
            source: "mcp",
          },
        ],
      },
      // A short course 4Geeks gave her at the start of the bootcamp: finished, with its certificate.
      "aprender-con-tutor-ia": {
        enrolled: 32,
        history: ({ ago, units, complete }) => units("estudiar-con-un-tutor").flatMap((u, i) => complete(u, ago(29 - i * 0.2), "mcp")),
      },
      // Another short course, started alongside the bootcamp.
      "git-primeros-pasos": {
        enrolled: 20,
        history: ({ ago, unit, complete }) => [...complete(unit("que-es-git"), ago(6), "web"), ...complete(unit("tu-primer-commit"), ago(5, 3), "mcp")],
      },
      // Access she has but hasn't opened yet: the sea of content that search is for.
      "python-funciones": { enrolled: 20, history: () => [] },
      "python-principiantes": { enrolled: 20, history: () => [] },
      "python-listas": { enrolled: 20, history: () => [] },
      "javascript-principiantes": { enrolled: 20, history: () => [] },
      "javascript-funciones": { enrolled: 20, history: () => [] },
      "javascript-arrays": { enrolled: 20, history: () => [] },
      // Real 4Geeks content: the next program she's eyeing (she read about the companies, hasn't picked one)
      // and a no-code course she started for her current job.
      "ai-engineering": {
        enrolled: 6,
        history: ({ ago, unit, complete }) => [...complete(unit("brasaland"), ago(3), "web"), ...complete(unit("trackflow"), ago(3, -1), "web")],
      },
      "ai-fluency": {
        enrolled: 10,
        history: ({ ago, units, complete }) => units("prompting").slice(0, 3).flatMap((u, i) => complete(u, ago(8 - i), "web")),
      },
    },
  },
  {
    id: "leo",
    name: "Leo",
    goal: "I want to understand what my company's technology team does.",
    locale: "en",
    tenant_id: "4geeks",
    programs: {
      "fundamentos-programacion": {
        enrolled: 30,
        history: ({ ago, units, complete }) => [
          ...units("pensar-como-programador").flatMap((u, i) => complete(u, ago(20 - i * 0.5))),
          { unit_slug: "variables", kind: "opened", created_at: ago(6) },
          { unit_slug: "variables", kind: "quiz_attempt", passed: false, score: 1 / 3, detail: { correct: 1, total: 3, wrong: [2, 3], answers: { 1: 2, 2: 2, 3: 1 } }, created_at: ago(5) },
          { unit_slug: "variables", kind: "quiz_attempt", passed: false, score: 2 / 3, detail: { correct: 2, total: 3, wrong: [3], answers: { 1: 2, 2: 3, 3: 2 } }, created_at: ago(4) },
        ],
      },
    },
  },
  {
    id: "sofia",
    name: "Sofía",
    goal: "I want to get my first job as a backend developer.",
    locale: "en",
    tenant_id: "4geeks",
    programs: {
      "fundamentos-programacion": {
        enrolled: 30,
        history: ({ ago, units, unit, complete }) => [
          ...units("pensar-como-programador").flatMap((u, i) => complete(u, ago(18 - i * 0.3))),
          ...units("guardar-informacion").flatMap((u, i) => complete(u, ago(9 - i * 0.5))),
          // Came back to a finished unit days later: the "Back to review" achievement.
          { unit_slug: "variables", kind: "opened", created_at: ago(3), source: "web" },
          ...complete(unit("condicionales"), ago(2)),
          ...complete(unit("camino-de-decision"), ago(1, 5)),
          ...complete(unit("hola-mundo"), ago(1)),
        ],
      },
      "git-primeros-pasos": {
        enrolled: 25,
        history: ({ ago, units, complete }) => units("git-en-tu-computadora").flatMap((u, i) => complete(u, ago(15 - i * 0.5))),
      },
    },
  },
  // Universidad Demo: its own copies of 4Geeks' pieces, in the university's own program and Delivery.
  {
    id: "valentina",
    name: "Valentina",
    goal: "I study Systems Engineering and I want to pass Programming I.",
    locale: "en",
    tenant_id: "universidad-demo",
    programs: {
      "programacion-1": {
        enrolled: 14,
        delivery: "programacion-1-2026-2",
        history: ({ ago, unit, complete }) => [...complete(unit("bienvenida"), ago(5), "web"), { unit_slug: "que-es-programar", kind: "opened", created_at: ago(4), source: "web" }],
      },
    },
  },
];

// Moment 2: content that improves without losing control ------------------------------------------

/** The quiz both tenants' signals are about: 4Geeks' piece and Universidad Demo's own copy, by the same slug. */
export const SIGNAL_UNIT = "tipos-de-datos";

/** The staff the demo acts with (`listed: false`: never in the learners' picker). */
export const SEED_STAFF = {
  fourGeeksAuthor: "camila",
  fourGeeksAdmin: SEED_POLICY_SETTERS.fourGeeks,
  universityAuthor: "ines",
  universityOtherAuthor: "julian",
  universityAdmin: "universidad-demo-admin",
} as const;

/** Each tenant's Content reviewer agent: an autonomous agent, acting with the ServiceGrant its tenant admin gave it. */
export const REVIEWER_AGENT = (tenant: string) => `agent:content-reviewer@${tenant}`;

/** 4Geeks' delegation: its reviewer agent accepts editorial changes and clarifications. */
export const CLARIFICATIONS_DELEGATION = "Clarifications";

interface SeedStaff {
  id: string;
  name: string;
  tenant_id: string;
  role: StaffRole;
  academy_id: string | null;
}

const STAFF: SeedStaff[] = [
  { id: SEED_STAFF.fourGeeksAuthor, name: "Camila Rojas", tenant_id: "4geeks", role: "Author", academy_id: "4geeks-academy" },
  { id: SEED_STAFF.fourGeeksAdmin, name: "Tomás Pérez", tenant_id: "4geeks", role: "TenantAdmin", academy_id: null },
  // Two Authors: four eyes, and nobody accepts their own proposal (content.distinctAcceptor, neutral: on).
  { id: SEED_STAFF.universityAuthor, name: "Inés Robles", tenant_id: "universidad-demo", role: "Author", academy_id: "facultad-ingenieria" },
  { id: SEED_STAFF.universityOtherAuthor, name: "Julián Ortega", tenant_id: "universidad-demo", role: "Author", academy_id: "facultad-ingenieria" },
  { id: SEED_STAFF.universityAdmin, name: "Rosa Méndez", tenant_id: "universidad-demo", role: "TenantAdmin", academy_id: null },
];

/**
 * The staff of both tenants, each with their role, and each tenant's reviewer agent with the ServiceGrant its admin
 * creates. 4Geeks' admin creates the "Clarifications" delegation and activates it; Universidad Demo has none. Everything
 * goes in through the core, from a staff session, as the people would do it; once: what exists is left alone.
 */
export function seedStaff(core: LearningCore, now = new Date()): void {
  const store = core.store;
  for (const s of STAFF) {
    if (!store.getTenant(s.tenant_id)) continue;
    if (!store.getLearner(s.id)) store.upsertLearner({ id: s.id, name: s.name, goal: "", locale: "en", tenant_id: s.tenant_id, listed: false });
    store.assignRole({ user_id: s.id, tenant_id: s.tenant_id, academy_id: s.academy_id, role: s.role }, now.toISOString());
  }
  for (const admin of STAFF.filter((s) => s.role === "TenantAdmin" && store.getTenant(s.tenant_id))) {
    const holder = REVIEWER_AGENT(admin.tenant_id);
    let session: string | null = null;
    const open = () => (session ??= core.createStaffSession(admin.id, "TenantAdmin"));
    if (!store.serviceGrants(admin.tenant_id).some((g) => g.holder === holder)) core.createServiceGrant(open(), { holder, permissions: ["acceptProposal"] });
    if (admin.tenant_id === "4geeks" && !store.delegations("4geeks").some((d) => d.name === CLARIFICATIONS_DELEGATION)) {
      // A new delegation starts in shadow (content.newDelegationMode); the admin then turns it on.
      const d = core.createAcceptanceDelegation(open(), { name: CLARIFICATIONS_DELEGATION, scope: { kind: "academy", id: "4geeks-academy" }, classes: ["editorial", "clarification"] });
      core.setDelegationMode(open(), d.id, "active");
    }
  }
}

const COHORT_NAMES = [
  "Andrés", "Beatriz", "Carlos", "Daniela", "Emilio", "Florencia", "Gabriel", "Helena", "Ignacio", "Julieta", "Kevin", "Lucía", "Martín",
  "Natalia", "Óscar", "Paula", "Quique", "Renata", "Santiago", "Tamara", "Ulises", "Valeria", "Walter", "Ximena", "Yago", "Zoe", "Agustín",
  "Bruno", "Carla", "Diego", "Elena", "Facundo", "Gimena", "Hugo", "Irene", "Joaquín", "Karina", "Lautaro", "Micaela", "Nicolás", "Olivia",
  "Pablo", "Rocío", "Sebastián", "Teresa", "Vicente", "Victoria", "Wanda", "Yanina", "Zacarías", "Abril", "Benjamín", "Clara", "Dante",
  "Emma", "Felipe", "Guadalupe", "Héctor", "Isabel", "Javier", "Lara", "Mateo",
];
const SURNAMES = ["Gómez", "Fernández", "López", "Díaz", "Martínez", "Pérez", "García", "Sánchez", "Romero", "Sosa", "Torres", "Álvarez", "Ruiz", "Ramírez"];

interface SeedCohort {
  tenant: string;
  program: string;
  /** The Delivery the cohort is in (the tenant's one for the program when not named). */
  delivery?: string;
  prefix: string;
  /** Where its names start in the list, so the two cohorts don't share them. */
  names: number;
  size: number;
  /** How many fail question 3 on their first attempt. */
  failQ3: number;
  /** Units completed before the quiz, in order. */
  before: (program: Program) => Unit[];
}

/**
 * 41 learners of 4Geeks have evidence on the quiz: these 39 plus Ana and Sofía. 28 fail question 3 (27 here and Ana),
 * 68 %. Universidad Demo's cohort answers its own copy: 23 learners, 14 fail it.
 */
const COHORTS: SeedCohort[] = [
  {
    tenant: "4geeks",
    program: "fundamentos-programacion",
    prefix: "c4g",
    names: 0,
    size: 39,
    failQ3: 27,
    before: (p) => [...(p.modules.find((m) => m.slug === "pensar-como-programador")?.units ?? []), ...unitsBefore(p, "guardar-informacion", SIGNAL_UNIT)],
  },
  {
    tenant: "universidad-demo",
    program: "programacion-1",
    delivery: "programacion-1-2026-2",
    prefix: "cud",
    names: 39,
    size: 23,
    failQ3: 14,
    before: (p) => unitsBefore(p, "introduccion", SIGNAL_UNIT),
  },
];

function unitsBefore(program: Program, module: string, unit: string): Unit[] {
  const units = program.modules.find((m) => m.slug === module)?.units ?? [];
  const at = units.findIndex((u) => u.slug === unit);
  return at < 0 ? [] : units.slice(0, at);
}

/**
 * The cohorts behind the usage signals: learners who are never in the web's picker, with deterministic evidence on
 * the data-types quiz (each one's first attempt, and a later pass for some who failed). Idempotent per learner, like
 * `seed`: an existing membership is left as it is.
 */
export function seedCohorts(core: LearningCore, programs: Program[], now = new Date()): string[] {
  const store = core.store;
  const ago = (days: number, hours = 0) => new Date(now.getTime() - days * DAY - hours * 3_600_000).toISOString();
  const created: string[] = [];
  for (const c of COHORTS) {
    const program = programs.find((p) => p.slug === c.program);
    const quiz = program && allUnits(program).find((u) => u.slug === SIGNAL_UNIT);
    if (!program || !quiz || !store.getTenant(c.tenant)) continue;
    const delivery = c.delivery ?? defaultDeliveryId(c.tenant, program.slug);
    if (!store.getDelivery(delivery)) {
      const academy = store.academies(c.tenant)[0];
      if (!academy) continue;
      store.upsertDelivery({ id: delivery, tenant_id: c.tenant, academy_id: academy.id, root_program: program.slug, name: program.title });
    }
    const before = c.before(program);
    for (let i = 0; i < c.size; i++) {
      const id = `${c.prefix}-${String(i + 1).padStart(2, "0")}`;
      if (store.memberships(id).some((m) => m.delivery_id === delivery)) continue;
      const name = `${COHORT_NAMES[(c.names + i) % COHORT_NAMES.length]} ${SURNAMES[(c.names + i * 5) % SURNAMES.length]}`;
      store.upsertLearner({ id, name, goal: "Demo cohort.", locale: "en", tenant_id: c.tenant, listed: false });
      store.recordMembership({ delivery_id: delivery, user_id: id, type: "learner", status: "active", source: "integration", recorded_at: ago(40) });
      const h = helpers(program, ago);
      const start = 20 - i * 0.3;
      const quizAt = start - before.length * 0.5;
      const evidence: SeedEvidence[] = before.flatMap((u, k) => h.complete(u, ago(start - k * 0.5)));
      const answers = cohortAnswers(i, c.failQ3);
      const first = gradeQuiz(quiz.quiz, answers, program.pass_ratio);
      evidence.push({ unit_slug: quiz.slug, kind: "opened", created_at: ago(quizAt - 0.4) });
      evidence.push({
        unit_slug: quiz.slug,
        kind: "quiz_attempt",
        passed: first.passed,
        score: first.score,
        detail: { correct: first.correct, total: first.total, wrong: first.wrong, answers },
        created_at: ago(quizAt - 0.5),
      });
      // Every third one who failed came back and passed: a completion that must survive any later change.
      if (!first.passed && i % 3 === 0) {
        const right = Object.fromEntries(quiz.quiz.map((q) => [q.n, q.correct[0]]));
        evidence.push({
          unit_slug: quiz.slug,
          kind: "quiz_attempt",
          passed: true,
          score: 1,
          detail: { correct: quiz.quiz.length, total: quiz.quiz.length, wrong: [], answers: right },
          created_at: ago(quizAt - 2),
        });
      }
      for (const e of evidence) {
        const unit = allUnits(program).find((u) => u.slug === e.unit_slug);
        store.addEvidence({ ...e, learner_id: id, program_slug: program.slug, source: e.source ?? "seed", ...(unit ? contentStamp(unit) : {}) });
      }
      created.push(`${id}@${program.slug}`);
    }
  }
  return created;
}

/**
 * One cohort learner's answers (1-based options), deterministic. The quiz's questions: q1 apples (Integer: 2), q2
 * "hello" (String: 3), q3 the state of a light (Boolean: 2), q4 3.14 (Float: 2), q5 the at sign (Character: 3;
 * String, 1, also counts). The first `failQ3` choose String (most) or Float on q3: they store "encendida" as text,
 * which the question allows by not saying a light has only two states. That is what the signal is about.
 */
function cohortAnswers(i: number, failQ3: number): Record<number, number> {
  return {
    1: i % 5 === 0 ? 1 : 2,
    2: i % 13 === 6 ? 1 : 3,
    3: i < failQ3 ? (i % 3 === 2 ? 3 : 1) : 2,
    4: i % 7 === 3 ? 1 : 2,
    5: i % 2 === 0 ? 3 : 1,
  };
}

/** Moment 2's seed, after `seed`: the cohorts, the staff and their delegation, and the usage signals they raise. */
export function seedContentDemo(core: LearningCore, programs: Program[], now = new Date()): string[] {
  const created = seedCohorts(core, programs, now);
  seedStaff(core, now);
  for (const t of core.store.tenants()) core.raiseUsageSignals(t.id);
  return created;
}
