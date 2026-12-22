// Assistance: the AI governance layer for any tutor. It declares the AIPolicy points, decides whether a help request
// is authorized and keeps the trace. It never writes the help (the tutor does) and never converses. Pure part: the
// point, the decision and the words a tutor and a learner read about it.
import { POLICY_POINTS, type EffectiveValue, type PolicyTrace } from "./policy.js";

/** The kinds of help a tutor wants to give: the unit in which the AIPolicy says what is allowed. */
export const ASSISTANCE_KINDS = ["explain_concept", "hint", "review_learner_code", "write_code", "revealed_material"] as const;
export type AssistanceKind = (typeof ASSISTANCE_KINDS)[number];

/** Who the tutor is, from its credential and never from the request. */
export type TutorKind = "tenant_tutor" | "lms" | "learner_agent";

/** Where a request comes in (`organization.allowedChannels`'s values). */
export type Channel = "web" | "lti" | "scorm" | "mcp" | "cli" | "api" | "tenantApp";

/** Which AssistanceKinds are authorized to an AI on a piece. Neutral: no `write_code`, no `revealed_material`. */
export const ALLOWED_ASSISTANCE = POLICY_POINTS.declare<AssistanceKind[]>({
  name: "assistance.allowedAssistance",
  meaning: "Which AssistanceKinds are authorized to an AI on that piece.",
  default: ["explain_concept", "hint", "review_learner_code"],
  layers: ["tenant", "academy", "kind", "piece"],
  lockable: true,
  deliveryAdjustable: true,
});

/**
 * Why a help request is denied: Assistance's own reasons, published language.
 * The third, `noRecipient`, is an escalation's, which the POC doesn't have yet. An access denial never gets here:
 * it stays an access error, with Organization's reason.
 */
export type HelpDenialReason = "notAllowedByPolicy" | "revealConditionNotMet";

/** The longest question and code a help request may carry (the record keeps them; the tutor reads them). */
export const HELP_QUESTION_MAX_CHARS = 2000;
export const HELP_CODE_MAX_CHARS = 20_000;

/**
 * The piece's reveal condition for this learner at the moment of a `revealed_material` request (Assessment decides
 * it; `code` is the gate's when it doesn't hold: `solution_locked`, `nothing_to_reveal`).
 */
export interface RevealCheck {
  holds: boolean;
  code: string | null;
}

/**
 * What decided a request: the AIPolicy's trace and, when the request was for revealed material and the policy let
 * it through, the reveal condition as it stood then. A reveal-condition denial is told by `reveal`.
 */
export type HelpTrace = PolicyTrace & { reveal?: RevealCheck };

/** An allowed request. It is not the help: the tutor writes the help. */
export interface HelpAuthorization {
  decision: "authorized";
  kind: AssistanceKind;
  trace: HelpTrace;
}

/** A refused request: why, the trace that decided, and what is allowed instead. */
export interface HelpDenial {
  decision: "denied";
  kind: AssistanceKind;
  reason: HelpDenialReason;
  trace: HelpTrace;
  allowed: AssistanceKind[];
}

export type HelpDecision = HelpAuthorization | HelpDenial;

/**
 * The decision on one request. Fail closed: a value that isn't a list of kinds allows nothing. Revealed
 * material needs both the policy and, at that moment, the piece's reveal condition for this learner: without
 * a check, it doesn't hold. Its trace says which of the two decided.
 */
export function decideHelp(kind: AssistanceKind, policy: EffectiveValue<AssistanceKind[]>, reveal: RevealCheck | null): HelpDecision {
  const allowed = allowedKinds(policy.value);
  if (!allowed.includes(kind)) return { decision: "denied", kind, reason: "notAllowedByPolicy", trace: policy.trace, allowed };
  if (kind !== "revealed_material") return { decision: "authorized", kind, trace: policy.trace };
  const check: RevealCheck = reveal ?? { holds: false, code: null };
  const trace: HelpTrace = { ...policy.trace, reveal: check };
  if (!check.holds) return { decision: "denied", kind, reason: "revealConditionNotMet", trace, allowed };
  return { decision: "authorized", kind, trace };
}

/** The kinds a value allows, in catalog order; anything unknown in it counts for nothing. */
export function allowedKinds(value: unknown): AssistanceKind[] {
  if (!Array.isArray(value)) return [];
  return ASSISTANCE_KINDS.filter((k) => value.includes(k));
}

export function isAssistanceKind(value: unknown): value is AssistanceKind {
  return typeof value === "string" && (ASSISTANCE_KINDS as readonly string[]).includes(value);
}

// Words ------------------------------------------------------------------------------------------

type Lang = "es" | "en";
const lang = (language: string): Lang => (language.startsWith("en") ? "en" : "es");

const KIND_LABEL: Record<AssistanceKind, Record<Lang, string>> = {
  explain_concept: { es: "explicar conceptos", en: "explain concepts" },
  hint: { es: "dar pistas", en: "give hints" },
  review_learner_code: { es: "revisar tu código", en: "review your code" },
  write_code: { es: "escribir código", en: "write code" },
  revealed_material: { es: "darte material ya revelado (como la solución)", en: "give you material already revealed (such as the solution)" },
};

/** What a kind of help is, for the learner, in their language. */
export function assistanceKindLabel(kind: AssistanceKind, language: string): string {
  return KIND_LABEL[kind][lang(language)];
}

/** The AIPolicy's name for people (the point's own name is for agents and code). */
export function aiPolicyLabel(language: string): string {
  return lang(language) === "en" ? "AI policy" : "Política de IA";
}

/** "explicar conceptos, dar pistas y revisar tu código". */
export function listKinds(kinds: AssistanceKind[], language: string): string {
  const labels = kinds.map((k) => assistanceKindLabel(k, language));
  if (labels.length <= 1) return labels[0] ?? (lang(language) === "en" ? "nothing" : "nada");
  return `${labels.slice(0, -1).join(", ")} ${lang(language) === "en" ? "and" : "y"} ${labels.at(-1)}`;
}

/**
 * The AIPolicy of one piece written as instructions for any tutor (the same for all of them). Model terms,
 * in English like the rest of the agent-facing contract; the learner-facing words come with the trace.
 */
export function aiPolicyInstructions(allowed: AssistanceKind[]): string[] {
  const denied = ASSISTANCE_KINDS.filter((k) => !allowed.includes(k));
  return [
    allowed.length ? `Allowed here: ${allowed.join(", ")}.` : "No AI help is allowed here.",
    ...(denied.length ? [`Not allowed here: ${denied.join(", ")}. Don't give that help in another form either.`] : []),
    "Before help of a kind this list doesn't clearly allow, and always before writing code for the learner, call request_help: LearnPack decides and records it.",
  ];
}

/**
 * What the learner reads about a decision, in their language: what the AI can't (or can) do here, why, and what it
 * can do instead. `rule` is where the rule comes from, already worded with names ("Política de IA · Examen final ·
 * Facultad de Ingeniería · bloqueada").
 */
export function helpExplanation(d: Pick<HelpDenial, "kind" | "allowed"> & { decision: HelpDecision["decision"]; reason?: HelpDenialReason }, rule: string, language: string): string {
  const en = lang(language) === "en";
  const what = assistanceKindLabel(d.kind, language);
  if (d.decision === "authorized") return en ? `Here the AI may ${what}. ${rule}.` : `Aquí la IA puede ${what}. ${rule}.`;
  const instead = d.allowed.length ? (en ? ` It can ${listKinds(d.allowed, language)}.` : ` Sí puede ${listKinds(d.allowed, language)}.`) : "";
  if (d.reason === "revealConditionNotMet") {
    return en
      ? `Not yet: this piece doesn't release that material to you yet, so the AI can't give it either.${instead}`
      : `Todavía no: esta pieza aún no te libera ese material, así que la IA tampoco puede dártelo.${instead}`;
  }
  return en ? `Here the AI can't ${what}. ${rule}.${instead}` : `Aquí la IA no puede ${what}. ${rule}.${instead}`;
}

/** The reveal condition as the learner reads it, when it is what decided a request for revealed material. */
export interface RevealConditionDisplay {
  label: string;
  holds: boolean;
  detail: string;
  /** "Condición de revelado de esta pieza · aún no se cumple". */
  summary: string;
}

export function describeReveal(check: RevealCheck, language: string): RevealConditionDisplay {
  const en = lang(language) === "en";
  const label = en ? "This piece's reveal condition" : "Condición de revelado de esta pieza";
  const detail = check.holds
    ? en ? "It holds: the material is already released to you." : "Se cumple: el material ya está liberado para ti."
    : check.code === "nothing_to_reveal"
      ? en ? "This piece has no reserved material to reveal." : "Esta pieza no tiene material reservado que revelar."
      : en ? "It doesn't hold yet: this piece hasn't released that material to you." : "Aún no se cumple: esta pieza todavía no te libera ese material.";
  const state = check.holds ? (en ? "holds" : "se cumple") : en ? "doesn't hold yet" : "aún no se cumple";
  return { label, holds: check.holds, detail, summary: `${label} · ${state}` };
}

/** The help card's words, in the learner's language: the card only places them. */
export interface HelpCardWords {
  heading: string;
  unit_prefix: string;
  allowed_intro: string;
  nothing_allowed: string;
  /** "También puede: dar pistas y revisar tu código.", or null when it can do nothing else. */
  also_allowed: string | null;
  rule_intro: string;
}

export function helpCardWords(d: { decision: HelpDecision["decision"]; kind: AssistanceKind; allowed: AssistanceKind[] }, language: string): HelpCardWords {
  const en = lang(language) === "en";
  const what = assistanceKindLabel(d.kind, language);
  const others = d.allowed.filter((k) => k !== d.kind);
  return {
    heading: d.decision === "authorized" ? (en ? `Here your tutor may ${what}` : `Aquí tu tutor puede ${what}`) : en ? `Here your tutor can't ${what}` : `Aquí tu tutor no puede ${what}`,
    unit_prefix: en ? "In:" : "En:",
    allowed_intro: en ? "It can:" : "Sí puede:",
    nothing_allowed: en ? "Here the AI can't help." : "Aquí la IA no puede ayudar.",
    also_allowed: others.length ? `${en ? "It can also" : "También puede"}: ${listKinds(others, language)}.` : null,
    rule_intro: en ? "Where the rule comes from" : "De dónde viene la regla",
  };
}
