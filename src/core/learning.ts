import { randomBytes } from "node:crypto";
import Emittery from "emittery";
import { membershipDenial, pickDelivery } from "../domain/access.js";
import { deriveAchievements, type EarnedAchievement } from "../domain/achievements.js";
import {
  aiPolicyLabel,
  allowedKinds,
  ALLOWED_ASSISTANCE,
  ASSISTANCE_KINDS,
  decideHelp,
  describeReveal,
  HELP_CODE_MAX_CHARS,
  HELP_QUESTION_MAX_CHARS,
  helpExplanation,
  isAssistanceKind,
  type AssistanceKind,
  type Channel,
  type HelpDecision,
  type RevealConditionDisplay,
  type TutorKind,
} from "../domain/assistance.js";
import { allUnits, contentStamp, ContentWriteError, displayQuiz, findUnit, type ContentAuthor, type ContentPublisher, type ContentSource } from "../domain/content.js";
import { canRevealSolution, canSkip, type GateDecision } from "../domain/gates.js";
import { CompletionsLostError, IMPACT_MEASUREMENT, measureImpact, type ImpactReport } from "../domain/impact.js";
import { checkExplanations, gradeQuiz, simulatedGrader, type ExplanationGrade, type ExplanationGrader, type QuizGrade } from "../domain/grading.js";
import { nextSteps, type Step } from "../domain/next.js";
import {
  describeTrace,
  POLICY_POINTS,
  pieceId,
  requestChain,
  resolvePolicy,
  unitChain,
  settingIssue,
  type EffectiveValue,
  type PolicyChain,
  type PolicyPoint,
  type PolicySetting,
  type PolicyTrace,
  type PolicyTraceDisplay,
} from "../domain/policy.js";
import { computeProgress, type ModuleProgress, type ProgramProgress, type UnitProgress } from "../domain/progress.js";
import {
  activeDelegation,
  AGENT_ACCEPTANCE_BLOCKED,
  CHANGE_CAUSES,
  CHANGE_CLASSES,
  computedMinimumClass,
  decideAcceptance,
  isProposer,
  sameAsProposer,
  delegationReaches,
  diffIsEmpty,
  DISTINCT_ACCEPTOR,
  governanceLabel,
  isChangeCause,
  isChangeClass,
  isDelegationMode,
  maxClass,
  NEW_DELEGATION_MODE,
  shadowDelegation,
  SIGNAL_DATA_USE,
  type AcceptanceDelegation,
  type Acceptor,
  type ChangeCause,
  type ChangeClass,
  type DelegationMode,
  type DelegationScope,
  type PieceUnit,
  type ProposalForAcceptance,
  type QuizDiff,
  type QuizQuestionState,
  type SignalDataUse,
} from "../domain/proposals.js";
import { usageSignals } from "../domain/signals.js";
import { isStaffRole, roleAllows, STAFF_ROLES, type Permission, type ServiceGrant, type StaffRole } from "../domain/staff.js";
import { contentDocs, noteDoc, noteKey, type SearchIndex, type Snippet } from "../domain/search.js";
import type { Delivery, Evidence, EvidenceSource, Learner, Note, NoteSource, NoteStatus, Program, Tenant, Unit } from "../domain/types.js";
import { SqliteSearchIndex } from "../store/search-index.js";
import type { AgentAction, DomainEvent, ProposalRecord, SignalRecord, Store } from "../store/store.js";

export const DEMO_LEARNER_ID = "ana";
/** Learner session tokens start with `lp_`, staff ones with `lps_`: each scope refuses the other's. */
export const LEARNER_TOKEN_PREFIX = "lp_";
export const STAFF_TOKEN_PREFIX = "lps_";
const TOKEN_TTL_MS = 2 * 60 * 60 * 1000;
const STAFF_TOKEN_TTL_MS = 8 * 60 * 60 * 1000;
export const PROPOSAL_RATIONALE_MAX_CHARS = 2000;
export const NOTE_MAX_CHARS = 1000;

export interface CoreEvents {
  domain_event: DomainEvent;
  agent_action: AgentAction;
}

export class CoreError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export interface Snapshot {
  learner: Learner;
  program: Program;
  /** The Delivery the learner studies this program in: their access, and the request's policy, come from it. */
  delivery: Delivery;
  /** What the learner chose in this program (their company…), by variant set. */
  choices: Record<string, string>;
  progress: ProgramProgress;
  evidence: Evidence[];
  achievements: EarnedAchievement[];
  next: Step[];
}

export interface SessionContext {
  learner: Learner;
  tenant: Tenant;
  delivery: Delivery;
  program_slug: string;
  focus_unit: string | null;
  via: "token" | "demo_default";
}

/** What a learning request is about, for the policy that applies to it. No Delivery: the one the program resolves to. */
export interface PolicyRequest {
  learner: string;
  program: string;
  unit?: string | null;
  delivery?: string | null;
}

/** A tutor's help request about one piece, on behalf of a learner. No `tutorKind` in it: the adapter takes it from the credential. */
export interface HelpRequestInput {
  learner: string;
  program: string;
  unit: string;
  delivery?: string | null;
  kind: AssistanceKind;
  question?: string | null;
  code?: string | null;
  channel: Channel;
  tutorKind: TutorKind;
}

/** The decision on a help request, as recorded, with what is allowed on that piece and where the rule comes from. */
export type HelpResult = HelpDecision & {
  help_request: string;
  unit: Unit;
  allowed: AssistanceKind[];
  /** The AIPolicy's trace with names, in the learner's language: where the rule comes from. */
  origin: PolicyTraceDisplay;
  /** The piece's reveal condition, worded, when it was consulted (revealed material the policy let through). */
  reveal_condition: RevealConditionDisplay | null;
  /** The one line that says what decided: the policy's summary, or the reveal condition's when that decided. */
  rule: string;
  language: string;
};

/** The AI tutor a solution is revealed through: its kind comes from the credential, never from the request. */
export interface RevealTutor {
  tutorKind: TutorKind;
  channel: Channel;
}

/**
 * A reveal's outcome: the reveal condition's gate or, through a tutor, the AIPolicy's `help_denied`. `help` is the
 * recorded help request when a tutor asked (null when the learner revealed it themselves).
 */
export type RevealResult =
  | (GateDecision & { unit: Unit; help: HelpResult | null })
  | { allowed: false; code: "help_denied"; reason: string; unit: Unit; help: HelpResult & { decision: "denied" } };

/** The AIPolicy of one piece (or of the program, without a unit) for one learner: what any tutor may do there. */
export interface AiPolicy {
  allowed: AssistanceKind[];
  trace: PolicyTrace;
  origin: PolicyTraceDisplay;
  language: string;
}

/** A search result resolved for one learner: where it lives in their programs and how far they are. */
export interface SearchResult {
  kind: "content" | "note";
  title: string;
  snippet: Snippet;
  program: { slug: string; title: string };
  module: { slug: string; title: string } | null;
  unit: { slug: string; title: string; kind: Unit["kind"] } | null;
  section: { id: string; title: string } | null;
  /** Other programs of the learner that show the same content. */
  also_in: { slug: string; title: string }[];
  status: UnitProgress["status"] | null;
  failed_attempts: number;
  note: { id: string; source: NoteSource } | null;
}

export interface SearchOptions {
  program?: string;
  kind?: "content" | "notes";
  /** Seen: the learner opened it at least once. */
  seen?: "seen" | "unseen";
  limit?: number;
}

/** A staff session resolved: who, in which tenant and academy, acting with which role and what it allows. */
export interface StaffContext {
  session: string;
  user: Learner;
  tenant: Tenant;
  academy: string | null;
  role: StaffRole;
  permissions: readonly Permission[];
}

/** Who accepts: a person, from their staff session, or an autonomous agent, with its ServiceGrant (valid only from its holder). */
export type AcceptActor = { session: string } | { service_grant: string; holder: string };

/** One question changed in a proposal: only what changes; `accepted` is every option that counts as right. */
export interface QuestionChange {
  id: string;
  prompt?: string;
  options?: string[];
  accepted?: number[];
}

/** SubmitProposal from a staff session, by the person or by their agent (`agent`: the agent's credential). */
export interface ProposalInput {
  session: string;
  program: string;
  unit: string;
  language: string;
  cause: ChangeCause;
  suggested_class?: ChangeClass | null;
  rationale: string;
  questions: QuestionChange[];
  agent?: string | null;
}

/** A proposal as staff read it. The diff's keys only for a role with `viewReservedMaterial`. */
export interface ProposalView {
  id: string;
  status: ProposalRecord["status"];
  piece: string;
  program: { slug: string; title: string };
  unit: { slug: string; title: string };
  base_content_ref: string | null;
  branch: string;
  cause: ChangeCause;
  rationale: string;
  suggested_class: ChangeClass;
  computed_minimum_class: ChangeClass;
  confirmed_class: ChangeClass | null;
  proposer: { user: string; name: string; actor_kind: ProposalRecord["actor_kind"]; agent: string | null };
  diff: QuizDiff;
  reserved_material: "included" | "withheld";
  impact: ImpactReport | null;
  /** Whether impact was measured (assessment.impactMeasurement): its trace once sent for acceptance. */
  impact_trace: PolicyTrace | null;
  shadow: ProposalRecord["shadow"];
  acceptance: { accepted_by: string; actor_kind: string; delegation: string | null; confirmed_class: ChangeClass; change_note: string | null; content_ref: string; rev: string; tag: string } | null;
  warnings: string[];
}

/** A piece as the creator's agent reads it: its questions in every language, and its keys only with `viewReservedMaterial`. */
export interface PieceView {
  piece: string;
  program: { slug: string; title: string };
  unit: { slug: string; title: string; kind: Unit["kind"] };
  content_ref: string | null;
  version: string | null;
  source_language: string;
  /** The language the program's learners see it in. */
  learner_language: string;
  languages: string[];
  questions: Record<string, { id: string; n: number; prompt: string; options: string[] }[]>;
  reserved_material: "included" | "withheld";
  keys: { id: string; n: number; accepted: number[]; fix_note: string | null }[] | null;
  signals: SignalView[];
  proposals: { id: string; status: ProposalRecord["status"]; suggested_class: ChangeClass; created_at: string }[];
}

/**
 * A usage signal as staff read it: the question and the options those who failed chose, never who. Which options
 * they chose can give the key away, so they come only to a role with `viewReservedMaterial`. The question's
 * text only when the signal is about the version learners see now (an older one was answered on other text).
 */
export interface SignalView {
  piece: string;
  program: { slug: string; title: string };
  unit: { slug: string; title: string };
  content_ref: string;
  /** Whether it is about the version learners see now. */
  current: boolean;
  question: { id: string; n: number; prompt: string | null; options: string[]; language: string };
  learners: number;
  failed: number;
  percent: number;
  wrong_options: { n: number; text: string | null; learners: number }[] | null;
  reserved_material: "included" | "withheld";
  raised_at: string;
}

/** The result of sending a proposal for acceptance: the proposal, and what a delegation did with it. */
export interface SubmittedProposal {
  proposal: ProposalView;
  /** `accepted`: an agent accepted it under an active delegation; `shadow`: one would have; `person`: a person decides. */
  route: "accepted" | "shadow" | "person";
  /** Why the reviewer agent couldn't accept it, when it tried: the error code, and the refusal reason if it was one. */
  error: string | null;
  reason: string | null;
}

/** A person, or an agent, named for the studio. */
export interface NamedActor {
  id: string;
  name: string;
  actor_kind: "user" | "agent";
  /**
   * Which agent, for an agent: the tenant's reviewer agent (holder of a ServiceGrant carrying `acceptProposal`), or
   * the creator's agent (any other agent in the studio acts for a person under their AgentGrant). Null for a person.
   */
  agent_role: "reviewer" | "creator" | null;
}

/** Whether another person must accept, with its trace and where it comes from, worded. */
export interface DistinctAcceptorView {
  value: boolean;
  trace: PolicyTrace;
  origin: PolicyTraceDisplay;
}

/**
 * Who accepts a proposal still open: the tenant's reviewer agent, when an active delegation covers it and the agent
 * would accept it now; otherwise the people with `acceptProposal` in its scope (never whoever proposed while
 * `content.distinctAcceptor` holds), and the delegation in shadow that only records what it would have done.
 */
export type AcceptanceRoute =
  | {
      /** Only for a draft: what sending it will do. Once sent, the agent accepted it already or a person does. */
      kind: "delegation";
      delegation: { id: string; name: string; mode: DelegationMode };
      agent: string;
      class: ChangeClass;
      acceptors: { user: string; name: string }[];
      distinct_acceptor: DistinctAcceptorView;
    }
  | {
      kind: "person";
      acceptors: { user: string; name: string }[];
      class: ChangeClass;
      distinct_acceptor: DistinctAcceptorView;
      shadow: { id: string; name: string } | null;
      /**
       * A proposal already sent that an active delegation covers, but the reviewer agent didn't accept (it only
       * accepts while it is sent, and that attempt failed): a person accepts it. `reason`: the refusal it recorded,
       * if it was one (another failure, such as the piece having moved, keeps no record).
       */
      delegation_not_applied: { id: string; name: string; reason: string | null } | null;
    };

/** Why the viewer can't do something: an error code or an acceptance denial reason, and its message. */
export interface ViewerReason {
  code: string;
  message: string;
}

/** What whoever looks at a proposal may do with it, and why not (`reason`: why they can't accept it). */
export interface ProposalViewer {
  can_submit: boolean;
  can_accept: boolean;
  can_reject: boolean;
  can_withdraw: boolean;
  reason: string | null;
  reasons: { submit: ViewerReason | null; accept: ViewerReason | null; reject: ViewerReason | null; withdraw: ViewerReason | null };
}

/** A proposal in the studio's queue: the proposal, its dates and decisions, who accepts it and what the viewer may do. */
export interface ProposalQueueEntry extends ProposalView {
  created_at: string;
  submitted_at: string | null;
  decided_at: string | null;
  decided_by: NamedActor | null;
  decision_note: string | null;
  denials: (NamedActor & { reason: string; message: string; created_at: string })[];
  /** The impact report's figures per Delivery, with each Delivery's name (empty until it is sent). */
  impact_groups: { delivery: string; name: string; passes_that_would_fail: number; fails_that_would_pass: number }[];
  /** Null once it is decided (the provenance says who accepted it). */
  acceptance_route: AcceptanceRoute | null;
  provenance: {
    version: string;
    content_ref: string;
    tag: string;
    rev: string;
    accepted_by: NamedActor;
    delegation: { id: string; name: string } | null;
    confirmed_class: ChangeClass;
    change_note: string | null;
    accepted_at: string;
  } | null;
  viewer: ProposalViewer;
}

/** A tenant's acceptance rules, as the studio shows them. */
export interface AcceptanceRules {
  tenant: { id: string; name: string };
  distinct_acceptor: DistinctAcceptorView;
  agent_acceptance_blocked: DistinctAcceptorView;
  delegations: Pick<AcceptanceDelegation, "id" | "name" | "mode" | "scope" | "classes" | "causes">[];
  reviewer_agent: string | null;
  /**
   * What the reviewer agent accepts here, delegation by delegation: the active ones in the role's scope, by the same
   * rule as accepting (none when there is no reviewer agent or `content.agentAcceptanceBlocked` holds).
   */
  agent_accepts: { delegation: { id: string; name: string }; classes: ChangeClass[]; causes: ChangeCause[] }[];
}

/** One item of the studio's live feed: a content event of the tenant, or a staff-side agent call. */
export type StudioFeedItem = { type: "domain_event"; data: DomainEvent } | { type: "agent_action"; data: AgentAction };

/** The studio's feed for one staff session: what to replay, what else it may see, and until when. */
export interface StudioFeed {
  replay: StudioFeedItem[];
  includes(item: StudioFeedItem): boolean;
  expires_at: string;
  /** Whether the session is still in force (not expired, not gone): the feed ends when it isn't. */
  active(): boolean;
}

/** A tenant's staff, each person with their roles: who the studio can act as. */
export interface StaffDirectoryEntry {
  tenant: { id: string; name: string };
  people: { user: string; name: string; roles: { role: StaffRole; academy: { id: string; name: string } | null }[] }[];
}

export interface SubmitResult {
  unit: Unit;
  kind: "quiz" | "explain";
  quiz?: QuizGrade;
  explanation?: ExplanationGrade;
  /** Wrong questions with their prompt, never with the right option. */
  wrong_questions: { n: number; prompt: string }[];
  module_before: ModuleProgress;
  module_after: ModuleProgress;
  unit_after: UnitProgress;
  new_achievements: EarnedAchievement[];
  snapshot: Snapshot;
}

/**
 * The shared domain layer ("LearnPack Core"). MCP tools and the HTTP API are thin adapters over it,
 * so both surfaces always agree. Every state change is evidence + a durable domain event + an
 * in-process hook (emittery) for live views.
 */
export class LearningCore {
  readonly events = new Emittery<CoreEvents>();
  private readonly programs = new Map<string, Program>();
  /** Where each step lives: package/step → the units that show it, across every loaded program. */
  private readonly holders = new Map<string, { program: Program; unit: Unit }[]>();
  /** Learners whose notes are in the search index already (loaded on their first search). */
  private readonly notesIndexed = new Set<string>();
  /** The programs loaded, in order: what reloading the content loads again. */
  private loaded: string[] = [];
  /** Each content version's question ids by position, kept across reloads: evidence on an old version still has them. */
  private readonly questionIds = new Map<string, string[]>();
  /** Where accepted content is written (the registry); without one, proposals can't be made. */
  private publisher: ContentPublisher | null = null;

  constructor(
    readonly store: Store,
    private content: ContentSource,
    private readonly clock: () => Date = () => new Date(),
    private readonly searchIndex: SearchIndex = new SqliteSearchIndex(),
    private readonly grader: ExplanationGrader = simulatedGrader,
  ) {}

  /** Re-hydration on start: content is rebuilt from files (and indexed), state comes from the database. */
  async load(programSlugs: string[]): Promise<void> {
    await this.loadPrograms(programSlugs, null);
  }

  /** Reads programs from the content source; with `piece`, only that piece's search documents are indexed again. */
  private async loadPrograms(programSlugs: string[], piece: string | null): Promise<void> {
    for (const slug of programSlugs) {
      const program = await this.content.loadProgram(slug);
      this.programs.set(slug, program);
      const docs = contentDocs(program);
      if (piece === null) this.searchIndex.put(docs);
      else {
        const steps = new Set(allUnits(program).filter((u) => pieceId(u) === piece).map((u) => `${u.ref.package}/${u.ref.step}`));
        this.searchIndex.put(docs.filter((d) => steps.has(`${d.package}/${d.step}`)));
      }
      if (!this.loaded.includes(slug)) this.loaded.push(slug);
      for (const unit of allUnits(program)) {
        const key = `${unit.ref.package}/${unit.ref.step}`;
        // Loading a program again replaces where its steps live; it never adds the same place twice.
        const others = (this.holders.get(key) ?? []).filter((h) => h.program.slug !== slug);
        this.holders.set(key, [...others, { program, unit }]);
        const ref = contentStamp(unit).content_ref;
        if (ref && unit.quiz.length && !this.questionIds.has(ref)) this.questionIds.set(ref, unit.quiz.map((q) => q.id ?? `q${q.n}`));
      }
    }
  }

  /** Where accepted content is written: the registry the content source reads. */
  attachPublisher(publisher: ContentPublisher): void {
    this.publisher = publisher;
  }

  /**
   * After a version is published: a fresh content source over what is published now, and the loaded programs read
   * again from it. With `piece`, only the programs that show that piece: the others show none of what changed,
   * so they stay as they are, with their content and search documents. Evidence keeps the version it was produced
   * on; nothing about it changes.
   */
  async reloadContent(piece?: string, rev?: string): Promise<void> {
    if (!this.publisher) throw new CoreError("no_content_publisher", "This core has no content repository to read published versions from.");
    // Programs not read again keep the commit they were read at (assumption): the piece isn't in them,
    // so their content is the same at both commits and evidence produced on them still resolves to it.
    this.content = this.publisher.source(rev);
    const shows = (slug: string) => {
      const program = this.programs.get(slug);
      return program !== undefined && allUnits(program).some((u) => pieceId(u) === piece);
    };
    const holding = piece ? this.loaded.filter(shows) : [];
    if (holding.length) await this.loadPrograms(holding, piece!);
    else await this.loadPrograms([...this.loaded], null);
  }

  program(slug: string): Program {
    const program = this.programs.get(slug);
    if (!program) throw new CoreError("unknown_program", `Program "${slug}" is not loaded.`, { loaded: [...this.programs.keys()] });
    return program;
  }

  unit(programSlug: string, unitSlug: string): Unit {
    const program = this.program(programSlug);
    const unit = findUnit(program, unitSlug);
    if (!unit) throw new CoreError("unknown_unit", `Unit "${unitSlug}" does not exist in "${programSlug}".`, { valid_units: allUnits(program).map((u) => u.slug) });
    return unit;
  }

  /** A package image's file, for the web to serve (null: no such image). */
  asset(pkg: string, version: string, name: string): string | null {
    return this.content.asset?.(pkg, version, name) ?? null;
  }

  learner(id: string): Learner {
    const learner = this.store.getLearner(id);
    if (!learner) throw new CoreError("unknown_learner", `Learner "${id}" does not exist.`);
    return learner;
  }

  tenant(id: string): Tenant {
    const tenant = this.store.getTenant(id);
    if (!tenant) throw new CoreError("unknown_tenant", `Tenant "${id}" does not exist.`);
    return tenant;
  }

  /** The tenants and their learners: who the demo can show, institution by institution. */
  tenants(): { tenant: Tenant; learners: Learner[] }[] {
    return this.store.tenants().map((tenant) => ({ tenant, learners: this.store.listAllLearners(tenant.id) }));
  }

  // Access -------------------------------------------------------------------------------------

  /**
   * The Delivery a learning request is in: the one active learner membership of this User (in their own tenant)
   * whose Delivery has the program as its root, or the one the request names. More than one, and the request has to
   * name it (ambiguous_delivery); none, and the learner isn't enrolled, with the reason in `details.reason`.
   */
  resolveDelivery(learnerId: string, programSlug: string, named?: string | null): Delivery {
    const learner = this.learner(learnerId);
    const memberships = this.store.memberships(learnerId).filter((m) => m.delivery.tenant_id === learner.tenant_id);
    const decision = pickDelivery(memberships, programSlug, this.clock().toISOString(), named);
    if ("delivery" in decision) return decision.delivery;
    if (decision.denied === "ambiguousDelivery") {
      throw new CoreError("ambiguous_delivery", `${learner.name} studies "${programSlug}" in more than one group; the request has to name which.`, {
        reason: decision.denied,
        deliveries: decision.deliveries.map((d) => ({ id: d.id, name: d.name })),
      });
    }
    throw new CoreError("not_enrolled", `${learner.name} is not enrolled in "${programSlug}".`, { reason: decision.denied });
  }

  // Sessions -----------------------------------------------------------------------------------

  /**
   * A session is in one tenant and one Delivery, resolved now and carried by the token. A learner in more than one
   * Delivery of the program names which (their institution's button knows it).
   */
  createSessionToken(learnerId: string, programSlug: string, unitSlug: string | null = null, deliveryId?: string | null): string {
    this.program(programSlug);
    const delivery = this.resolveDelivery(learnerId, programSlug, deliveryId);
    const token = "lp_" + randomBytes(9).toString("base64url");
    const expires = new Date(this.clock().getTime() + TOKEN_TTL_MS).toISOString();
    this.store.saveToken({
      token,
      learner_id: learnerId,
      program_slug: programSlug,
      unit_slug: unitSlug,
      tenant_id: delivery.tenant_id,
      delivery_id: delivery.id,
      expires_at: expires,
    });
    this.emit("session_token_created", learnerId, { program: programSlug, unit: unitSlug });
    return token;
  }

  /** Without a token the demo falls back to the seeded learner, and the adapter says so in a warning. */
  resolveSession(token?: string): SessionContext {
    if (token?.startsWith(STAFF_TOKEN_PREFIX)) {
      throw new CoreError("role_mismatch", "This is a staff session: it doesn't open a learner's tutor.", { reason: "roleMismatch", scope: "staff" });
    }
    if (!token) {
      const learner = this.learner(DEMO_LEARNER_ID);
      const program = this.primaryProgram(learner.id);
      const delivery = this.resolveDelivery(learner.id, program);
      return { learner, tenant: this.tenant(delivery.tenant_id), delivery, program_slug: program, focus_unit: null, via: "demo_default" };
    }
    const saved = this.store.getToken(token);
    if (!saved) throw new CoreError("invalid_session_token", "The session token does not exist. Ask the learner to press the tutor button on their institution's platform again.");
    if (saved.expires_at < this.clock().toISOString()) {
      throw new CoreError("expired_session_token", "The session token expired. Ask the learner to press the tutor button on their institution's platform again.");
    }
    // A token from before tenants carries no Delivery: it is resolved now, as any request without one.
    const delivery = this.resolveDelivery(saved.learner_id, saved.program_slug, saved.delivery_id);
    return {
      learner: this.learner(saved.learner_id),
      tenant: this.tenant(delivery.tenant_id),
      delivery,
      program_slug: saved.program_slug,
      focus_unit: saved.unit_slug,
      via: "token",
    };
  }

  // Reads --------------------------------------------------------------------------------------

  /** Every learning request reads through here, so every one resolves its Delivery: the one a session names, if any. */
  snapshot(learnerId: string, programSlug: string, delivery?: string | null): Snapshot {
    const learner = this.learner(learnerId);
    const program = this.program(programSlug);
    const resolved = this.resolveDelivery(learnerId, programSlug, delivery);
    const evidence = this.store.evidence(learnerId, programSlug);
    const progress = computeProgress(program, evidence);
    return {
      learner,
      program,
      delivery: resolved,
      choices: this.store.choices(learnerId, programSlug),
      progress,
      evidence,
      achievements: deriveAchievements(program, progress, evidence),
      next: nextSteps(program, progress, evidence, this.clock()),
    };
  }

  /** Every program loaded here that is the root of a Delivery the learner can study in now (an active membership). */
  programsOf(learnerId: string): string[] {
    const learner = this.learner(learnerId);
    const at = this.clock().toISOString();
    const roots = this.store
      .memberships(learnerId)
      .filter((m) => m.type === "learner" && m.delivery.tenant_id === learner.tenant_id && membershipDenial(m, at) === null)
      .map((m) => m.delivery.root_program);
    return [...new Set(roots)].filter((slug) => this.programs.has(slug));
  }

  // Policy -------------------------------------------------------------------------------------

  /** A declared point, by name or as declared: an unknown name is a bug in the caller, said as such. */
  policyPoint<T>(point: PolicyPoint<T> | string): PolicyPoint<T> {
    if (typeof point !== "string") return point;
    const declared = POLICY_POINTS.get(point);
    if (!declared) throw new CoreError("unknown_policy_point", `Policy point "${point}" is not declared.`, { declared: POLICY_POINTS.all().map((p) => p.name) });
    return declared as PolicyPoint<T>;
  }

  /** The concrete scopes of each layer for a learning request, from its Delivery down to the piece. */
  policyChain(request: PolicyRequest): PolicyChain {
    const delivery = this.resolveDelivery(request.learner, request.program, request.delivery);
    const unit = request.unit ? this.unit(request.program, request.unit) : null;
    return requestChain(delivery, this.program(request.program), unit);
  }

  /**
   * The value of a point for a learning request, with its trace: where it came from and which lock decided. The
   * caller keeps the trace with its decision. `asOf` answers with the value that held at that moment.
   */
  effectivePolicy<T>(point: PolicyPoint<T> | string, request: PolicyRequest, asOf = this.clock().toISOString()): EffectiveValue<T> {
    const declared = this.policyPoint(point);
    return resolvePolicy(declared, this.policyChain(request), this.store.policySettings(declared.name), asOf);
  }

  /**
   * Sets a value in one layer, from a date (now by default). Never overwrites: the new setting replaces the previous
   * one from its `effective_from`. Only in a layer the point declares, and a lock only on a lockable point.
   */
  setPolicy(point: PolicyPoint | string, s: Omit<PolicySetting, "id" | "point" | "effective_from" | "locked"> & { locked?: boolean; effective_from?: string }): PolicySetting {
    const declared = this.policyPoint(point);
    const setting = { point: declared.name, layer: s.layer, scope: s.scope, value: s.value, locked: s.locked ?? false, set_by: s.set_by, effective_from: s.effective_from ?? this.clock().toISOString() };
    const issue = settingIssue(declared, setting);
    if (issue) throw new CoreError("invalid_policy_setting", issue, { point: declared.name, layer: s.layer });
    const saved = this.store.addPolicySetting(setting);
    this.emit(setting.locked ? "policy_point_locked" : "policy_value_set", null, { point: saved.point, layer: saved.layer, scope: saved.scope, effective_from: saved.effective_from });
    return saved;
  }

  /**
   * A trace as the learner reads it: the core resolves the names (tenant, academy, the PieceKind in their
   * language, the group, the piece), the domain words them, and a card or a page only renders the result.
   */
  explainPolicy(trace: PolicyTrace, ctx: { tenant: string; language: string; pointLabel: string; pieceTitle?: string | null }): PolicyTraceDisplay {
    const scope = trace.scope;
    const kind = scope?.pieceKind ? this.store.pieceKinds(ctx.tenant).find((k) => k.key === scope.pieceKind) : undefined;
    return describeTrace(
      trace,
      {
        point: ctx.pointLabel,
        tenant: this.tenant(ctx.tenant).name,
        academy: scope?.kind === "academy" ? (this.store.academies(ctx.tenant).find((a) => a.id === scope.id)?.name ?? scope.id) : null,
        pieceKind: kind ? (ctx.language.startsWith("en") ? kind.name_en : kind.name_es) : (scope?.pieceKind ?? null),
        delivery: scope?.kind === "delivery" ? (this.store.getDelivery(scope.id)?.name ?? scope.id) : null,
        piece: scope?.kind === "piece" ? (ctx.pieceTitle ?? null) : null,
      },
      ctx.language,
    );
  }

  // Assistance ---------------------------------------------------------------------------------

  /** What any tutor may do on a piece for this learner (the TutoringBrief's AIPolicy), with its trace. The same for every tutor. */
  aiPolicy(request: PolicyRequest): AiPolicy {
    const learner = this.learner(request.learner);
    const delivery = this.resolveDelivery(request.learner, request.program, request.delivery);
    const unit = request.unit ? this.unit(request.program, request.unit) : null;
    const { value, trace } = this.effectivePolicy(ALLOWED_ASSISTANCE, { ...request, delivery: delivery.id });
    const origin = this.explainPolicy(trace, { tenant: delivery.tenant_id, language: learner.locale, pointLabel: aiPolicyLabel(learner.locale), pieceTitle: unit?.title });
    return { allowed: allowedKinds(value), trace, origin, language: learner.locale };
  }

  /**
   * A tutor asks before helping (RequestHelp). Access first: a learner who can't study here gets the access error,
   * never a policy answer. Then the piece's AIPolicy decides; revealed material also needs the piece's reveal
   * condition to hold for this learner now. Authorized or denied, the request is recorded with its trace and
   * announced. An authorization is not the help: the tutor writes it.
   */
  requestHelp(input: HelpRequestInput): HelpResult {
    const learner = this.learner(input.learner);
    const delivery = this.resolveDelivery(input.learner, input.program, input.delivery);
    const unit = this.unit(input.program, input.unit);
    if (!isAssistanceKind(input.kind)) {
      throw new CoreError("invalid_assistance_kind", `"${String(input.kind)}" is not an AssistanceKind.`, { valid_kinds: [...ASSISTANCE_KINDS] });
    }
    if ((input.question?.length ?? 0) > HELP_QUESTION_MAX_CHARS || (input.code?.length ?? 0) > HELP_CODE_MAX_CHARS) {
      throw new CoreError("invalid_help_request", `A help request carries at most ${HELP_QUESTION_MAX_CHARS} characters of question and ${HELP_CODE_MAX_CHARS} of code.`, {
        question_max_chars: HELP_QUESTION_MAX_CHARS,
        code_max_chars: HELP_CODE_MAX_CHARS,
      });
    }
    const policy = this.effectivePolicy(ALLOWED_ASSISTANCE, { learner: input.learner, program: input.program, unit: unit.slug, delivery: delivery.id });
    const gate = input.kind === "revealed_material" ? canRevealSolution(unit, this.store.evidence(input.learner, input.program)) : null;
    const decision = decideHelp(input.kind, policy, gate && { holds: gate.allowed, code: gate.allowed ? null : gate.code });
    const chain = requestChain(delivery, this.program(input.program), unit);
    const record = this.store.addHelpRequest({
      id: "help_" + randomBytes(6).toString("base64url"),
      user_id: input.learner,
      delivery_id: delivery.id,
      program_slug: input.program,
      unit_slug: unit.slug,
      piece: chain.piece!,
      content_ref: contentStamp(unit).content_ref ?? null,
      kind: input.kind,
      question: input.question?.trim() || null,
      code: input.code || null,
      channel: input.channel,
      tutor_kind: input.tutorKind,
      decision: decision.decision,
      reason: decision.decision === "denied" ? decision.reason : null,
      trace: decision.trace,
      created_at: this.clock().toISOString(),
    });
    const origin = this.explainPolicy(policy.trace, { tenant: delivery.tenant_id, language: learner.locale, pointLabel: aiPolicyLabel(learner.locale), pieceTitle: unit.title });
    const reveal = decision.trace.reveal ? describeReveal(decision.trace.reveal, learner.locale) : null;
    const rule = decision.decision === "denied" && decision.reason === "revealConditionNotMet" && reveal ? reveal.summary : origin.summary;
    this.emit(decision.decision === "authorized" ? "help_authorized" : "help_denied", input.learner, {
      unit: unit.slug,
      kind: input.kind,
      ...(decision.decision === "denied" ? { reason: decision.reason } : {}),
      layer: decision.trace.layer,
      locked: decision.trace.lock !== null,
      ...(decision.trace.reveal ? { reveal: decision.trace.reveal } : {}),
      rule,
      tutor_kind: input.tutorKind,
      channel: input.channel,
      help_request: record.id,
    });
    return { ...decision, help_request: record.id, unit, allowed: allowedKinds(policy.value), origin, reveal_condition: reveal, rule, language: learner.locale };
  }

  /**
   * The program "Hoy" and a tokenless chat start from, with a rule a learner could guess: an unfinished
   * program with a live cohort first (it has dates), otherwise the one they touched last. A program they study in
   * more than one Delivery only when there is no other: a request about it then asks which Delivery.
   */
  primaryProgram(learnerId: string): string {
    const programs = this.programsOf(learnerId);
    const snaps = programs.flatMap((slug) => this.snapshotIfUnambiguous(learnerId, slug) ?? []);
    if (programs.length === 0) throw new CoreError("not_enrolled", `${this.learner(learnerId).name} is not enrolled in any program.`);
    if (snaps.length === 0) return programs[0];
    const unfinished = snaps.filter((s) => s.progress.percent < 100);
    const cohort = unfinished.find((s) => s.program.cohort);
    if (cohort) return cohort.program.slug;
    const lastActivity = (s: Snapshot) => s.evidence.at(-1)?.created_at ?? "";
    return [...(unfinished.length ? unfinished : snaps)].sort((a, b) => lastActivity(b).localeCompare(lastActivity(a)))[0].program.slug;
  }

  /**
   * A program's snapshot, or null when the learner studies it in more than one Delivery: a view over all their
   * programs leaves that one out instead of failing, and a request about it has to name its Delivery.
   */
  snapshotIfUnambiguous(learnerId: string, programSlug: string): Snapshot | null {
    try {
      return this.snapshot(learnerId, programSlug);
    } catch (err) {
      if (err instanceof CoreError && err.code === "ambiguous_delivery") return null;
      throw err;
    }
  }

  // Writes -------------------------------------------------------------------------------------

  openUnit(learnerId: string, programSlug: string, unitSlug: string, source: EvidenceSource, delivery?: string | null): { unit: Unit; snapshot: Snapshot } {
    // Always open: prerequisites only show up as `recommended_before` in progress.
    const unit = this.unit(programSlug, unitSlug);
    const before = this.snapshot(learnerId, programSlug, delivery);
    this.store.addEvidence({ learner_id: learnerId, program_slug: programSlug, unit_slug: unitSlug, kind: "opened", source, ...contentStamp(unit) });
    this.emit("unit_opened", learnerId, { unit: unitSlug, module: unit.module, source });
    const after = this.snapshot(learnerId, programSlug, before.delivery.id);
    this.announceAchievements(learnerId, before, after);
    return { unit, snapshot: after };
  }

  /** A project is delivered as a link to the learner's work; a mentor reviews it, and that doesn't hold up progress. */
  deliverProject(learnerId: string, programSlug: string, unitSlug: string, url: string, source: EvidenceSource): { unit: Unit; snapshot: Snapshot } {
    const unit = this.unit(programSlug, unitSlug);
    if (unit.kind !== "project") throw new CoreError("not_a_project", `"${unit.title}" is not a project.`, { kind: unit.kind });
    const link = deliveryUrl(url);
    const before = this.snapshot(learnerId, programSlug);
    this.store.addEvidence({
      learner_id: learnerId,
      program_slug: programSlug,
      unit_slug: unitSlug,
      kind: "delivered",
      detail: { url: link, review: "pending" },
      source,
      ...contentStamp(unit),
    });
    this.emit("project_delivered", learnerId, { unit: unitSlug, url: link });
    return this.afterCompletion(learnerId, unit, before);
  }

  /** "Lo hice": the platform doesn't grade this practice yet, so the learner's word is what there is, and it says so. */
  reportPractice(learnerId: string, programSlug: string, unitSlug: string, source: EvidenceSource): { unit: Unit; snapshot: Snapshot } {
    const unit = this.unit(programSlug, unitSlug);
    if (unit.kind !== "practice") throw new CoreError("not_a_practice", `"${unit.title}" is checked another way (kind: ${unit.kind}).`, { kind: unit.kind });
    const before = this.snapshot(learnerId, programSlug);
    this.store.addEvidence({ learner_id: learnerId, program_slug: programSlug, unit_slug: unitSlug, kind: "self_reported", source, ...contentStamp(unit) });
    this.emit("practice_reported", learnerId, { unit: unitSlug });
    return this.afterCompletion(learnerId, unit, before);
  }

  /** The learner picks an option (their company) for every unit of the program that varies by it. */
  choose(learnerId: string, programSlug: string, set: string, option: string): Record<string, string> {
    this.snapshot(learnerId, programSlug);
    const options = new Set(allUnits(this.program(programSlug)).flatMap((u) => (u.variants?.set === set ? u.variants.options.map((o) => o.key) : [])));
    if (!options.size) throw new CoreError("unknown_choice", `Nothing in "${programSlug}" varies by "${set}".`);
    if (!options.has(option)) throw new CoreError("unknown_option", `"${option}" is not an option of "${set}".`, { valid_options: [...options].sort() });
    this.store.choose(learnerId, programSlug, set, option, this.clock().toISOString());
    this.emit("choice_made", learnerId, { program: programSlug, choice: set, value: option });
    return this.store.choices(learnerId, programSlug);
  }

  private afterCompletion(learnerId: string, unit: Unit, before: Snapshot): { unit: Unit; snapshot: Snapshot } {
    const after = this.snapshot(learnerId, before.program.slug, before.delivery.id);
    this.announceAchievements(learnerId, before, after);
    const moduleBefore = before.progress.modules.find((m) => m.slug === unit.module);
    const moduleAfter = after.progress.modules.find((m) => m.slug === unit.module);
    if (moduleBefore?.status !== "completed" && moduleAfter?.status === "completed") {
      this.emit("module_completed", learnerId, { module: moduleAfter.slug, title: moduleAfter.title });
    }
    return { unit, snapshot: after };
  }

  // Notes --------------------------------------------------------------------------------------

  /**
   * A note is the learner's. Written by the learner on their study page it's saved; proposed by the tutor it waits for the
   * learner to accept it (a click on the card, or on that page). The conversation never reaches the server.
   */
  addNote(learnerId: string, programSlug: string, input: { unit?: string | null; section?: string | null; text: string }, source: NoteSource, delivery?: string | null): Note {
    this.snapshot(learnerId, programSlug, delivery);
    const text = noteText(input.text);
    const unit = input.unit ? this.unit(programSlug, input.unit) : null;
    if (input.section && !unit?.sections.some((s) => s.id === input.section)) {
      throw new CoreError("unknown_section", `Section "${input.section}" is not in ${unit ? `"${unit.title}"` : "this program"}.`, {
        valid_sections: unit?.sections.map((s) => s.id) ?? [],
      });
    }
    const at = this.clock().toISOString();
    const note = this.store.addNote({
      id: "n_" + randomBytes(6).toString("base64url"),
      learner_id: learnerId,
      program_slug: programSlug,
      package: unit?.ref.package ?? null,
      step: unit?.ref.step ?? null,
      unit_slug: unit?.slug ?? null,
      section: input.section ?? null,
      text,
      source,
      status: source === "tutor" ? "proposed" : "saved",
      created_at: at,
      updated_at: at,
    });
    if (note.status === "saved") this.searchIndex.put([noteDoc(note)]);
    this.emit(note.status === "proposed" ? "note_proposed" : "note_saved", learnerId, { note: note.id, unit: note.unit_slug, section: note.section, source });
    return note;
  }

  /** The learner's answer to a proposal: keep it (maybe reworded) or let it go. Only once. */
  decideNote(learnerId: string, noteId: string, decision: "save" | "discard", text?: string): Note {
    const note = this.note(learnerId, noteId);
    if (note.status !== "proposed") throw new CoreError("note_already_decided", `This note was already ${note.status === "saved" ? "saved" : "discarded"}.`, { status: note.status });
    const status = decision === "save" ? "saved" : "discarded";
    this.store.updateNote(noteId, { status, text: decision === "save" && text !== undefined ? noteText(text) : undefined }, this.clock().toISOString());
    this.emit(status === "saved" ? "note_saved" : "note_discarded", learnerId, { note: noteId, unit: note.unit_slug, source: note.source });
    const decided = this.note(learnerId, noteId);
    if (decided.status === "saved") this.searchIndex.put([noteDoc(decided)]);
    return decided;
  }

  editNote(learnerId: string, noteId: string, text: string): Note {
    const note = this.note(learnerId, noteId);
    if (note.status !== "saved") throw new CoreError("note_not_saved", "Only a saved note can be edited; decide on the proposal first.");
    this.store.updateNote(noteId, { text: noteText(text) }, this.clock().toISOString());
    this.emit("note_edited", learnerId, { note: noteId, unit: note.unit_slug });
    const edited = this.note(learnerId, noteId);
    this.searchIndex.put([noteDoc(edited)]);
    return edited;
  }

  deleteNote(learnerId: string, noteId: string): void {
    const note = this.note(learnerId, noteId);
    this.store.deleteNote(noteId);
    this.searchIndex.drop(noteKey(noteId));
    this.emit("note_deleted", learnerId, { note: noteId, unit: note.unit_slug });
  }

  /** One of the learner's own notes: another learner's note is as unknown as a missing one. */
  note(learnerId: string, noteId: string): Note {
    const note = this.store.getNote(noteId);
    if (!note || note.learner_id !== learnerId) throw new CoreError("unknown_note", "Unknown note.");
    return note;
  }

  // Search -------------------------------------------------------------------------------------

  /**
   * What the learner can study that matches, section by section, and their own notes. Access is decided
   * here: a hit on content outside their programs never leaves the core. A step shared by two of their
   * programs is one result, placed in the main program, with `also_in`.
   */
  search(learnerId: string, query: string, opts: SearchOptions = {}): SearchResult[] {
    const mine = this.programsOf(learnerId);
    if (opts.program && !mine.includes(opts.program)) throw new CoreError("not_enrolled", `Not enrolled in "${opts.program}".`);
    const programs = opts.program ? [opts.program] : mine;
    if (!this.notesIndexed.has(learnerId)) {
      this.searchIndex.put(this.store.notes(learnerId, { status: "saved" }).map(noteDoc));
      this.notesIndexed.add(learnerId);
    }
    const primary = this.primaryProgram(learnerId);
    const limit = opts.limit ?? 20;
    const kinds: ("content" | "note")[] | undefined = opts.kind === "notes" ? ["note"] : opts.kind === "content" ? ["content"] : undefined;
    const hits = this.searchIndex.search(query, { learner: learnerId, limit: limit * 5, kinds });

    // A program studied in more than one Delivery has no single progress: its hits show without a status.
    const snapshots = new Map<string, Snapshot | null>();
    const snapshotOf = (slug: string): Snapshot | null => {
      if (!snapshots.has(slug)) snapshots.set(slug, this.snapshotIfUnambiguous(learnerId, slug));
      return snapshots.get(slug) ?? null;
    };
    const results: (SearchResult & { score: number })[] = [];
    for (const hit of hits) {
      const placeOrder = (slug: string) => (slug === primary ? 0 : slug === hit.program ? 1 : 2);
      const places = hit.step
        ? (this.holders.get(`${hit.package}/${hit.step}`) ?? [])
            .filter((p) => programs.includes(p.program.slug))
            .sort((a, b) => placeOrder(a.program.slug) - placeOrder(b.program.slug))
        : [];
      const home = places[0];
      const general = hit.kind === "note" && !hit.step && hit.program && programs.includes(hit.program) ? hit.program : null;
      const programSlug = home?.program.slug ?? general;
      if (!programSlug) continue; // Not in the learner's programs (or not in the one they filtered by).

      const program = this.program(programSlug);
      const unitProgress = home ? snapshotOf(programSlug)?.progress.modules.flatMap((m) => m.units).find((u) => u.slug === home.unit.slug) : undefined;
      const status = unitProgress?.status ?? null;
      if (opts.seen && hit.kind === "content") {
        const seen = status !== null && status !== "not_started";
        if ((opts.seen === "seen") !== seen) continue;
      }
      const module = home ? program.modules.find((m) => m.slug === home.unit.module) : undefined;
      const section = home?.unit.sections.find((x) => x.id === hit.section);
      const noteId = hit.kind === "note" ? hit.key.slice(noteKey("").length) : null;
      // Ties go to the main program and to what the learner is in the middle of (bm25: lower is better).
      const boost = (programSlug === primary ? 1.15 : 1) * (status === "in_progress" ? 1.1 : 1);
      results.push({
        kind: hit.kind,
        title: hit.kind === "note" ? "Your note" : (section?.title ?? home!.unit.title),
        snippet: hit.snippet,
        program: { slug: program.slug, title: program.title },
        module: module ? { slug: module.slug, title: module.title } : null,
        unit: home ? { slug: home.unit.slug, title: home.unit.title, kind: home.unit.kind } : null,
        section: section ? { id: section.id, title: section.title } : null,
        also_in: places.slice(1).map((p) => ({ slug: p.program.slug, title: p.program.title })),
        status,
        failed_attempts: unitProgress?.failed_attempts ?? 0,
        note: noteId ? { id: noteId, source: this.store.getNote(noteId)?.source ?? "web" } : null,
        score: hit.rank * boost,
      });
    }
    return results
      .sort((a, b) => a.score - b.score)
      .slice(0, limit)
      .map(({ score: _score, ...r }) => r);
  }

  /** The notes on a unit's content, wherever they were written (the same step may be in several programs). */
  notesOnUnit(learnerId: string, programSlug: string, unitSlug: string, status: NoteStatus = "saved"): Note[] {
    const unit = this.unit(programSlug, unitSlug);
    return this.store.notes(learnerId, { status, package: unit.ref.package, step: unit.ref.step });
  }

  /**
   * Opens an attempt on the unit's current version. `shownContentRef` is the version a surface already showed the
   * questions on (the web paints them before the attempt opens): when the piece has moved on since, no attempt opens,
   * since those answers would be graded against questions the learner never saw.
   */
  startCheck(learnerId: string, programSlug: string, unitSlug: string, delivery?: string | null, shownContentRef?: string | null): { attempt_id: string; unit: Unit } {
    const unit = this.unit(programSlug, unitSlug);
    this.resolveDelivery(learnerId, programSlug, delivery);
    if (unit.kind !== "quiz" && unit.kind !== "explain") {
      throw new CoreError("no_check", `"${unit.title}" has no check in the chat (kind: ${unit.kind}).`, { kind: unit.kind });
    }
    const stamp = contentStamp(unit);
    if (shownContentRef && stamp.content_ref && shownContentRef !== stamp.content_ref) {
      throw new CoreError("content_changed", "This check got a new version after its questions were shown: show the current ones and start again.", { shown: shownContentRef, current: stamp.content_ref });
    }
    const attemptId = "att_" + randomBytes(6).toString("hex");
    this.store.openAttempt({ id: attemptId, learner_id: learnerId, program_slug: programSlug, unit_slug: unitSlug }, stamp);
    this.emit("check_started", learnerId, { unit: unitSlug, attempt_id: attemptId });
    return { attempt_id: attemptId, unit };
  }

  submitCheck(attemptId: string, answers: Record<string, number | string>, source: EvidenceSource, delivery?: string | null): SubmitResult {
    const attempt = this.store.getAttempt(attemptId);
    if (!attempt) throw new CoreError("unknown_attempt", `Attempt "${attemptId}" does not exist. Start a new one with start_check.`);
    if (attempt.status !== "open") throw new CoreError("attempt_closed", `Attempt "${attemptId}" was already submitted. Start a new one with start_check.`);

    const { learner_id: learnerId, program_slug: programSlug } = attempt;
    const program = this.program(programSlug);
    const unit = this.unit(programSlug, attempt.unit_slug);
    // Evidence is judged against the version it was produced on: answers given to the old questions are never
    // graded with a version published while the attempt was open.
    const currentRef = contentStamp(unit).content_ref ?? null;
    if (attempt.content_ref && currentRef && attempt.content_ref !== currentRef) {
      this.store.closeAttempt(attemptId);
      throw new CoreError("content_changed", "This check got a new version while the attempt was open: start a new attempt with start_check.", { opened_on: attempt.content_ref, current: currentRef });
    }
    const before = this.snapshot(learnerId, programSlug, delivery);
    const byNumber = Object.fromEntries(Object.entries(answers).map(([k, v]) => [Number(k), v]));

    let quiz: QuizGrade | undefined;
    let explanation: ExplanationGrade | undefined;
    if (unit.kind === "quiz") {
      const chosen = Object.fromEntries(Object.entries(byNumber).map(([k, v]) => [k, Number(v)])) as Record<number, number>;
      quiz = gradeQuiz(unit.quiz, chosen, program.pass_ratio);
      if (quiz.unanswered.length > 0) {
        throw new CoreError("incomplete_answers", "Every question needs an answer before grading.", { unanswered: quiz.unanswered });
      }
      this.store.addEvidence({
        learner_id: learnerId,
        program_slug: programSlug,
        unit_slug: unit.slug,
        kind: "quiz_attempt",
        passed: quiz.passed,
        score: quiz.score,
        detail: { attempt_id: attemptId, correct: quiz.correct, total: quiz.total, wrong: quiz.wrong, answers: chosen },
        source,
        ...contentStamp(unit),
      });
      this.emit("check_graded", learnerId, { unit: unit.slug, passed: quiz.passed, correct: quiz.correct, total: quiz.total });
    } else {
      const texts = Object.fromEntries(Object.entries(byNumber).map(([k, v]) => [k, String(v)])) as Record<number, string>;
      const attempted = checkExplanations(unit.open, texts);
      if (!attempted.attempted) {
        throw new CoreError("explanation_incomplete", "Each open question needs a real answer in the learner's own words.", {
          missing: attempted.missing,
          too_short: attempted.too_short,
        });
      }
      // Corrected on the server in seconds, like Rigobot in 4Geeks: it counts only when it passes.
      explanation = this.grader.grade(unit.open, texts);
      this.store.addEvidence({
        learner_id: learnerId,
        program_slug: programSlug,
        unit_slug: unit.slug,
        kind: "explanation",
        passed: explanation.passed,
        detail: { attempt_id: attemptId, answers: texts, feedback: explanation.prompts, grader: "simulated" },
        source,
        ...contentStamp(unit),
      });
      this.emit("check_graded", learnerId, { unit: unit.slug, kind: "explain", passed: explanation.passed });
    }
    this.store.closeAttempt(attemptId);

    const after = this.snapshot(learnerId, programSlug, before.delivery.id);
    const newAchievements = this.announceAchievements(learnerId, before, after);

    const moduleBefore = before.progress.modules.find((m) => m.slug === unit.module) as ModuleProgress;
    const moduleAfter = after.progress.modules.find((m) => m.slug === unit.module) as ModuleProgress;
    if (moduleBefore.status !== "completed" && moduleAfter.status === "completed") {
      this.emit("module_completed", learnerId, { module: moduleAfter.slug, title: moduleAfter.title });
    }

    return {
      unit,
      kind: unit.kind as "quiz" | "explain",
      quiz,
      explanation,
      wrong_questions: (quiz?.wrong ?? []).map((n) => ({ n, prompt: unit.quiz.find((q) => q.n === n)?.prompt ?? "" })),
      module_before: moduleBefore,
      module_after: moduleAfter,
      unit_after: moduleAfter.units.find((u) => u.slug === unit.slug) as UnitProgress,
      new_achievements: newAchievements,
      snapshot: after,
    };
  }

  /**
   * Shows a piece's solution to the learner once its reveal condition holds. Through an AI tutor (`tutor`, its kind
   * from the credential) it is also help of kind `revealed_material`, so it goes through RequestHelp first: the
   * piece's AIPolicy must allow it, and the decision is recorded with its trace like any help request. A
   * policy denial is a `help_denied` with that request; when the policy lets it through, the reveal condition's
   * own gate answers as always. The learner revealing it themselves (no tutor) only needs the condition.
   */
  revealSolution(
    learnerId: string,
    programSlug: string,
    unitSlug: string,
    source: EvidenceSource = "mcp",
    delivery?: string | null,
    tutor?: RevealTutor | null,
  ): RevealResult {
    const unit = this.unit(programSlug, unitSlug);
    const resolved = this.resolveDelivery(learnerId, programSlug, delivery);
    const help = tutor
      ? this.requestHelp({ learner: learnerId, program: programSlug, unit: unitSlug, delivery: resolved.id, kind: "revealed_material", channel: tutor.channel, tutorKind: tutor.tutorKind })
      : null;
    if (help?.decision === "denied" && help.reason === "notAllowedByPolicy") {
      return { allowed: false, code: "help_denied", reason: helpExplanation(help, help.rule, help.language), unit, help };
    }
    const decision = canRevealSolution(unit, this.store.evidence(learnerId, programSlug));
    if (decision.allowed) {
      this.store.addEvidence({ learner_id: learnerId, program_slug: programSlug, unit_slug: unitSlug, kind: "solution_revealed", source, ...contentStamp(unit) });
      this.emit("solution_revealed", learnerId, { unit: unitSlug });
    } else {
      this.emit("solution_denied", learnerId, { unit: unitSlug, code: decision.code });
    }
    return { ...decision, unit, help };
  }

  /** Asks to count a unit as done without showing it. Opening a unit never needs this. */
  requestSkip(learnerId: string, programSlug: string, unitSlug: string, reason: string, source: EvidenceSource = "mcp", delivery?: string | null): GateDecision & { unit: Unit } {
    const unit = this.unit(programSlug, unitSlug);
    this.resolveDelivery(learnerId, programSlug, delivery);
    const decision = canSkip(unit);
    if (decision.allowed) {
      this.store.addEvidence({ learner_id: learnerId, program_slug: programSlug, unit_slug: unitSlug, kind: "skip", detail: { reason }, source, ...contentStamp(unit) });
      this.emit("unit_skipped", learnerId, { unit: unitSlug, reason });
    } else {
      this.emit("mentor_attention_requested", learnerId, { unit: unitSlug, request: "skip", reason, code: decision.code });
    }
    return { ...decision, unit };
  }

  /** What the LearnPack IDE telemetry webhook would report for a code exercise. */
  recordIdeResult(learnerId: string, programSlug: string, unitSlug: string, passed: boolean): Snapshot {
    const unit = this.unit(programSlug, unitSlug);
    if (unit.kind !== "ide") throw new CoreError("not_an_ide_unit", `"${unit.title}" is not an IDE exercise.`);
    const delivery = this.resolveDelivery(learnerId, programSlug);
    this.store.addEvidence({
      learner_id: learnerId,
      program_slug: programSlug,
      unit_slug: unitSlug,
      kind: "ide_result",
      passed,
      score: passed ? 1 : 0,
      detail: { telemetry: "learnpack_ide", tests: passed ? "passing" : "failing" },
      source: "ide",
      ...contentStamp(unit),
    });
    this.emit("ide_tests_reported", learnerId, { unit: unitSlug, passed });
    return this.snapshot(learnerId, programSlug, delivery.id);
  }

  // Staff (Organization) -----------------------------------------------------------------------

  /**
   * A staff session: one User acting with one of their roles (a RoleAssignment of their tenant), never the union of
   * them. Its token starts with `lps_`, and a learner's tutor refuses it.
   */
  createStaffSession(userId: string, role: StaffRole): string {
    const user = this.learner(userId);
    if (!isStaffRole(role)) throw new CoreError("unknown_role", `"${String(role)}" is not a staff role.`);
    const assignment = this.store.roleAssignments(userId).find((a) => a.role === role && a.tenant_id === user.tenant_id);
    if (!assignment) throw new CoreError("role_mismatch", `${user.name} has no ${role} role.`, { reason: "roleMismatch", roles: this.store.roleAssignments(userId).map((a) => a.role) });
    const token = STAFF_TOKEN_PREFIX + randomBytes(9).toString("base64url");
    this.store.saveStaffSession({
      token,
      user_id: userId,
      tenant_id: user.tenant_id,
      academy_id: assignment.academy_id,
      role,
      expires_at: new Date(this.clock().getTime() + STAFF_TOKEN_TTL_MS).toISOString(),
    });
    this.emit("staff_session_created", null, { tenant_id: user.tenant_id, user: userId, role, academy: assignment.academy_id });
    return token;
  }

  /** A staff session in force. A learner's token is refused: it is the other scope (roleMismatch). */
  resolveStaffSession(token: string): StaffContext {
    if (!token?.startsWith(STAFF_TOKEN_PREFIX)) {
      throw new CoreError("role_mismatch", "This is not a staff session: the studio needs one (a learner's session opens only their tutor).", { reason: "roleMismatch", scope: "learner" });
    }
    const saved = this.store.getStaffSession(token);
    if (!saved) throw new CoreError("invalid_session_token", "The staff session does not exist. Open a new one from the studio.");
    if (saved.expires_at < this.clock().toISOString()) throw new CoreError("expired_session_token", "The staff session expired. Open a new one from the studio.");
    return {
      session: token,
      user: this.learner(saved.user_id),
      tenant: this.tenant(saved.tenant_id),
      academy: saved.academy_id,
      role: saved.role,
      permissions: roleAllowsAll(saved.role),
    };
  }

  /** A permission of the session's role, or a denial that names it. */
  private requirePermission(ctx: StaffContext, permission: Permission): void {
    if (!roleAllows(ctx.role, permission)) {
      throw new CoreError("permission_denied", `Acting as ${ctx.role}, ${ctx.user.name} can't do this: it needs ${permission}.`, { permission, role: ctx.role });
    }
  }

  /**
   * The scope of the session's RoleAssignment: a role given in an academy acts only on that academy's pieces and
   * delegations; outside it the request is denied with roleMismatch (organization.md). A tenant-wide role reaches all.
   */
  private requireScope(ctx: StaffContext, academy: string | null): void {
    if (ctx.academy !== null && ctx.academy !== academy) {
      throw new CoreError("role_mismatch", `${ctx.user.name}'s ${ctx.role} role is for another academy of ${ctx.tenant.name}.`, { reason: "roleMismatch", academy, role_academy: ctx.academy });
    }
  }

  /** CreateServiceGrant: a person with `manageServiceGrants` lets one of the tenant's autonomous agents act. */
  createServiceGrant(session: string, input: { holder: string; permissions: Permission[]; expires_at?: string }): ServiceGrant {
    const ctx = this.resolveStaffSession(session);
    this.requirePermission(ctx, "manageServiceGrants");
    if (!input.holder.startsWith("agent:")) throw new CoreError("invalid_service_grant", "A ServiceGrant is held by a LearnPack agent (agent:<name>).");
    const now = this.clock();
    const grant = this.store.addServiceGrant({
      id: "sg_" + randomBytes(6).toString("base64url"),
      tenant_id: ctx.tenant.id,
      holder: input.holder,
      permissions: [...new Set(input.permissions)],
      created_by: ctx.user.id,
      created_at: now.toISOString(),
      expires_at: input.expires_at ?? new Date(now.getTime() + 365 * 86_400_000).toISOString(),
    });
    this.emit("service_grant_created", null, { tenant_id: ctx.tenant.id, service_grant: grant.id, holder: grant.holder, permissions: grant.permissions, created_by: ctx.user.id });
    return grant;
  }

  // Content: proposals, acceptance, delegations ------------------------------------------------

  /** The loaded programs a tenant gives in one of its Deliveries. */
  private tenantPrograms(tenantId: string): Program[] {
    const roots = new Set(this.store.deliveries(tenantId).map((d) => d.root_program));
    return [...roots].flatMap((slug) => this.programs.get(slug) ?? []);
  }

  /**
   * A unit of a program the staff session's tenant gives, within the scope of the session's role, or the error a
   * request about anything else gets. With where the piece sits for its governance points.
   */
  private tenantUnit(ctx: StaffContext, programSlug: string, unitSlug: string): { program: Program; unit: Unit; at: PieceUnit } {
    if (!this.tenantPrograms(ctx.tenant.id).some((p) => p.slug === programSlug)) {
      throw new CoreError("unknown_program", `${ctx.tenant.name} gives no program "${programSlug}".`, { programs: this.tenantPrograms(ctx.tenant.id).map((p) => p.slug) });
    }
    const program = this.program(programSlug);
    const unit = this.unit(programSlug, unitSlug);
    const at = this.pieceUnit(ctx.tenant.id, program, unit);
    this.requireScope(ctx, at.academy);
    return { program, unit, at };
  }

  /**
   * Where the piece sits for its governance points: the academy of the tenant's Delivery that gives it, its
   * kind and its id. The POC has no owning academy on pieces (assumption: the Delivery's academy stands in).
   */
  private pieceUnit(tenantId: string, program: Program, unit: Unit): PieceUnit {
    const delivery = this.store.deliveries(tenantId).find((d) => d.root_program === program.slug);
    return { academy: delivery?.academy_id ?? this.store.academies(tenantId)[0]?.id ?? null, kinds: unit.source ? [unit.source.activity_kind] : [], piece: pieceId(unit) };
  }

  /** A governance point's value for a piece, with its trace: walked by the piece's unit, never a learner's path. */
  private governancePolicy<T>(point: PolicyPoint<T>, tenantId: string, at: PieceUnit): EffectiveValue<T> {
    return resolvePolicy(point, unitChain(tenantId, at.academy, at.kinds, at.piece), this.store.policySettings(point.name), this.clock().toISOString());
  }

  /** Every content proposal changes the content of one tenant only: a piece another tenant gives must be copied first. */
  private assertPieceOf(tenantId: string, unit: Unit): void {
    const piece = pieceId(unit);
    const others = this.store
      .tenants()
      .filter((t) => t.id !== tenantId && this.tenantPrograms(t.id).some((p) => allUnits(p).some((u) => pieceId(u) === piece)))
      .map((t) => t.name);
    if (others.length) {
      throw new CoreError("piece_shared_across_tenants", `${others.join(", ")} also gives this piece: a change here would change theirs. Copy it first (a new piece with its provenance).`, {
        piece,
        tenants: others,
      });
    }
  }

  /** The commit author for a person or an agent of a tenant: never an importer's address (ensure.ts keeps such commits). */
  private author(tenantId: string, who: { user: Learner } | { agent: string }): ContentAuthor {
    if ("user" in who) return { name: who.user.name, email: `${who.user.id}@${tenantId}.staff.learnpack.local` };
    const name = who.agent.replace(/^agent:/, "").replace(/@.*$/, "");
    return { name: `${name} (${this.tenant(tenantId).name})`, email: `${name}@${tenantId}.agents.learnpack.local` };
  }

  /** A question's state in one language, as a proposal reads it. */
  private questionStates(unit: Unit, language: string): QuizQuestionState[] {
    const shown = language === unit.source_language ? unit.quiz : unit.translations[language]?.quiz?.map((t, i) => ({ ...unit.quiz[i], prompt: t.prompt, options: t.options }));
    if (!shown) {
      throw new CoreError("unknown_language", `"${unit.title}" has no questions in "${language}".`, {
        languages: [unit.source_language, ...Object.keys(unit.translations).filter((l) => unit.translations[l].quiz)],
      });
    }
    return shown.map((q) => ({ id: q.id ?? `q${q.n}`, prompt: q.prompt, options: q.options, accepted: [...q.correct] }));
  }

  /**
   * SubmitProposal: a change to a quiz's questions in one language, by a person or by their agent (the person
   * of the session is who proposes). It is kept apart (a branch) as a draft until its proposer sends it: nothing
   * reaches a learner without an Acceptance. The platform computes the minimum class from the diff.
   */
  submitProposal(input: ProposalInput): ProposalView {
    const ctx = this.resolveStaffSession(input.session);
    const { program, unit } = this.tenantUnit(ctx, input.program, input.unit);
    this.assertPieceOf(ctx.tenant.id, unit);
    if (unit.kind !== "quiz" || !unit.source) throw new CoreError("unsupported_change", "The POC proposes changes to a quiz's questions only (prompt, options and key, per language).", { kind: unit.kind });
    if (!this.publisher) throw new CoreError("no_content_publisher", "This core has no content repository to keep proposals in.");
    if (!isChangeCause(input.cause)) throw new CoreError("invalid_change_cause", `"${String(input.cause)}" is not a ChangeCause.`, { valid: [...CHANGE_CAUSES] });
    if (input.suggested_class != null && !isChangeClass(input.suggested_class)) {
      throw new CoreError("invalid_change_class", `"${String(input.suggested_class)}" is not a ChangeClass.`, { valid: [...CHANGE_CLASSES] });
    }
    const rationale = input.rationale?.trim() ?? "";
    if (!rationale || rationale.length > PROPOSAL_RATIONALE_MAX_CHARS) {
      throw new CoreError("invalid_rationale", `A proposal says why, in at most ${PROPOSAL_RATIONALE_MAX_CHARS} characters.`);
    }

    const before = this.questionStates(unit, input.language);
    const after: QuizQuestionState[] = [];
    for (const change of input.questions ?? []) {
      const was = before.find((q) => q.id === change.id);
      if (!was) throw new CoreError("unknown_question", `"${unit.title}" has no question "${change.id}".`, { questions: before.map((q) => q.id) });
      after.push({ id: was.id, prompt: change.prompt ?? was.prompt, options: change.options ?? was.options, accepted: change.accepted ?? was.accepted });
    }
    const diff: QuizDiff = { kind: "quiz", language: input.language, before: before.filter((q) => after.some((a) => a.id === q.id)), after };
    if (diffIsEmpty(diff)) throw new CoreError("empty_change", "The proposal changes nothing.");
    const minimum = computedMinimumClass(diff);
    const suggested = input.suggested_class ?? minimum;
    if (minimum === "requirement_change" || suggested === "requirement_change") {
      // A change to what is required is a major: it enters only where its owner adopts it (content.md, Version).
      // The POC publishes minors only, so it is refused here rather than published as one.
      throw new CoreError("major_not_supported", "This change alters what is required (requirement_change): that is a major version, which the POC can't publish yet. Change only texts or keys, keeping the same questions and options.", {
        computed_minimum_class: minimum,
        suggested_class: suggested,
      });
    }

    const id = "prop_" + randomBytes(6).toString("base64url");
    const piece = pieceId(unit);
    const agent = input.agent ?? null;
    const at = this.clock().toISOString();
    const staged = this.writing(() =>
      this.publisher!.stage({
        proposal: id,
        edit: {
          package: unit.source!.package,
          activity: unit.source!.activity,
          language: input.language,
          questions: after.filter((a) => before.some((b) => b.id === a.id && (b.prompt !== a.prompt || b.options.join("\0") !== a.options.join("\0")))).map(({ id, prompt, options }) => ({ id, prompt, options })),
          keys: after.filter((a) => before.some((b) => b.id === a.id && sortedNumbers(b.accepted).join() !== sortedNumbers(a.accepted).join())).map(({ id, accepted }) => ({ id, accepted })),
        },
        author: this.author(ctx.tenant.id, { user: ctx.user }),
        message: `[Proposal] ${piece}: ${firstLine(rationale)}\n\nproposal: ${id}\ncause: ${input.cause}\nsuggested class: ${suggested}\nproposed by: ${ctx.user.id}${agent ? ` (agent ${agent})` : ""}`,
        date: at,
      }),
    );
    const record = this.store.addProposal({
      id,
      tenant_id: ctx.tenant.id,
      piece,
      program_slug: program.slug,
      unit_slug: unit.slug,
      base_content_ref: contentStamp(unit).content_ref ?? null,
      base_rev: staged.base_rev,
      branch: staged.branch,
      branch_rev: staged.rev,
      diff,
      cause: input.cause,
      rationale,
      suggested_class: suggested,
      minimum_class: minimum,
      confirmed_class: null,
      status: "draft",
      proposer_actor: agent ? `agent:${agent}` : ctx.user.id,
      actor_kind: agent ? "agent" : "user",
      proposer_user: ctx.user.id,
      co_proposers: [],
      generator_agent: agent,
      impact: null,
      impact_trace: null,
      shadow: null,
      decided_by: null,
      decision_note: null,
      created_at: at,
      submitted_at: null,
      decided_at: null,
    });
    this.emit("proposal_drafted", null, {
      tenant_id: ctx.tenant.id,
      proposal: id,
      piece,
      program: program.slug,
      unit: unit.slug,
      cause: input.cause,
      suggested_class: suggested,
      computed_minimum_class: minimum,
      proposer: ctx.user.id,
      actor_kind: record.actor_kind,
    });
    return this.proposalView(record, roleAllows(ctx.role, "viewReservedMaterial"), staged.warnings);
  }

  /** One of the session tenant's proposals; another tenant's is as unknown as a missing one. */
  private tenantProposal(tenantId: string, proposalId: string): ProposalRecord {
    const p = this.store.getProposal(proposalId);
    if (!p || p.tenant_id !== tenantId) throw new CoreError("unknown_proposal", "Unknown proposal.");
    return p;
  }

  /**
   * Who sees a proposal: anyone of the staff in its scope once it is sent; while it is a draft, only whoever proposed
   * it (or edited it since). A draft is the proposer's work in progress, and nobody else can act on it.
   */
  private seesProposal(ctx: StaffContext, p: ProposalRecord): boolean {
    return p.status !== "draft" || isProposer(this.forAcceptance(p), ctx.user.id);
  }

  /** A proposal this session may see; someone else's draft is unknown to it, as if it didn't exist. */
  private visibleProposal(ctx: StaffContext, proposalId: string): ProposalRecord {
    const p = this.tenantProposal(ctx.tenant.id, proposalId);
    if (!this.seesProposal(ctx, p)) throw new CoreError("unknown_proposal", "Unknown proposal.");
    return p;
  }

  /** Whoever proposed it (or edited it since): the only ones who send it or withdraw it. */
  private assertProposer(ctx: StaffContext, p: ProposalRecord): void {
    if (!isProposer(this.forAcceptance(p), ctx.user.id)) {
      throw new CoreError("not_the_proposer", "Only whoever proposed it can do this.", { proposer: p.proposer_user });
    }
  }

  /**
   * The proposer sends it for acceptance (draft → submitted). Assessment measures its impact; the people who
   * may accept it are told (ProposalReadyForAcceptance: no diff, no impact, no reserved material). An active
   * delegation covering it lets the tenant's reviewer agent accept it now; one in shadow only records that it would
   * have.
   */
  async submitForAcceptance(session: string, proposalId: string): Promise<SubmittedProposal> {
    const ctx = this.resolveStaffSession(session);
    const p = this.tenantProposal(ctx.tenant.id, proposalId);
    this.assertProposer(ctx, p);
    if (p.status !== "draft") throw new CoreError("proposal_not_draft", `This proposal is ${p.status}: only a draft is sent for acceptance.`, { status: p.status });
    const { program, unit, at } = this.tenantUnit(ctx, p.program_slug, p.unit_slug);
    const impact = this.measure(ctx.tenant.id, program, unit, p);
    this.store.updateProposal(p.id, { status: "submitted", impact: impact.report, impact_trace: impact.trace, submitted_at: this.clock().toISOString() });

    // Who must accept: the same rule the queue shows (acceptanceRoute).
    const route = this.acceptanceRoute(ctx.tenant.id, p, at);
    this.emit("proposal_ready_for_acceptance", null, {
      tenant_id: ctx.tenant.id,
      proposal: p.id,
      piece: p.piece,
      academy: at.academy,
      acceptors: route.acceptors,
      suggested_class: p.suggested_class,
      computed_minimum_class: p.minimum_class,
      findings: false,
    });

    const { cls, delegations, grant } = route;
    const canSee = roleAllows(ctx.role, "viewReservedMaterial");
    if (route.active && grant) {
      try {
        // No ChangeNote: it is the acceptor's text for learners, and an agent writes none (never the rationale).
        const accepted = await this.acceptProposal({ service_grant: grant.id, holder: grant.holder }, p.id);
        return { proposal: this.proposalView(this.tenantProposal(ctx.tenant.id, accepted.id), canSee), route: "accepted", error: null, reason: null };
      } catch (err) {
        // Whatever went wrong, the proposal is submitted and a person decides; a refusal is already recorded.
        if (!(err instanceof CoreError)) console.error(`[content] the reviewer agent couldn't accept ${p.id}:`, err);
        const reason = err instanceof CoreError && typeof err.details.reason === "string" ? err.details.reason : null;
        return { proposal: this.proposalView(this.tenantProposal(ctx.tenant.id, p.id), canSee), route: "person", error: err instanceof CoreError ? err.code : "internal_error", reason };
      }
    }
    const shadow = route.shadow;
    if (shadow && grant) {
      const decision = decideAcceptance({
        proposal: { ...this.forAcceptance(p), status: "submitted" },
        acceptor: { kind: "agent", agent: grant.holder, service_grant: grant.id },
        confirmedClass: cls,
        distinctAcceptor: this.governancePolicy(DISTINCT_ACCEPTOR, ctx.tenant.id, at),
        agentAcceptanceBlocked: this.governancePolicy(AGENT_ACCEPTANCE_BLOCKED, ctx.tenant.id, at),
        delegations: delegations.map((d) => (d.id === shadow.id ? { ...d, mode: "active" as const } : d)),
      });
      this.store.updateProposal(p.id, { shadow: { delegation: shadow.id, would_accept: decision.decision === "accepted", trace: { ...decision.trace, delegation: { id: shadow.id, name: shadow.name, mode: "shadow" } } } });
      return { proposal: this.proposalView(this.tenantProposal(ctx.tenant.id, p.id), canSee), route: "shadow", error: null, reason: null };
    }
    return { proposal: this.proposalView(this.tenantProposal(ctx.tenant.id, p.id), canSee), route: "person", error: null, reason: null };
  }

  /** The tenant's reviewer agent: a ServiceGrant in force that carries `acceptProposal`. */
  private reviewerGrant(tenantId: string): ServiceGrant | null {
    const now = this.clock().toISOString();
    return this.store.serviceGrants(tenantId).find((g) => g.permissions.includes("acceptProposal") && g.expires_at > now) ?? null;
  }

  /** Every agent the tenant ever let accept (in force or not): who a past acceptance or refusal names as its reviewer. */
  private reviewerAgents(tenantId: string): Set<string> {
    return new Set(this.store.serviceGrants(tenantId).filter((g) => g.permissions.includes("acceptProposal")).map((g) => g.holder));
  }

  /**
   * Who accepts a proposal, one rule for sending it and for the queue: the people with `acceptProposal` in the
   * piece's scope, never whoever proposed while `content.distinctAcceptor` holds; and the tenant's reviewer agent
   * when an active delegation covers the change (or one in shadow, which only records what it would have done).
   */
  private acceptanceRoute(tenantId: string, p: ProposalRecord, at: PieceUnit) {
    const distinct = this.governancePolicy(DISTINCT_ACCEPTOR, tenantId, at);
    const proposers = new Set([p.proposer_user, ...p.co_proposers]);
    const acceptors = [
      ...new Set(
        this.store
          .tenantRoles(tenantId)
          .filter((r) => roleAllows(r.role, "acceptProposal") && (r.academy_id === null || r.academy_id === at.academy))
          .map((r) => r.user_id)
          .filter((u) => !(distinct.value !== false && proposers.has(u))),
      ),
    ];
    const cls = maxClass(p.suggested_class, p.minimum_class);
    const delegations = this.store.delegations(tenantId).filter((d) => delegationReaches(d, at));
    const grant = this.reviewerGrant(tenantId);
    const active = grant ? activeDelegation(delegations, cls, p.cause) : null;
    const shadow = grant && !active ? shadowDelegation(delegations, cls, p.cause) : null;
    return { acceptors, distinct, cls, delegations, grant, active, shadow };
  }

  /** Where a proposal's piece sits for its governance points, or null when its program or unit isn't loaded. */
  private proposalAt(tenantId: string, p: ProposalRecord): PieceUnit | null {
    const program = this.programs.get(p.program_slug);
    const unit = program && findUnit(program, p.unit_slug);
    return program && unit ? this.pieceUnit(tenantId, program, unit) : null;
  }

  /**
   * The studio's queue: the session tenant's proposals within the scope of its role, newest first. Each one with its
   * dates, who decided and why, the refusals recorded, who accepts it (the same rule as sending it), and what this
   * viewer may do with it, from a dry run of the acceptance decision (nothing is stored). Keys only for a role with
   * `viewReservedMaterial`.
   */
  proposalQueue(session: string): ProposalQueueEntry[] {
    const ctx = this.resolveStaffSession(session);
    return this.store.proposals(ctx.tenant.id).flatMap((p) => {
      if (!this.seesProposal(ctx, p)) return [];
      const at = this.proposalAt(ctx.tenant.id, p);
      if (ctx.academy !== null && at?.academy !== ctx.academy) return [];
      return [this.queueEntry(ctx, p, at)];
    });
  }

  /** One proposal of the queue, as `proposalQueue` gives it. */
  proposalDetail(session: string, proposalId: string): ProposalQueueEntry {
    const ctx = this.resolveStaffSession(session);
    const p = this.visibleProposal(ctx, proposalId);
    const at = this.proposalAt(ctx.tenant.id, p);
    this.requireScope(ctx, at?.academy ?? null);
    return this.queueEntry(ctx, p, at);
  }

  /**
   * The acceptance rules of the session's tenant, as the studio shows them: whether another person must accept
   * (`content.distinctAcceptor`, with where it comes from), whether agents are blocked, its delegations and its
   * reviewer agent. Resolved at the academy of the session's role (the tenant's, for a tenant-wide role).
   */
  acceptanceRules(session: string): AcceptanceRules {
    const ctx = this.resolveStaffSession(session);
    const at: PieceUnit = { academy: ctx.academy, kinds: [], piece: "" };
    const language = ctx.user.locale;
    const shown = <T>(point: PolicyPoint<T>, label: string) => {
      const { value, trace } = this.governancePolicy(point, ctx.tenant.id, at);
      return { value: value !== false, trace, origin: this.explainPolicy(trace, { tenant: ctx.tenant.id, language, pointLabel: label }) };
    };
    const grant = this.reviewerGrant(ctx.tenant.id);
    const blocked = shown(AGENT_ACCEPTANCE_BLOCKED, governanceLabel("agentAcceptanceBlocked", language));
    const delegations = this.store.delegations(ctx.tenant.id).filter((d) => ctx.academy === null || d.scope.kind !== "academy" || d.scope.id === ctx.academy);
    // The same conditions as an agent's acceptance: a reviewer agent, no restriction, an active delegation.
    const agentAccepts = grant && !blocked.value ? delegations.filter((d) => d.mode === "active") : [];
    return {
      tenant: { id: ctx.tenant.id, name: ctx.tenant.name },
      distinct_acceptor: shown(DISTINCT_ACCEPTOR, governanceLabel("distinctAcceptor", language)),
      agent_acceptance_blocked: blocked,
      delegations: delegations.map((d) => ({ id: d.id, name: d.name, mode: d.mode, scope: d.scope, classes: d.classes, causes: d.causes })),
      reviewer_agent: grant?.holder ?? null,
      agent_accepts: agentAccepts.map((d) => ({ delegation: { id: d.id, name: d.name }, classes: d.classes, causes: d.causes })),
    };
  }

  /** The staff of every tenant with their roles: who the studio can act as (demo identity). */
  staffDirectory(): StaffDirectoryEntry[] {
    return this.store.tenants().flatMap((tenant) => {
      const academies = new Map(this.store.academies(tenant.id).map((a) => [a.id, a.name]));
      const people = new Map<string, StaffDirectoryEntry["people"][number]>();
      for (const r of this.store.tenantRoles(tenant.id)) {
        const person = people.get(r.user_id) ?? { user: r.user_id, name: this.store.getLearner(r.user_id)?.name ?? r.user_id, roles: [] };
        person.roles.push({ role: r.role, academy: r.academy_id ? { id: r.academy_id, name: academies.get(r.academy_id) ?? r.academy_id } : null });
        people.set(r.user_id, person);
      }
      // Authors first (who makes the content), then the admins; by name within each.
      const rank = (p: StaffDirectoryEntry["people"][number]) => Math.min(...p.roles.map((r) => STAFF_ROLES.indexOf(r.role)));
      const sorted = [...people.values()].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
      return sorted.length ? [{ tenant: { id: tenant.id, name: tenant.name }, people: sorted }] : [];
    });
  }

  /**
   * The studio's live feed for a staff session: the content events of its tenant and its staff-side agent
   * calls, never a learner's. A role given in an academy sees only what concerns that academy's pieces and
   * delegations, like everything else it reads (content.md §8); what can't be placed is withheld from it, and what
   * names no piece (a tenant-wide delegation, a grant) is the tenant's. `active()` stops being true once the session
   * expires or is gone, like every request of it would be refused.
   */
  studioFeed(session: string, replay = 15): StudioFeed {
    const ctx = this.resolveStaffSession(session);
    const tenant = ctx.tenant.id;
    const programAcademy = (slug: unknown): string | null | undefined => {
      if (typeof slug !== "string") return null;
      const program = this.tenantPrograms(tenant).find((p) => p.slug === slug);
      return program ? (this.store.deliveries(tenant).find((d) => d.root_program === slug)?.academy_id ?? this.store.academies(tenant)[0]?.id ?? null) : undefined;
    };
    const pieceAcademy = (piece: string): string | null | undefined => {
      for (const program of this.tenantPrograms(tenant)) {
        const unit = allUnits(program).find((u) => pieceId(u) === piece);
        if (unit) return this.pieceUnit(tenant, program, unit).academy;
      }
      return undefined;
    };
    const delegationAcademy = (scope: DelegationScope | undefined): string | null | undefined => (scope ? (scope.kind === "academy" ? scope.id : null) : undefined);
    /** Where an event sits: an academy, null for the whole tenant, undefined when it can't be placed. */
    const eventAcademy = (e: DomainEvent): string | null | undefined => {
      const p = e.payload ?? {};
      if ("academy" in p) return (p.academy as string | null) ?? null;
      if (typeof p.proposal === "string") {
        const proposal = this.store.getProposal(p.proposal);
        return proposal && proposal.tenant_id === tenant ? (this.proposalAt(tenant, proposal)?.academy ?? undefined) : undefined;
      }
      if (typeof p.piece === "string") return pieceAcademy(p.piece);
      if (e.type === "acceptance_delegation_created") return delegationAcademy(p.scope as DelegationScope | undefined);
      if (typeof p.delegation === "string") {
        const d = this.store.getDelegation(p.delegation);
        return d && d.tenant_id === tenant ? delegationAcademy(d.scope) : undefined;
      }
      if (e.type === "service_grant_created") return null;
      return undefined;
    };
    /** The academies an agent call names: its program, and those of the next steps it was offered. */
    const actionAcademies = (a: AgentAction): (string | null | undefined)[] => {
      const programs = [a.args?.program, ...(a.next_actions ?? []).map((n) => (n as { args_hint?: Record<string, unknown> })?.args_hint?.program)];
      return programs.map(programAcademy);
    };
    const inScope = (academy: string | null | undefined) => ctx.academy === null || academy === null || academy === ctx.academy;
    /** Someone else's draft, named by an event or a call: its drafting and its text reach others once it is sent. */
    const othersDraft = (proposalId: unknown): boolean => {
      if (typeof proposalId !== "string") return false;
      const p = this.store.getProposal(proposalId);
      return Boolean(p && p.tenant_id === tenant && !this.seesProposal(ctx, p));
    };
    const includes = (item: StudioFeedItem): boolean => {
      if (item.type === "domain_event") {
        const e = item.data;
        return e.learner_id === null && e.payload?.tenant_id === tenant && inScope(eventAcademy(e)) && !othersDraft(e.payload?.proposal);
      }
      const a = item.data;
      return a.learner_id === null && a.tenant_id === tenant && actionAcademies(a).every(inScope) && !othersDraft(a.args?.proposal);
    };
    // Read more than is replayed: a role given in an academy may not see all of them.
    const recent: StudioFeedItem[] = [
      ...this.store.tenantEvents(tenant, replay * 4).map((data) => ({ type: "domain_event" as const, data })),
      ...this.store.staffAgentActions(tenant, replay * 4).map((data) => ({ type: "agent_action" as const, data })),
    ];
    return {
      replay: recent
        .filter(includes)
        .sort((a, b) => a.data.created_at.localeCompare(b.data.created_at))
        .slice(-replay),
      includes,
      expires_at: this.store.getStaffSession(session)!.expires_at,
      active: () => {
        const saved = this.store.getStaffSession(session);
        return Boolean(saved) && saved!.expires_at >= this.clock().toISOString();
      },
    };
  }

  private queueEntry(ctx: StaffContext, p: ProposalRecord, at: PieceUnit | null): ProposalQueueEntry {
    const canSee = roleAllows(ctx.role, "viewReservedMaterial");
    const nameOf = (id: string) => this.store.getLearner(id)?.name ?? id;
    const reviewers = this.reviewerAgents(ctx.tenant.id);
    const who = (id: string): NamedActor => {
      const agent = id.startsWith("agent:");
      return { id, name: nameOf(id), actor_kind: agent ? "agent" : "user", agent_role: agent ? (reviewers.has(id) ? "reviewer" : "creator") : null };
    };
    const acceptance = this.store.acceptanceOf(p.id);
    const delegationName = (id: string | null) => (id ? (this.store.getDelegation(id)?.name ?? id) : null);
    return {
      ...this.proposalView(p, canSee),
      created_at: p.created_at,
      submitted_at: p.submitted_at,
      decided_at: p.decided_at,
      decided_by: p.decided_by ? who(p.decided_by) : null,
      decision_note: p.decision_note,
      impact_groups: (p.impact?.deliveries ?? []).map((d) => ({ ...d, name: this.store.getDelivery(d.delivery)?.name ?? d.delivery })),
      denials: this.store.acceptanceDenials(p.id).map((d) => ({ ...who(d.actor), reason: d.reason, message: acceptanceDenialMessage(d.reason), created_at: d.created_at })),
      acceptance_route: at && (p.status === "draft" || p.status === "submitted") ? this.routeView(ctx, p, at) : null,
      provenance: acceptance
        ? {
            version: acceptance.content_ref.split("@").pop() ?? acceptance.content_ref,
            content_ref: acceptance.content_ref,
            tag: acceptance.tag,
            rev: acceptance.rev,
            accepted_by: who(acceptance.accepted_by),
            delegation: acceptance.delegation_id ? { id: acceptance.delegation_id, name: delegationName(acceptance.delegation_id)! } : null,
            confirmed_class: acceptance.confirmed_class,
            change_note: acceptance.change_note,
            accepted_at: acceptance.created_at,
          }
        : null,
      viewer: this.viewerOf(ctx, p, at),
    };
  }

  /** Who accepts, as the studio shows it: the reviewer agent when it would accept now, otherwise the people. */
  private routeView(ctx: StaffContext, p: ProposalRecord, at: PieceUnit): AcceptanceRoute {
    const route = this.acceptanceRoute(ctx.tenant.id, p, at);
    const people = route.acceptors.map((u) => ({ user: u, name: this.store.getLearner(u)?.name ?? u }));
    const distinct = {
      value: route.distinct.value !== false,
      trace: route.distinct.trace,
      origin: this.explainPolicy(route.distinct.trace, { tenant: ctx.tenant.id, language: ctx.user.locale, pointLabel: governanceLabel("distinctAcceptor", ctx.user.locale) }),
    };
    // The reviewer agent accepts only while the proposal is sent: for a draft this is what sending will do. Once
    // sent, the agent either accepted it already or didn't (that attempt failed): then a person accepts it.
    let notApplied: { id: string; name: string; reason: string | null } | null = null;
    if (route.active && route.grant && p.status === "submitted") {
      const reviewers = this.reviewerAgents(ctx.tenant.id);
      const refused = this.store.acceptanceDenials(p.id).filter((d) => reviewers.has(d.actor)).pop();
      notApplied = { id: route.active.id, name: route.active.name, reason: refused?.reason ?? null };
    }
    if (route.active && route.grant && p.status === "draft") {
      // Only when the agent would really accept it (a restriction beats a delegation): the same decision, as a dry run.
      const decision = decideAcceptance({
        proposal: { ...this.forAcceptance(p), status: "submitted" },
        acceptor: { kind: "agent", agent: route.grant.holder, service_grant: route.grant.id },
        confirmedClass: route.cls,
        distinctAcceptor: route.distinct,
        agentAcceptanceBlocked: this.governancePolicy(AGENT_ACCEPTANCE_BLOCKED, ctx.tenant.id, at),
        delegations: route.delegations,
      });
      if (decision.decision === "accepted") {
        return { kind: "delegation", delegation: { id: route.active.id, name: route.active.name, mode: route.active.mode }, agent: route.grant.holder, class: route.cls, acceptors: people, distinct_acceptor: distinct };
      }
    }
    return { kind: "person", acceptors: people, class: route.cls, distinct_acceptor: distinct, shadow: route.shadow ? { id: route.shadow.id, name: route.shadow.name } : null, delegation_not_applied: notApplied };
  }

  /**
   * What this viewer may do with a proposal, with why not, from the same checks the commands make: whoever proposed
   * sends or withdraws it; accepting is the acceptance decision itself, run dry (it stores nothing).
   */
  private viewerOf(ctx: StaffContext, p: ProposalRecord, at: PieceUnit | null): ProposalViewer {
    const proposer = isProposer(this.forAcceptance(p), ctx.user.id);
    const open = p.status === "draft" || p.status === "submitted";
    const inScope = ctx.academy === null || ctx.academy === (at?.academy ?? null);
    const submit = !proposer ? "not_the_proposer" : p.status !== "draft" ? "proposal_not_draft" : !inScope ? "role_mismatch" : null;
    const withdraw = !proposer ? "not_the_proposer" : !open ? "proposal_already_decided" : null;
    const decider = !roleAllows(ctx.role, "acceptProposal") ? "permission_denied" : !inScope || !at ? "role_mismatch" : null;
    const distinct = at ? this.governancePolicy(DISTINCT_ACCEPTOR, ctx.tenant.id, at) : null;
    // Rejecting is deciding too: the same four eyes as accepting (rejectProposal).
    const reject = decider ?? (p.status !== "submitted" ? "proposal_not_submitted" : distinct && sameAsProposer(this.forAcceptance(p), ctx.user.id, distinct) ? "sameAsProposer" : null);
    let accept = decider;
    if (!accept && at && distinct) {
      const decision = decideAcceptance({
        proposal: this.forAcceptance(p),
        acceptor: { kind: "user", user: ctx.user.id },
        confirmedClass: maxClass(p.suggested_class, p.minimum_class),
        distinctAcceptor: distinct,
        agentAcceptanceBlocked: this.governancePolicy(AGENT_ACCEPTANCE_BLOCKED, ctx.tenant.id, at),
        delegations: [],
      });
      accept = decision.decision === "denied" ? decision.reason : null;
    }
    const why = (code: string | null) => (code ? { code, message: ACCEPTANCE_DENIALS[code] ?? VIEWER_REASONS[code] ?? code } : null);
    return {
      can_submit: submit === null,
      can_accept: accept === null,
      can_reject: reject === null,
      can_withdraw: withdraw === null,
      reason: accept,
      reasons: { submit: why(submit), accept: why(accept), reject: why(reject), withdraw: why(withdraw) },
    };
  }

  /**
   * MeasureImpact (Assessment): the tenant's learners of the program, per Delivery, graded again with the new key.
   * Only where `assessment.impactMeasurement` lets Assessment re-run submissions; otherwise there is no report, and
   * the decision keeps its trace either way.
   */
  private measure(tenantId: string, program: Program, unit: Unit, p: ProposalRecord): { report: ImpactReport | null; trace: PolicyTrace } {
    const allowed = resolvePolicy(IMPACT_MEASUREMENT, unitChain(tenantId, null, [], ""), this.store.policySettings(IMPACT_MEASUREMENT.name), this.clock().toISOString());
    // Fail closed: anything but an explicit yes means learners' submissions aren't run again.
    if (allowed.value !== true) return { report: null, trace: allowed.trace };
    const accepted = new Map(p.diff.after.map((q) => [q.id, q.accepted]));
    const after = unit.quiz.map((q) => (accepted.has(q.id ?? `q${q.n}`) ? { ...q, correct: sortedNumbers(accepted.get(q.id ?? `q${q.n}`)!) } : q));
    const learners = this.store
      .deliveries(tenantId)
      .filter((d) => d.root_program === program.slug)
      .flatMap((d) => this.store.learnersIn(d.id).map((l) => ({ delivery: d.id, evidence: this.store.evidence(l, program.slug) })));
    try {
      return { report: measureImpact({ piece: p.piece, program, unit: unit.slug, contentRef: p.base_content_ref, after, learners }), trace: allowed.trace };
    } catch (err) {
      if (err instanceof CompletionsLostError) throw new CoreError("completions_lost", err.message);
      throw err;
    }
  }

  /**
   * AcceptProposal, by a person (`acceptProposal` in their role, subject to `content.distinctAcceptor`) or by an agent
   * with a ServiceGrant (only under an active delegation, never where `content.agentAcceptanceBlocked` holds). The
   * confirmed class never goes below the minimum. Accepting publishes the activity's next minor with its provenance
   * and the content is read again; every decision keeps its trace.
   */
  async acceptProposal(actor: AcceptActor, proposalId: string, input: { change_note?: string | null; confirmed_class?: ChangeClass | null } = {}): Promise<ProposalView> {
    let tenantId: string;
    let acceptor: Acceptor;
    let canSee = false;
    let ctx: StaffContext | null = null;
    let grant: ServiceGrant | null = null;
    if ("session" in actor) {
      ctx = this.resolveStaffSession(actor.session);
      this.requirePermission(ctx, "acceptProposal");
      tenantId = ctx.tenant.id;
      acceptor = { kind: "user", user: ctx.user.id };
      canSee = roleAllows(ctx.role, "viewReservedMaterial");
    } else {
      grant = this.store.getServiceGrant(actor.service_grant) ?? null;
      if (!grant || grant.holder !== actor.holder || grant.expires_at <= this.clock().toISOString() || !grant.permissions.includes("acceptProposal")) {
        throw new CoreError("invalid_service_grant", "That ServiceGrant doesn't exist, isn't this agent's, expired or doesn't let its agent accept.");
      }
      tenantId = grant.tenant_id;
      acceptor = { kind: "agent", agent: grant.holder, service_grant: grant.id };
    }
    const p = this.tenantProposal(tenantId, proposalId);
    if (input.confirmed_class != null && !isChangeClass(input.confirmed_class)) {
      throw new CoreError("invalid_change_class", `"${String(input.confirmed_class)}" is not a ChangeClass.`, { valid: [...CHANGE_CLASSES] });
    }
    const program = this.program(p.program_slug);
    const unit = this.unit(p.program_slug, p.unit_slug);
    const at = this.pieceUnit(tenantId, program, unit);
    if (ctx) this.requireScope(ctx, at.academy);
    const confirmed = input.confirmed_class ?? maxClass(p.suggested_class, p.minimum_class);
    if (confirmed === "requirement_change") {
      throw new CoreError("major_not_supported", "A requirement_change is a major version, which enters only where its owner adopts it: the POC can't publish one yet.", { confirmed_class: confirmed });
    }
    const decision = decideAcceptance({
      proposal: this.forAcceptance(p),
      acceptor,
      confirmedClass: confirmed,
      distinctAcceptor: this.governancePolicy(DISTINCT_ACCEPTOR, tenantId, at),
      agentAcceptanceBlocked: this.governancePolicy(AGENT_ACCEPTANCE_BLOCKED, tenantId, at),
      delegations: this.store.delegations(tenantId).filter((d) => delegationReaches(d, at)),
    });
    const actorId = grant ? grant.holder : ctx!.user.id;
    if (decision.decision === "denied") {
      // A refusal is a decision too: kept with its trace, like every acceptance (append-only).
      this.store.addAcceptanceDenial({
        id: "acd_" + randomBytes(6).toString("base64url"),
        proposal_id: p.id,
        tenant_id: tenantId,
        actor: actorId,
        actor_kind: acceptor.kind,
        service_grant_id: grant?.id ?? null,
        confirmed_class: confirmed,
        reason: decision.reason,
        trace: decision.trace,
        created_at: this.clock().toISOString(),
      });
      this.emit("acceptance_denied", null, { tenant_id: tenantId, proposal: p.id, piece: p.piece, actor: actorId, actor_kind: acceptor.kind, reason: decision.reason, delegation: decision.delegation?.id ?? null });
      throw new CoreError("acceptance_denied", acceptanceDenialMessage(decision.reason), { reason: decision.reason, trace: decision.trace });
    }
    if (!unit.source || !this.publisher) throw new CoreError("no_content_publisher", "This core has no content repository to publish to.");

    // The ChangeNote is the acceptor's own text for learners: none when they wrote none, never the rationale.
    const changeNote = input.change_note?.trim() || null;
    const reviewedBy = grant ? `${grant.holder} under ${decision.delegation!.id}` : `user:${ctx!.user.id}`;
    const generatedBy = p.generator_agent ? `agent:${p.generator_agent} for user:${p.proposer_user}` : `user:${p.proposer_user}`;
    const now = this.clock().toISOString();
    const publisher = this.publisher;
    const published = this.writing(() =>
      publisher.publish({
        proposal: p.id,
        branch: p.branch,
        base_rev: p.base_rev,
        package: unit.source!.package,
        activity: unit.source!.activity,
        provenance: { origin: p.generator_agent ? "generated" : "authored", generated_by: generatedBy, reviewed_by: reviewedBy },
        change_class: confirmed,
        author: this.author(tenantId, grant ? { agent: grant.holder } : { user: ctx!.user }),
        message: `[Accept] ${p.piece} → minor (${confirmed}): ${firstLine(changeNote ?? p.rationale)}\n\nproposal: ${p.id}\naccepted by: ${reviewedBy}\ncause: ${p.cause}\nclass: ${confirmed}`,
        date: now,
      }),
    );
    // Nothing published without its Acceptance. If recording it fails, the version is taken back.
    try {
      this.store.transaction(() => {
        this.store.addAcceptance({
          id: "acc_" + randomBytes(6).toString("base64url"),
          proposal_id: p.id,
          accepted_by: actorId,
          actor_kind: acceptor.kind,
          service_grant_id: grant?.id ?? null,
          delegation_id: decision.delegation?.id ?? null,
          confirmed_class: confirmed,
          trace: decision.trace,
          change_note: changeNote,
          rev: published.rev,
          content_ref: published.content_ref,
          tag: published.tag,
          created_at: now,
        });
        this.store.updateProposal(p.id, { status: "accepted", confirmed_class: confirmed, decided_by: actorId, decided_at: now });
      });
    } catch (err) {
      publisher.unpublish(published);
      throw err;
    }
    this.emit("proposal_accepted", null, {
      tenant_id: tenantId,
      proposal: p.id,
      piece: p.piece,
      accepted_by: actorId,
      actor_kind: acceptor.kind,
      delegation: decision.delegation?.id ?? null,
      confirmed_class: confirmed,
    });
    this.emit("version_published", null, {
      tenant_id: tenantId,
      piece: p.piece,
      content_ref: published.content_ref,
      version: published.version,
      rev: published.rev,
      tag: published.tag,
      change: { cause: p.cause, class: confirmed, ...(changeNote ? { change_note: changeNote } : {}) },
    });
    try {
      await this.reloadContent(p.piece, published.rev);
    } catch (err) {
      // The acceptance stands; the old programs stay loaded until the content is read again.
      console.error(`[content] ${published.tag} is published but the content couldn't be read again:`, err);
    }
    return this.proposalView(this.tenantProposal(tenantId, p.id), canSee, published.warnings);
  }

  /** The proposal as the acceptance decision reads it. */
  private forAcceptance(p: ProposalRecord): ProposalForAcceptance {
    return {
      status: p.status,
      cause: p.cause,
      minimum_class: p.minimum_class,
      proposer: p.proposer_user,
      co_proposers: p.co_proposers,
      proposer_actor: p.proposer_actor,
      generator_agent: p.generator_agent,
    };
  }

  /**
   * RejectProposal: a person with `acceptProposal` says no, with why. Nothing is published. Subject to
   * `content.distinctAcceptor` like accepting (the permission covers both): whoever proposed it withdraws it instead.
   */
  rejectProposal(session: string, proposalId: string, note: string | null): ProposalView {
    const ctx = this.resolveStaffSession(session);
    this.requirePermission(ctx, "acceptProposal");
    const why = typeof note === "string" ? note.trim() : "";
    if (!why || why.length > PROPOSAL_RATIONALE_MAX_CHARS) throw new CoreError("invalid_note", `A rejection says why, in at most ${PROPOSAL_RATIONALE_MAX_CHARS} characters.`);
    const p = this.tenantProposal(ctx.tenant.id, proposalId);
    const piece = this.pieceUnit(ctx.tenant.id, this.program(p.program_slug), this.unit(p.program_slug, p.unit_slug));
    this.requireScope(ctx, piece.academy);
    if (p.status !== "submitted") throw new CoreError("proposal_not_submitted", `This proposal is ${p.status}: only a submitted one is decided.`, { status: p.status });
    if (sameAsProposer(this.forAcceptance(p), ctx.user.id, this.governancePolicy(DISTINCT_ACCEPTOR, ctx.tenant.id, piece))) {
      throw new CoreError("permission_denied", "Whoever proposed a change can't reject it here: another person decides (four eyes). Withdraw it instead.", { reason: "sameAsProposer" });
    }
    const at = this.clock().toISOString();
    this.store.updateProposal(p.id, { status: "rejected", decided_by: ctx.user.id, decision_note: why, decided_at: at });
    this.emit("proposal_rejected", null, { tenant_id: ctx.tenant.id, proposal: p.id, piece: p.piece, rejected_by: ctx.user.id });
    return this.proposalView(this.tenantProposal(ctx.tenant.id, p.id), roleAllows(ctx.role, "viewReservedMaterial"));
  }

  /** The proposer takes it back before it is decided. Its branch stays: nothing is deleted. */
  withdrawProposal(session: string, proposalId: string): ProposalView {
    const ctx = this.resolveStaffSession(session);
    const p = this.tenantProposal(ctx.tenant.id, proposalId);
    this.assertProposer(ctx, p);
    if (p.status !== "draft" && p.status !== "submitted") throw new CoreError("proposal_already_decided", `This proposal is ${p.status}.`, { status: p.status });
    this.store.updateProposal(p.id, { status: "withdrawn", decided_by: ctx.user.id, decided_at: this.clock().toISOString() });
    this.emit("proposal_withdrawn", null, { tenant_id: ctx.tenant.id, proposal: p.id, piece: p.piece });
    return this.proposalView(this.tenantProposal(ctx.tenant.id, p.id), roleAllows(ctx.role, "viewReservedMaterial"));
  }

  /** A proposal of the session's tenant. */
  proposal(session: string, proposalId: string): ProposalView {
    const ctx = this.resolveStaffSession(session);
    return this.proposalView(this.visibleProposal(ctx, proposalId), roleAllows(ctx.role, "viewReservedMaterial"));
  }

  /** What a proposal would do to assessed work: measured when it was sent for acceptance. */
  impactReport(session: string, proposalId: string): ImpactReport | null {
    const ctx = this.resolveStaffSession(session);
    return this.visibleProposal(ctx, proposalId).impact;
  }

  /**
   * CreateAcceptanceDelegation: only a person with `manageAcceptanceDelegations`. It always starts in the mode
   * `content.newDelegationMode` gives (neutral: shadow), whose trace it keeps; SetDelegationMode is the only way to
   * change it after.
   */
  createAcceptanceDelegation(session: string, input: { name: string; scope: DelegationScope; classes: ChangeClass[]; causes?: ChangeCause[] }): AcceptanceDelegation {
    const ctx = this.resolveStaffSession(session);
    this.requirePermission(ctx, "manageAcceptanceDelegations");
    if (!input.classes.length || !input.classes.every(isChangeClass)) throw new CoreError("invalid_change_class", "A delegation names the ChangeClasses it covers.", { valid: [...CHANGE_CLASSES] });
    const causes = input.causes ?? [...CHANGE_CAUSES];
    if (!causes.every(isChangeCause)) throw new CoreError("invalid_change_cause", "Unknown ChangeCause.", { valid: [...CHANGE_CAUSES] });
    if (input.scope.kind === "academy") {
      if (!this.store.academies(ctx.tenant.id).some((a) => a.id === input.scope.id)) throw new CoreError("unknown_academy", `${ctx.tenant.name} has no academy "${input.scope.id}".`);
      this.requireScope(ctx, input.scope.id);
    }
    const newMode = resolvePolicy(NEW_DELEGATION_MODE, unitChain(ctx.tenant.id, null, [], ""), this.store.policySettings(NEW_DELEGATION_MODE.name), this.clock().toISOString());
    // Fail closed: a value that isn't a mode starts it in shadow.
    const mode: DelegationMode = isDelegationMode(newMode.value) ? newMode.value : "shadow";
    const delegation = this.store.addDelegation({
      id: "dlg_" + randomBytes(6).toString("base64url"),
      tenant_id: ctx.tenant.id,
      name: input.name,
      scope: input.scope,
      classes: [...new Set(input.classes)],
      causes: [...new Set(causes)],
      mode,
      created_by: ctx.user.id,
      created_at: this.clock().toISOString(),
      mode_trace: newMode.trace,
    });
    this.emit("acceptance_delegation_created", null, {
      tenant_id: ctx.tenant.id,
      delegation: delegation.id,
      name: delegation.name,
      scope: delegation.scope,
      classes: delegation.classes,
      mode,
      mode_trace: newMode.trace,
      created_by: ctx.user.id,
    });
    return delegation;
  }

  /** SetDelegationMode: shadow, active or paused; only a person with `manageAcceptanceDelegations`. */
  setDelegationMode(session: string, delegationId: string, mode: DelegationMode): AcceptanceDelegation {
    const ctx = this.resolveStaffSession(session);
    this.requirePermission(ctx, "manageAcceptanceDelegations");
    const d = this.store.getDelegation(delegationId);
    if (!d || d.tenant_id !== ctx.tenant.id) throw new CoreError("unknown_delegation", "Unknown delegation.");
    if (d.scope.kind === "academy") this.requireScope(ctx, d.scope.id);
    if (!isDelegationMode(mode)) throw new CoreError("invalid_delegation_mode", `"${String(mode)}" is not a DelegationMode.`);
    this.store.setDelegationMode(d.id, mode, ctx.user.id, this.clock().toISOString());
    this.emit("acceptance_delegation_mode_set", null, { tenant_id: ctx.tenant.id, delegation: d.id, mode, set_by: ctx.user.id });
    return { ...d, mode };
  }

  /** A tenant's delegations. */
  delegations(session: string): AcceptanceDelegation[] {
    return this.store.delegations(this.resolveStaffSession(session).tenant.id);
  }

  /**
   * The piece as published, for the creator's agent (`get_piece`): its questions in every language and, only for a
   * role with `viewReservedMaterial`, its keys. With its signals and its open proposals.
   */
  stagedPiece(session: string, programSlug: string, unitSlug: string): PieceView {
    const ctx = this.resolveStaffSession(session);
    const { program, unit } = this.tenantUnit(ctx, programSlug, unitSlug);
    const canSee = roleAllows(ctx.role, "viewReservedMaterial");
    const languages = [unit.source_language, ...Object.keys(unit.translations).filter((l) => l !== unit.source_language && unit.translations[l].quiz)];
    const questions = Object.fromEntries(languages.map((l) => [l, this.questionStates(unit, l).map((q, i) => ({ id: q.id, n: i + 1, prompt: q.prompt, options: q.options }))]));
    const piece = pieceId(unit);
    return {
      piece,
      program: { slug: program.slug, title: program.title },
      unit: { slug: unit.slug, title: unit.title, kind: unit.kind },
      content_ref: contentStamp(unit).content_ref ?? null,
      version: unit.source?.activity_version ?? null,
      source_language: unit.source_language,
      learner_language: displayQuiz(unit, program.conversation_language).language,
      languages,
      questions,
      reserved_material: canSee ? "included" : "withheld",
      keys: canSee ? unit.quiz.map((q) => ({ id: q.id ?? `q${q.n}`, n: q.n, accepted: [...q.correct], fix_note: q.fix_note ?? null })) : null,
      signals: this.signalViews(ctx.tenant.id, canSee).filter((s) => s.piece === piece),
      proposals: this.store
        .proposals(ctx.tenant.id)
        .filter((p) => p.piece === piece && this.seesProposal(ctx, p))
        .map((p) => ({ id: p.id, status: p.status, suggested_class: p.suggested_class, created_at: p.created_at })),
    };
  }

  /** The tenant's usage signals (Content receives what Assessment raised), strongest first. */
  contentSignals(session: string): SignalView[] {
    const ctx = this.resolveStaffSession(session);
    return this.signalViews(ctx.tenant.id, roleAllows(ctx.role, "viewReservedMaterial"));
  }

  private signalViews(tenantId: string, canSeeReserved: boolean): SignalView[] {
    return this.store.signals(tenantId).flatMap((s) => {
      const program = this.programs.get(s.program_slug);
      const unit = program && findUnit(program, s.unit_slug);
      if (!program || !unit) return [];
      const current = contentStamp(unit).content_ref === s.content_ref;
      const shown = displayQuiz(unit, program.conversation_language);
      // By id, never by position: another version may order its questions differently.
      const at = unit.quiz.findIndex((q) => (q.id ?? `q${q.n}`) === s.question_id);
      const q = current ? (at >= 0 ? shown.questions[at] : shown.questions[s.question_n - 1]) : undefined;
      return [
        {
          piece: s.piece,
          program: { slug: program.slug, title: program.title },
          unit: { slug: unit.slug, title: unit.title },
          content_ref: s.content_ref,
          current,
          question: { id: s.question_id, n: s.question_n, prompt: q?.prompt ?? null, options: q?.options ?? [], language: shown.language },
          learners: s.learners,
          failed: s.failed,
          percent: Math.round(s.rate * 100),
          wrong_options: canSeeReserved
            ? Object.entries(s.wrong_options)
                .map(([n, count]) => ({ n: Number(n), text: q?.options[Number(n) - 1] ?? null, learners: count }))
                .sort((a, b) => b.learners - a.learners || a.n - b.n)
            : null,
          reserved_material: canSeeReserved ? "included" : "withheld",
          raised_at: s.raised_at,
        },
      ];
    });
  }

  private proposalView(p: ProposalRecord, canSeeKeys: boolean, warnings: string[] = []): ProposalView {
    const program = this.programs.get(p.program_slug);
    const unit = program && findUnit(program, p.unit_slug);
    const strip = (qs: QuizQuestionState[]) => qs.map((q) => (canSeeKeys ? q : { ...q, accepted: [] }));
    const acceptance = this.store.acceptanceOf(p.id);
    const proposer = this.store.getLearner(p.proposer_user);
    return {
      id: p.id,
      status: p.status,
      piece: p.piece,
      program: { slug: p.program_slug, title: program?.title ?? p.program_slug },
      unit: { slug: p.unit_slug, title: unit?.title ?? p.unit_slug },
      base_content_ref: p.base_content_ref,
      branch: p.branch,
      cause: p.cause,
      rationale: p.rationale,
      suggested_class: p.suggested_class,
      computed_minimum_class: p.minimum_class,
      confirmed_class: p.confirmed_class,
      proposer: { user: p.proposer_user, name: proposer?.name ?? p.proposer_user, actor_kind: p.actor_kind, agent: p.generator_agent },
      diff: { ...p.diff, before: strip(p.diff.before), after: strip(p.diff.after) },
      reserved_material: canSeeKeys ? "included" : "withheld",
      impact: p.impact,
      impact_trace: p.impact_trace,
      shadow: p.shadow,
      acceptance: acceptance
        ? {
            accepted_by: acceptance.accepted_by,
            actor_kind: acceptance.actor_kind,
            delegation: acceptance.delegation_id,
            confirmed_class: acceptance.confirmed_class,
            change_note: acceptance.change_note,
            content_ref: acceptance.content_ref,
            rev: acceptance.rev,
            tag: acceptance.tag,
          }
        : null,
      warnings,
    };
  }

  /** A write to the content repository: its refusals become the core's errors. */
  private writing<T>(write: () => T): T {
    try {
      return write();
    } catch (err) {
      if (err instanceof ContentWriteError) throw new CoreError(err.code, err.message, err.details);
      throw err;
    }
  }

  // Assessment: usage signals ------------------------------------------------------------------

  /**
   * UsageSignalRaised: Assessment computes, over a tenant's evidence only, each piece's questions that half or
   * more of its learners fail on their first attempt at a version, from the minimum group of `content.signalDataUse`
   * up. Idempotent: a signal is announced when it appears or its figures change, and one that no longer holds
   * is dropped. A version whose questions this process can't read (an older one, after a restart) is unknown, not
   * gone: its stored signals stay. Each signal keeps the trace of the data use it was computed under. Aggregates
   * only: no learner is kept.
   */
  raiseUsageSignals(tenantId: string): SignalRecord[] {
    this.tenant(tenantId);
    const dataUse = resolvePolicy(SIGNAL_DATA_USE, unitChain(tenantId, null, [], ""), this.store.policySettings(SIGNAL_DATA_USE.name), this.clock().toISOString());
    const minGroup = Math.max(1, Number((dataUse.value as SignalDataUse | null)?.minGroup) || SIGNAL_DATA_USE.default.minGroup);
    const byPiece = new Map<string, { program: Program; unit: Unit; evidence: Evidence[] }>();
    for (const delivery of this.store.deliveries(tenantId)) {
      const program = this.programs.get(delivery.root_program);
      if (!program) continue;
      const learners = this.store.learnersIn(delivery.id);
      const evidence = learners.flatMap((l) => this.store.evidence(l, program.slug));
      for (const unit of allUnits(program).filter((u) => u.kind === "quiz" && u.source)) {
        const piece = pieceId(unit);
        const entry = byPiece.get(piece) ?? { program, unit, evidence: [] };
        entry.evidence.push(...evidence.filter((e) => e.unit_slug === unit.slug));
        byPiece.set(piece, entry);
      }
    }
    const now = this.clock().toISOString();
    const before = new Map(this.store.signals(tenantId).map((s) => [`${s.piece}\0${s.content_ref}\0${s.question_id}`, s]));
    const raised: SignalRecord[] = [];
    const unknown = new Set<string>(); // content versions whose question ids aren't loaded
    const questionIds = (ref: string) => {
      const ids = this.questionIds.get(ref) ?? null;
      if (!ids) unknown.add(ref);
      return ids;
    };
    for (const [piece, { program, unit, evidence }] of [...byPiece].sort(([a], [b]) => a.localeCompare(b))) {
      for (const signal of usageSignals(evidence, questionIds, minGroup)) {
        const key = `${piece}\0${signal.content_ref}\0${signal.question_id}`;
        const old = before.get(key);
        before.delete(key);
        const record: SignalRecord = { ...signal, tenant_id: tenantId, piece, program_slug: program.slug, unit_slug: unit.slug, raised_at: old?.raised_at ?? now, policy_trace: dataUse.trace };
        const changed = !old || old.learners !== record.learners || old.failed !== record.failed || JSON.stringify(old.wrong_options) !== JSON.stringify(record.wrong_options);
        if (changed) record.raised_at = now;
        this.store.upsertSignal(record);
        raised.push(record);
        if (changed) {
          this.emit("usage_signal_raised", null, {
            tenant_id: tenantId,
            piece,
            content_ref: signal.content_ref,
            question: signal.question_id,
            learners: signal.learners,
            failed: signal.failed,
            percent: Math.round(signal.rate * 100),
            data_use: { point: dataUse.trace.point, layer: dataUse.trace.layer, min_group: minGroup },
          });
        }
      }
    }
    for (const gone of before.values()) {
      if (unknown.has(gone.content_ref)) continue; // unknown, not gone
      this.store.deleteSignal(tenantId, gone.piece, gone.content_ref, gone.question_id);
    }
    return raised;
  }

  /** An agent's call, logged with the tenant it was made in (the creator's from their staff session, a tutor's from its learner). */
  recordAgentAction(a: Omit<AgentAction, "id" | "created_at" | "tenant_id"> & { tenant_id?: string | null }): void {
    const saved = this.store.addAgentAction(a);
    void this.events.emit("agent_action", saved);
  }

  /** Achievements are derived, so "new" is the difference between two snapshots; each one is announced once. */
  private announceAchievements(learnerId: string, before: Snapshot, after: Snapshot): EarnedAchievement[] {
    const known = new Set(before.achievements.map((a) => a.slug));
    const earned = after.achievements.filter((a) => !known.has(a.slug));
    for (const a of earned) this.emit("achievement_earned", learnerId, { achievement: a.slug, title: a.title, icon: a.icon, program: after.program.slug });
    return earned;
  }

  private emit(type: string, learnerId: string | null, payload: Record<string, unknown>): void {
    const event = this.store.addEvent(type, learnerId, payload);
    void this.events.emit("domain_event", event);
  }
}

/** A delivery is a public link to the work: http(s) only, nothing that runs in the page. */
function deliveryUrl(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    throw new CoreError("invalid_url", "A delivery is the link to your work (https://…).");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new CoreError("invalid_url", "A delivery is the link to your work (https://…).");
  return parsed.toString();
}

function noteText(text: string): string {
  const t = text.trim();
  if (!t) throw new CoreError("empty_note", "A note needs some text.");
  if (t.length > NOTE_MAX_CHARS) throw new CoreError("note_too_long", `A note has at most ${NOTE_MAX_CHARS} characters (this one has ${t.length}).`);
  return t;
}

/** Every permission a role brings. */
function roleAllowsAll(role: StaffRole): Permission[] {
  return (["acceptProposal", "manageAcceptanceDelegations", "viewReservedMaterial", "manageServiceGrants"] as const).filter((p) => roleAllows(role, p));
}

function sortedNumbers(xs: number[]): number[] {
  return [...new Set(xs)].sort((a, b) => a - b);
}

function firstLine(text: string): string {
  const line = text.split("\n")[0].trim();
  return line.length > 72 ? `${line.slice(0, 71)}…` : line;
}

const ACCEPTANCE_DENIALS: Record<string, string> = {
  notSubmitted: "Only a proposal sent for acceptance is accepted.",
  classBelowMinimum: "The confirmed class can't be lower than the minimum the change requires.",
  sameAsProposer: "Whoever proposed a change can't accept it here: another person has to (four eyes).",
  agentAcceptanceBlocked: "No agent accepts here: the institution blocked it.",
  noDelegation: "No delegation lets an agent accept this change: a person has to.",
  delegationNotActive: "The delegation that covers this change isn't active: a person has to accept it.",
};

/** Why a viewer can't send, withdraw, accept or reject a proposal, besides the acceptance decision's own reasons. */
const VIEWER_REASONS: Record<string, string> = {
  not_the_proposer: "Only whoever proposed it can do this.",
  proposal_not_draft: "Only a draft is sent for acceptance.",
  proposal_not_submitted: "Only a proposal sent for acceptance is decided.",
  proposal_already_decided: "This proposal is already decided.",
  permission_denied: "Your role doesn't let you accept or reject proposals.",
  role_mismatch: "Your role is for another academy.",
};

function acceptanceDenialMessage(reason: string): string {
  return ACCEPTANCE_DENIALS[reason] ?? "This acceptance is not allowed.";
}
