// Behind the scenes (demo): what the tutor agent does in the chat and what the core records, live.
// It makes the graph visible: every tool call with its outcome and the next_actions the server offered.
import { lineIcon } from "../../ui/_shared/icons.js";
import type { Body } from "../api.js";
import { turnSummary, type RigobotTurn } from "../rigobot-turn.js";
import { ago, h } from "../ui.js";

const EVENT: Record<string, string> = {
  session_token_created: "A session code for the chat was created",
  unit_opened: "Unit opened",
  check_started: "A check started",
  check_graded: "The server graded a check",
  achievement_earned: "Achievement earned",
  module_completed: "Module completed",
  solution_revealed: "The solution was shown",
  solution_denied: "Gate: the solution is still locked",
  unit_skipped: "Unit set aside",
  mentor_attention_requested: "Gate: a mentor was notified",
  ide_tests_reported: "The IDE reported tests",
  note_proposed: "The tutor proposed a note (waiting for the learner's decision)",
  note_saved: "The learner saved a note",
  note_discarded: "The learner discarded a proposed note",
  note_edited: "The learner edited a note",
  note_deleted: "The learner deleted a note",
  help_authorized: "LearnPack authorized help from the AI",
  help_denied: "Gate: the institution's AI policy doesn't allow it",
  policy_value_set: "A policy value was set",
  policy_point_locked: "A policy value was set and locked",
  // The studio's feed: content events of the institution.
  staff_session_created: "A studio session was opened",
  usage_signal_raised: "Assessment raised a usage signal",
  proposal_drafted: "A draft proposal was left",
  proposal_ready_for_acceptance: "Proposal sent for acceptance",
  proposal_accepted: "Proposal accepted",
  proposal_rejected: "Proposal rejected",
  proposal_withdrawn: "Proposal withdrawn",
  acceptance_denied: "Gate: acceptance denied",
  version_published: "A new version was published",
  acceptance_delegation_created: "An acceptance delegation was created",
  acceptance_delegation_mode_set: "A delegation's mode changed",
  service_grant_created: "The institution gave an agent permission",
};

const CLASS: Record<string, string> = { editorial: "editorial", clarification: "clarification", favorable_correction: "correction in favor", unfavorable_correction: "correction against", requirement_change: "requirement change" };
const DENIAL: Record<string, string> = {
  sameAsProposer: "whoever proposed it can't accept it",
  notSubmitted: "it wasn't waiting for acceptance",
  classBelowMinimum: "class below the minimum",
  agentAcceptanceBlocked: "the institution doesn't let an agent accept",
  noDelegation: "no delegation covers it",
  delegationNotActive: "the delegation isn't active",
};

const MODE: Record<string, string> = { active: "active", shadow: "observing", paused: "paused" };
const ROLE: Record<string, string> = { Author: "author", AcademyAdmin: "academy admin", TenantAdmin: "institution admin" };

/** The studio's people by id (from its staff directory): the feed names them, never shows their ids. */
let names: Record<string, string> = {};
export function backstageNames(map: Record<string, string>): void {
  names = map;
}
const nameOf = (id: unknown): string | null => (typeof id === "string" ? (names[id] ?? id) : null);

/**
 * Who accepted or was refused: a person by name, or the institution's reviewer agent. An agent that accepts always
 * does it with a ServiceGrant carrying acceptProposal, which is what makes it the reviewer agent (content.md §8).
 */
function contentActor(id: unknown, kind: unknown): string | null {
  if (typeof id !== "string") return null;
  if (kind === "agent") return "the reviewer agent";
  return nameOf(id);
}

/** What a content event says, in a few words (no keys travel in them). */
function contentDetail(type: string, p: Body): string {
  const parts: (string | null | undefined)[] = [];
  if (type === "usage_signal_raised") parts.push(`${p.percent}% fail · ${p.learners} learners`, p.question);
  if (type === "proposal_drafted") parts.push(p.unit, CLASS[p.suggested_class], p.actor_kind === "agent" ? "through the creator's agent" : null);
  if (type === "proposal_ready_for_acceptance") parts.push(CLASS[p.suggested_class], Array.isArray(p.acceptors) ? `can accept: ${p.acceptors.map(nameOf).join(", ")}` : null);
  if (type === "proposal_accepted") parts.push(`by ${contentActor(p.accepted_by, p.actor_kind)}`, p.delegation ? "under a delegation" : null, CLASS[p.confirmed_class]);
  if (type === "proposal_rejected") parts.push(`by ${nameOf(p.rejected_by)}`);
  if (type === "acceptance_denied") parts.push(contentActor(p.actor, p.actor_kind), DENIAL[p.reason] ?? p.reason);
  if (type === "version_published") parts.push(p.version ? `version ${p.version}` : null, p.tag);
  if (type === "staff_session_created") parts.push(nameOf(p.user), ROLE[p.role] ?? p.role);
  if (type === "acceptance_delegation_mode_set" || type === "acceptance_delegation_created") parts.push(p.name, MODE[p.mode] ?? p.mode);
  return parts.filter(Boolean).join(", ");
}

/** Who made a call, from the credential LearnPack saw (never from what the tutor said about itself). */
function actor(tutor: unknown, kind: unknown): string | null {
  if (tutor === "rigobot_key") return "Rigobot · the institution's tutor";
  if (tutor === "creator_key") return "Creator's agent";
  if (kind === "tenant_tutor") return "the institution's tutor";
  if (kind === "learner_agent") return "your own agent";
  if (kind === "lms") return "the LMS's tutor";
  return null;
}

/**
 * What the creator's agent asked for, in a few words (the piece, the class it suggests, how many questions it
 * changes) instead of its raw arguments, which carry whole questions.
 */
function creatorCall(args: Body): string {
  const questions = Array.isArray(args.questions) ? args.questions.length : 0;
  return [args.unit ?? args.program, CLASS[args.suggested_class], questions ? (questions === 1 ? "1 question" : `${questions} questions`) : null].filter(Boolean).join(", ");
}

export function backstageEntry(type: "domain_event" | "agent_action", d: Body): HTMLElement {
  if (type === "agent_action") {
    const args = d.tutor === "creator_key" ? creatorCall(d.args ?? {}) : Object.entries(d.args ?? {}).map(([k, v]) => `${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`).join(", ");
    const next = (d.next_actions as Body[]).map((a) => `${a.tool}${a.priority === "required" ? " (required)" : ""}`);
    const gate = String(d.outcome).startsWith("action_required");
    return h(
      "li",
      { class: `bs agent${gate ? " gate" : d.outcome === "ok" ? "" : " fail"}` },
      h("p", { class: "bs-head" }, lineIcon("sparkle", 14), h("code", {}, d.tool), h("span", { class: "outcome small" }, d.outcome), h("time", { class: "small muted", datetime: d.created_at }, ago(d.created_at))),
      actor(d.tutor, d.tutor_kind) ? h("p", { class: `small bs-actor${d.tutor_kind === "tenant_tutor" ? " tenant" : ""}` }, actor(d.tutor, d.tutor_kind)) : null,
      args ? h("p", { class: "small muted args" }, args) : null,
      next.length ? h("p", { class: "small next-actions" }, "Next: ", ...next.map((n) => h("code", {}, n))) : null,
    );
  }
  const payload = d.payload as Body;
  if (payload?.tenant_id && !d.learner_id) {
    const detail = contentDetail(String(d.type), payload);
    return h(
      "li",
      { class: `bs event content ${d.type}` },
      h("p", { class: "bs-head" }, h("span", {}, EVENT[d.type] ?? d.type), h("time", { class: "small muted", datetime: d.created_at }, ago(d.created_at))),
      detail ? h("p", { class: "small muted" }, detail) : null,
    );
  }
  const help = String(d.type).startsWith("help_");
  const what = help ? payload.kind : payload.kind === "explain" ? "explanation" : d.type === "check_graded" ? "quiz" : null;
  const detail = [what, payload.unit, help ? payload.rule : null, help ? actor(null, payload.tutor_kind) : null, payload.title ?? payload.achievement, payload.passed === undefined ? null : payload.passed ? "passed" : "not passed", payload.source ? `from ${payload.source === "mcp" || payload.source === "tutor" ? "the chat" : payload.source}` : null]
    .filter(Boolean)
    .join(", ");
  return h(
    "li",
    { class: `bs event ${d.type}` },
    h("p", { class: "bs-head" }, h("span", {}, EVENT[d.type] ?? d.type), h("time", { class: "small muted", datetime: d.created_at }, ago(d.created_at))),
    detail ? h("p", { class: "small muted" }, detail) : null,
  );
}

/** A Rigobot turn: what it used and cost, as Rigobot's router reported it (LearnPack never records it). */
export function rigobotTurnEntry(t: RigobotTurn): HTMLElement {
  return h(
    "li",
    { class: "bs agent rigobot-turn" },
    h("p", { class: "bs-head" }, lineIcon("sparkle", 14), h("span", {}, t.tutor && t.tutor !== "Rigobot" ? `Rigobot turn · ${t.tutor}` : "Rigobot turn"), h("time", { class: "small muted", datetime: t.at }, ago(t.at))),
    h("p", { class: "small bs-actor tenant" }, turnSummary(t)),
    t.model ? h("p", { class: "small muted" }, `Model: ${t.model} · reported by Rigobot, not LearnPack`) : h("p", { class: "small muted" }, "Reported by Rigobot, not LearnPack"),
  );
}

const SCOPE_TEXT = {
  learner: "What the AI tutors do (your institution's or your own agent) and what the server records, live.",
  studio: "What the creator's agent does and what happens to your institution's content (proposals, acceptances, versions), live.",
};
const scopeLine = h("p", { class: "small muted" }, SCOPE_TEXT.learner);

/** Which feed the drawer shows: the learner's, or the studio's. */
export function backstageScope(scope: keyof typeof SCOPE_TEXT): void {
  scopeLine.textContent = SCOPE_TEXT[scope];
}

export function backstagePanel(list: HTMLElement, onClose: () => void): HTMLElement[] {
  const close = h("button", { class: "btn ghost small", type: "button" }, "Close");
  close.addEventListener("click", onClose);
  return [h("header", { class: "bs-top" }, h("div", {}, h("h2", {}, "Behind the scenes"), scopeLine), close), list];
}
