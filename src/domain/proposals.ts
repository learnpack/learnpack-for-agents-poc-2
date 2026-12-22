// Content governance: proposals, their classes and who may accept them. It declares the
// governance points, computes the minimum class a diff allows and decides an acceptance with its trace. Pure: the
// core resolves the policy, finds the delegations and stores what is decided here.
import { POLICY_POINTS, type EffectiveValue, type PolicyTrace } from "./policy.js";

/** A proposal's life: drafted, sent by whoever proposed it, then accepted or rejected; or withdrawn by them. */
export const PROPOSAL_STATUSES = ["draft", "submitted", "accepted", "rejected", "withdrawn"] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

/** Why a piece changes. */
export const CHANGE_CAUSES = ["error", "world_change", "improvement"] as const;
export type ChangeCause = (typeof CHANGE_CAUSES)[number];

/** The effect of a change on what is assessed, in the model's order: each one weighs more than the one before. */
export const CHANGE_CLASSES = ["editorial", "clarification", "favorable_correction", "unfavorable_correction", "requirement_change"] as const;
export type ChangeClass = (typeof CHANGE_CLASSES)[number];

export const DELEGATION_MODES = ["shadow", "active", "paused"] as const;
export type DelegationMode = (typeof DELEGATION_MODES)[number];

export function isChangeCause(value: unknown): value is ChangeCause {
  return typeof value === "string" && (CHANGE_CAUSES as readonly string[]).includes(value);
}

export function isChangeClass(value: unknown): value is ChangeClass {
  return typeof value === "string" && (CHANGE_CLASSES as readonly string[]).includes(value);
}

export function isDelegationMode(value: unknown): value is DelegationMode {
  return typeof value === "string" && (DELEGATION_MODES as readonly string[]).includes(value);
}

/** The weightier of two classes. */
export function maxClass(a: ChangeClass, b: ChangeClass): ChangeClass {
  return CHANGE_CLASSES.indexOf(a) >= CHANGE_CLASSES.indexOf(b) ? a : b;
}

export function classBelow(a: ChangeClass, b: ChangeClass): boolean {
  return CHANGE_CLASSES.indexOf(a) < CHANGE_CLASSES.indexOf(b);
}

// Policy points ----------------------------------------------------------------------------------

/** Four eyes: a person accepting must not be the one who proposed. Governance point: walked by the piece's unit. */
export const DISTINCT_ACCEPTOR = POLICY_POINTS.declare<boolean>({
  name: "content.distinctAcceptor",
  meaning: "When a person accepts a proposal, whether it must be someone other than the proposer (editing an agent's proposal counts as co-proposing).",
  default: true,
  layers: ["tenant", "academy", "kind", "piece"],
  lockable: true,
  deliveryAdjustable: false,
});

/**
 * Which AcceptanceDelegations the tenant has in each scope. Neutral: none, a person accepts everything. Not
 * configured in the MVP: the POC keeps each delegation as a record created by a person with
 * `manageAcceptanceDelegations` (assumption), and this point stays at its default.
 */
export const ACCEPTANCE_DELEGATIONS = POLICY_POINTS.declare<string[]>({
  name: "content.acceptanceDelegations",
  meaning: "Which AcceptanceDelegations the tenant has in each scope (accepting as a person is the acceptProposal permission, not a point).",
  default: [],
  layers: ["tenant", "academy", "kind", "piece"],
  lockable: false,
  deliveryAdjustable: false,
});

/** Restriction: in this scope no agent accepts, even if a delegation covers it. Not configured in the MVP. */
export const AGENT_ACCEPTANCE_BLOCKED = POLICY_POINTS.declare<boolean>({
  name: "content.agentAcceptanceBlocked",
  meaning: "Restriction: in this scope no agent accepts a proposal, even if a delegation covers it.",
  default: false,
  layers: ["tenant", "academy", "kind", "piece"],
  lockable: true,
  deliveryAdjustable: false,
});

/** The mode a new delegation starts in. Not configured in the MVP. */
export const NEW_DELEGATION_MODE = POLICY_POINTS.declare<DelegationMode>({
  name: "content.newDelegationMode",
  meaning: "The mode a new or widened AcceptanceDelegation starts in.",
  default: "shadow",
  layers: ["tenant"],
  lockable: false,
  deliveryAdjustable: false,
});

/** What learner data signals may use: aggregated, anonymous, within the tenant, from a minimum group. */
export interface SignalDataUse {
  aggregated: boolean;
  withinTenant: boolean;
  minGroup: number;
}

/**
 * Content's point on what learner data Signals and Content agents may use. Assessment applies its minimum group
 * when it computes usage signals (signals.ts); every signal keeps the trace it was computed under.
 */
export const SIGNAL_DATA_USE = POLICY_POINTS.declare<SignalDataUse>({
  name: "content.signalDataUse",
  meaning: "What learner data Signals and Content agents may use, and how, including the minimum group size.",
  default: { aggregated: true, withinTenant: true, minGroup: 5 },
  layers: ["tenant"],
  lockable: false,
  deliveryAdjustable: false,
});

// The change the POC can express ------------------------------------------------------------------

/**
 * One quiz question as a proposal sees it: in one language, with the options that count as right. Prompts and
 * options are the learner-facing data; `accepted` is reserved material (the key, `also_accept` included).
 */
export interface QuizQuestionState {
  id: string;
  prompt: string;
  options: string[];
  accepted: number[];
}

/**
 * The only change the POC expresses: a quiz's questions in one language, before and after. Only what changed is
 * listed in `after`; a question in `before` and missing from `after` is unchanged, unless `removed` names it.
 */
export interface QuizDiff {
  kind: "quiz";
  language: string;
  before: QuizQuestionState[];
  after: QuizQuestionState[];
  /** Ids of questions removed, and questions added (present in `after` only). */
  removed?: string[];
}

const sameList = <T>(a: T[], b: T[]) => a.length === b.length && a.every((x, i) => x === b[i]);
const sortedSet = (xs: number[]) => [...new Set(xs)].sort((a, b) => a - b);

/**
 * The least a change can be, from the diff of what is required: text alone is at least `editorial`; a key
 * that accepts more is a `favorable_correction`, one that accepts less (or other options) an `unfavorable_correction`;
 * adding or removing questions, or options, a `requirement_change`. The proposer and the acceptor may only go up.
 */
export function computedMinimumClass(diff: QuizDiff): ChangeClass {
  let min: ChangeClass = "editorial";
  if (diff.removed?.length) return "requirement_change";
  const before = new Map(diff.before.map((q) => [q.id, q]));
  for (const after of diff.after) {
    const was = before.get(after.id);
    if (!was || was.options.length !== after.options.length) return "requirement_change";
    const old = sortedSet(was.accepted);
    const now = sortedSet(after.accepted);
    if (sameList(old, now)) continue;
    const widens = old.every((n) => now.includes(n));
    min = maxClass(min, widens ? "favorable_correction" : "unfavorable_correction");
  }
  return min;
}

/** Whether a diff changes anything at all. */
export function diffIsEmpty(diff: QuizDiff): boolean {
  if (diff.removed?.length) return false;
  const before = new Map(diff.before.map((q) => [q.id, q]));
  return diff.after.every((a) => {
    const b = before.get(a.id);
    return b !== undefined && b.prompt === a.prompt && sameList(b.options, a.options) && sameList(sortedSet(b.accepted), sortedSet(a.accepted));
  });
}

// Delegations and acceptance ----------------------------------------------------------------------

/** Where a delegation reaches: an academy, a PieceKind, or a piece and what it contains. */
export interface DelegationScope {
  kind: "academy" | "kind" | "piece";
  id: string;
}

/** Which proposals an agent may accept instead of a person. Only widens who accepts; never prohibits. */
export interface AcceptanceDelegation {
  id: string;
  tenant_id: string;
  name: string;
  scope: DelegationScope;
  classes: ChangeClass[];
  causes: ChangeCause[];
  mode: DelegationMode;
  created_by: string;
  created_at: string;
  /** The trace of `content.newDelegationMode`, the mode it started in. */
  mode_trace?: PolicyTrace | null;
}

/** Where the piece sits for its governance points: its academy, its kinds and its id. */
export interface PieceUnit {
  academy: string | null;
  kinds: string[];
  piece: string;
}

/** Whether a delegation's scope reaches a piece. */
export function delegationReaches(d: Pick<AcceptanceDelegation, "scope">, unit: PieceUnit): boolean {
  if (d.scope.kind === "academy") return unit.academy === d.scope.id;
  if (d.scope.kind === "kind") return unit.kinds.includes(d.scope.id);
  return unit.piece === d.scope.id;
}

/** Whether a delegation's conditions cover a change of this class and cause (never below the minimum). */
export function delegationCovers(d: Pick<AcceptanceDelegation, "classes" | "causes">, cls: ChangeClass, cause: ChangeCause): boolean {
  return d.classes.includes(cls) && d.causes.includes(cause);
}

/** Who accepts: a person from a staff session, or an agent with a ServiceGrant. */
export type Acceptor = { kind: "user"; user: string } | { kind: "agent"; agent: string; service_grant: string };

/** The proposal as the decision needs it. */
export interface ProposalForAcceptance {
  status: ProposalStatus;
  cause: ChangeCause;
  minimum_class: ChangeClass;
  /** The person who proposed (the one whose agent sent it) and whoever edited it since (co-proposers). */
  proposer: string;
  co_proposers: string[];
  /** Who sent it (`agent:<name>` or the person) and the agent that generated it, if any: an agent never accepts its own. */
  proposer_actor: string;
  generator_agent: string | null;
}

/** Why an acceptance is refused (assumption: the model names the rules, not the reasons). */
export type AcceptanceDenialReason = "notSubmitted" | "classBelowMinimum" | "sameAsProposer" | "agentAcceptanceBlocked" | "noDelegation" | "delegationNotActive";

/** What decided an acceptance: both points' traces, the delegation (if an agent) and the classes. */
export interface AcceptanceTrace {
  distinct_acceptor: PolicyTrace;
  agent_acceptance_blocked: PolicyTrace;
  delegation: { id: string; name: string; mode: DelegationMode } | null;
  confirmed_class: ChangeClass;
  minimum_class: ChangeClass;
}

export type AcceptanceDecision =
  | { decision: "accepted"; trace: AcceptanceTrace; delegation: AcceptanceDelegation | null }
  | { decision: "denied"; reason: AcceptanceDenialReason; trace: AcceptanceTrace; delegation: AcceptanceDelegation | null };

export interface AcceptanceInput {
  proposal: ProposalForAcceptance;
  acceptor: Acceptor;
  confirmedClass: ChangeClass;
  distinctAcceptor: EffectiveValue<boolean>;
  agentAcceptanceBlocked: EffectiveValue<boolean>;
  /** The delegations whose scope reaches the piece, in any mode. */
  delegations: AcceptanceDelegation[];
}

/** Whether this person proposed the change or co-proposed it (edited it since). */
export function isProposer(proposal: Pick<ProposalForAcceptance, "proposer" | "co_proposers">, user: string): boolean {
  return proposal.proposer === user || proposal.co_proposers.includes(user);
}

/**
 * Four eyes (`content.distinctAcceptor`): whether this person is refused deciding the proposal because they proposed
 * it. One rule for accepting and rejecting (`acceptProposal` covers both, subject to the point: content.md §7;
 * that it also covers rejecting is an assumption). Fail closed: a value that isn't a boolean counts as on.
 */
export function sameAsProposer(proposal: Pick<ProposalForAcceptance, "proposer" | "co_proposers">, user: string, distinctAcceptor: EffectiveValue<boolean>): boolean {
  return distinctAcceptor.value !== false && isProposer(proposal, user);
}

/**
 * Who may accept, by `actorKind`. The confirmed class never goes below the minimum. A person may not accept their
 * own proposal while `content.distinctAcceptor` holds; an agent never accepts one it sent or generated. An agent accepts only under an `active` delegation covering
 * the class and the cause, and never where `content.agentAcceptanceBlocked` holds: a restriction beats a delegation.
 * Fail closed: a value that isn't a boolean counts as the stricter one.
 */
export function decideAcceptance(input: AcceptanceInput): AcceptanceDecision {
  const { proposal, acceptor, confirmedClass } = input;
  const base = (delegation: AcceptanceDelegation | null): AcceptanceTrace => ({
    distinct_acceptor: input.distinctAcceptor.trace,
    agent_acceptance_blocked: input.agentAcceptanceBlocked.trace,
    delegation: delegation ? { id: delegation.id, name: delegation.name, mode: delegation.mode } : null,
    confirmed_class: confirmedClass,
    minimum_class: proposal.minimum_class,
  });
  const deny = (reason: AcceptanceDenialReason, delegation: AcceptanceDelegation | null = null): AcceptanceDecision => ({ decision: "denied", reason, trace: base(delegation), delegation });

  if (proposal.status !== "submitted") return deny("notSubmitted");
  if (classBelow(confirmedClass, proposal.minimum_class)) return deny("classBelowMinimum");

  if (acceptor.kind === "user") {
    if (sameAsProposer(proposal, acceptor.user, input.distinctAcceptor)) return deny("sameAsProposer");
    return { decision: "accepted", trace: base(null), delegation: null };
  }

  // Whoever proposes never accepts themselves: an agent that sent or generated the proposal can't accept it.
  const agentName = (a: string) => a.replace(/^agent:/, "");
  const ownAgents = [proposal.proposer_actor, proposal.generator_agent].filter((a): a is string => Boolean(a)).map(agentName);
  if (ownAgents.includes(agentName(acceptor.agent))) return deny("sameAsProposer");
  if (input.agentAcceptanceBlocked.value !== false) return deny("agentAcceptanceBlocked");
  const covering = input.delegations.filter((d) => delegationCovers(d, confirmedClass, proposal.cause));
  const active = covering.find((d) => d.mode === "active");
  if (active) return { decision: "accepted", trace: base(active), delegation: active };
  if (covering.length) return deny("delegationNotActive", covering[0]);
  return deny("noDelegation");
}

/** What a delegation in `shadow` would have done: it only records it; `paused` does nothing. */
export function shadowDelegation(delegations: AcceptanceDelegation[], cls: ChangeClass, cause: ChangeCause): AcceptanceDelegation | null {
  return delegations.find((d) => d.mode === "shadow" && delegationCovers(d, cls, cause)) ?? null;
}

/** The active delegation that lets an agent accept this change, if any. */
export function activeDelegation(delegations: AcceptanceDelegation[], cls: ChangeClass, cause: ChangeCause): AcceptanceDelegation | null {
  return delegations.find((d) => d.mode === "active" && delegationCovers(d, cls, cause)) ?? null;
}

const GOVERNANCE_LABELS = {
  distinctAcceptor: { es: "Acepta otra persona (cuatro ojos)", en: "Someone else accepts (four eyes)" },
  agentAcceptanceBlocked: { es: "Ningún agente acepta", en: "No agent accepts" },
} as const;

/** A governance point's name for people, in their language: what a studio shows next to where it comes from. */
export function governanceLabel(point: keyof typeof GOVERNANCE_LABELS, language: string): string {
  return GOVERNANCE_LABELS[point][language.startsWith("en") ? "en" : "es"];
}
