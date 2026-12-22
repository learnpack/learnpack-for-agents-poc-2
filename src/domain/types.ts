// Domain model of the simplified "LearnPack Core": one content graph (program → modules → units)
// and one evidence log. Progress, achievements and next steps are always derived from evidence.

/** How a unit is checked. Derived from the package content, never declared by hand. */
export type UnitKind =
  | "lesson" // read only; completes when opened
  | "explain" // open question(s); completes when the server's correction passes the learner's explanation
  | "quiz" // multiple choice; completes when graded on the server with score ≥ pass_ratio
  | "ide" // code exercise with tests in the LearnPack IDE; completes on passing IDE telemetry
  | "practice" // an exercise without tests the platform doesn't grade yet; completes when the learner says they did it
  | "project"; // work delivered outside the platform (a repo link); completes on delivery, a mentor reviews it

/** The role a step plays in its program's path. Only required steps count for a module's progress. */
export type StepRole = "required" | "optional" | "practice";

export interface QuizQuestion {
  n: number;
  /** Stable id from the registry (q1…); `n` is only the display position. */
  id?: string;
  prompt: string;
  options: string[];
  /** 1-based option numbers accepted as correct (after audited content fixes). */
  correct: number[];
  fix_note?: string;
}

export interface OpenPrompt {
  n: number;
  /** Stable id from the registry (o1…). */
  id?: string;
  prompt: string;
  /** The package's `eval` rubric; guidance for a reviewer, never shown as an answer. */
  rubric: string;
  examples: { verdict: "correct" | "incorrect"; text: string }[];
  /** How the server corrects it (content/grading). Server-only, like the answer key. */
  grading?: OpenGrading;
}

/** One idea a passing answer shows: met when the answer has any of its terms (or `repeat` terms n times). */
export interface GradingIdea {
  label: string;
  any: string[];
  repeat?: { any: string[]; n: number };
  hint: string;
  optional?: boolean;
}

export interface OpenGrading {
  ideas: GradingIdea[];
  min_words?: number;
  /** Feedback when there are no ideas to check. */
  pass?: string;
  /** A passing answer in the learner's voice: seeds the demo and the tests. */
  sample: string;
}

export interface Strategy {
  id: string;
  title: string;
  why: string;
  look_for: string[];
}

export interface Playbook {
  misconceptions: string[];
  hints: string[];
  rubric: string[];
  strategies: string[];
}

export interface UnitRef {
  package: string;
  step: string;
  kind?: "ide";
}

export interface Section {
  id: string;
  title: string;
  level: 2 | 3;
}

export interface Unit {
  slug: string;
  title: string;
  module: string;
  kind: UnitKind;
  minutes: number;
  objectives: string[];
  ref: UnitRef;
  /** Original title in the package (content may be in another language than the conversation). */
  source_title: string;
  /** The package's own language: where the answer key comes from. */
  source_language: string;
  /** Lesson markdown with every answer key removed, in the program's language when the package ships it. */
  body: string;
  body_language: string;
  /** The body's headings, each with a stable id to point at. */
  sections: Section[];
  quiz: QuizQuestion[];
  open: OpenPrompt[];
  playbook: Playbook;
  ide_url?: string;
  /** Authored translations over the package, by language (like the README.<lang>.md files packages ship). */
  translations: Record<string, { quiz?: { prompt: string; options: string[] }[]; open?: { prompt: string }[] }>;
  /** Where the unit comes from in the registry, and in which version: what evidence records. */
  source?: UnitSource;
  /** Absent: required. An optional step is there to take or leave; it doesn't count for progress. */
  role?: Exclude<StepRole, "required">;
  /** An exercise's starter files (text) and how it is checked. Only exercises that declare it. */
  exercise?: UnitExercise;
  project?: UnitProject;
  /** Options the learner chooses among (their company); the chosen one's text goes where the body says. */
  variants?: UnitVariants;
}

export interface UnitExercise {
  assessment: "tests" | "none";
  runtime?: string;
  entry?: string;
  files: { path: string; text: string }[];
}

export interface UnitProject {
  template_url?: string;
  delivery: { formats: string[] };
  /** What the mentor evaluates; public, with ids a rubric can point at. */
  criteria: { id: string; text: string }[];
}

export interface UnitVariants {
  /** The choice it depends on, shared by every unit of the program that uses the same set. */
  set: string;
  options: { key: string; title: string; body: string }[];
}

export interface UnitSource {
  package: string;
  package_version: string;
  activity: string;
  activity_version: string;
  /** The activity's kind in the registry (lesson, check, exercise…): the piece's kind in a PolicyChain. */
  activity_kind: string;
  /** The registry commit the content was read at ("uncommitted" without git). */
  registry_rev: string;
}

export interface Achievement {
  slug: string;
  title: string;
  icon: string;
}

export interface Module {
  slug: string;
  title: string;
  summary: string;
  /** A tenant's PieceKind for the module as a whole ("final-exam"): its kind layer reaches every step inside. */
  kind?: string;
  requires: string[];
  achievement?: Achievement;
  units: Unit[];
}

export interface ContentFix {
  unit: string;
  question: number;
  also_accept: number[];
  note: string;
}

/** A live group with dates (a bootcamp cohort). Demo data in the program file; real cohorts live in BreatheCode. */
export interface Cohort {
  name: string;
  next_session?: { title: string; at: string };
  mentors: { name: string; role: string }[];
}

export interface Program {
  slug: string;
  title: string;
  summary: string;
  /** A bootcamp is the long program a learner enrolls in; courses are shorter, often extra access. */
  kind: "bootcamp" | "course";
  cohort?: Cohort;
  conversation_language: string;
  pass_ratio: number;
  strategies: Record<string, Strategy>;
  content_fixes: ContentFix[];
  modules: Module[];
}

export type EvidenceKind = "opened" | "quiz_attempt" | "explanation" | "ide_result" | "solution_revealed" | "skip" | "delivered" | "self_reported";

export type EvidenceSource = "mcp" | "web" | "ide" | "seed";

export interface Evidence {
  id: number;
  learner_id: string;
  unit_slug: string;
  kind: EvidenceKind;
  /** null when the evidence is not a pass/fail judgement (opened, skipped…). */
  passed: boolean | null;
  score: number | null;
  detail: Record<string, unknown>;
  source: EvidenceSource;
  created_at: string;
  /** The content it was produced on (package@version/activity@version), when it came from the registry. */
  content_ref?: string;
  registry_rev?: string;
}

/**
 * A note belongs to the learner. They write it in 4Geeks, or the tutor proposes it and it only counts
 * once they accept it. It points at content (package + step, and a section if any), not at a program:
 * the same step in another program shows the same note. No step means a note about the whole program.
 */
export interface Note {
  id: string;
  learner_id: string;
  /** Where it was written; the anchor is package + step. */
  program_slug: string;
  package: string | null;
  step: string | null;
  unit_slug: string | null;
  section: string | null;
  text: string;
  source: NoteSource;
  status: NoteStatus;
  created_at: string;
  updated_at: string;
}

export type NoteSource = "web" | "tutor";
export type NoteStatus = "proposed" | "saved" | "discarded";

/** A User: a person inside one tenant. The same human in two tenants is two Users, with nothing linking them. */
export interface Learner {
  id: string;
  name: string;
  goal: string;
  locale: string;
  tenant_id: string;
}

// Organization and Delivery ------------------------------------------------------------------------

export interface Tenant {
  id: string;
  name: string;
}

/** A division of a tenant with its brand, staff and content (a faculty, a campus). */
export interface Academy {
  id: string;
  tenant_id: string;
  name: string;
}

/** The tenant's own classification of pieces ("Examen final"). Its name is part of the kind, by language. */
export interface PieceKind {
  tenant_id: string;
  key: string;
  name_es: string;
  name_en: string;
}

/** A program given to a group: a tenant's academy, a root (the program), dates. Access goes through it. */
export interface Delivery {
  id: string;
  tenant_id: string;
  academy_id: string;
  root_program: string;
  name: string;
  ends_at: string | null;
  closed_at: string | null;
}

export type MembershipType = "learner" | "staff";
export type MembershipStatus = "active" | "inactive" | "ended";

/**
 * The read-only copy of a membership the tenant reports: who is in a Delivery, as what, in which state. LearnPack
 * never decides it: it doesn't open, pause or end one, and doesn't know why it changed.
 */
export interface Membership {
  delivery_id: string;
  user_id: string;
  type: MembershipType;
  /** Only staff has a role. */
  role: string | null;
  status: MembershipStatus;
  /** Where the report came from: integration (the tenant's system), roster_sync, launch. */
  source: string;
  recorded_at: string;
}
