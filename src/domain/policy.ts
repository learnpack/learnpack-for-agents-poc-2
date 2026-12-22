// The policy mechanism (Organization): each context declares its PolicyPoints and what they mean; Organization only
// stores, resolves and traces values. This is the pure part: which value applies, and why. A value is a tenant's
// policy over a neutral default, never a rule written for one tenant.
import type { Delivery, Program, Unit } from "./types.js";

/** Where a value is set, from the outside in. `default` is the point's own neutral value: nobody sets it. */
export type PolicyLayer = "default" | "tenant" | "academy" | "kind" | "piece" | "delivery";
export const POLICY_LAYERS: readonly PolicyLayer[] = ["default", "tenant", "academy", "kind", "piece", "delivery"];

/** The layers a point declares. `delivery` is not one of them: it exists only for a `deliveryAdjustable` point. */
export type DeclarableLayer = Exclude<PolicyLayer, "default" | "delivery">;

/** `<context>.<point>` in camelCase: the context that uses a point owns it. */
export const POLICY_POINT_NAME = /^[a-z][a-zA-Z0-9]*\.[a-z][a-zA-Z0-9]*$/;

/** A configurable point of the process (who acts, when, with what control), declared in code by its owner context. */
export interface PolicyPoint<T = unknown> {
  name: string;
  meaning: string;
  /** Neutral, always: no tenant inherits another tenant's rules. 4Geeks' value is its `tenant` layer. */
  default: T;
  layers: DeclarableLayer[];
  lockable: boolean;
  /** The staff of a Delivery may adjust it there, inside the locks of every outer layer. */
  deliveryAdjustable: boolean;
}

/**
 * What a value is set on. A scope (tenant, academy, delivery) or an anchor (a piece, by its id: never a version).
 * The kind layer is a PieceKind inside a scope: the tenant's, or one of its academies'.
 */
export interface PolicyScope {
  kind: "tenant" | "academy" | "piece" | "delivery";
  id: string;
  /** Only in the `kind` layer: the PieceKind the value is for. */
  pieceKind?: string;
  /** Only on a piece, and always there: the tenant whose value it is. Tenants share pieces, never their policy. */
  tenant?: string;
}

/** One value in one layer. Never overwritten: a change is a new setting that replaces the previous one from a date. */
export interface PolicySetting {
  id?: number;
  point: string;
  layer: Exclude<PolicyLayer, "default">;
  scope: PolicyScope;
  value: unknown;
  locked: boolean;
  set_by: string;
  effective_from: string;
}

/** The concrete scopes and anchors of each layer for one request, built from its Delivery (and the path to the piece). */
export interface PolicyChain {
  tenant: string;
  academy: string | null;
  /** The kinds of the whole chain, from the root to the piece, in that order. */
  kinds: string[];
  /** The piece decided on, by its id. */
  piece: string | null;
  delivery: string | null;
}

/** Where an EffectiveValue came from; whoever decides with it keeps it with the decision. */
export interface PolicyTrace {
  point: string;
  value: unknown;
  layer: PolicyLayer;
  scope: PolicyScope | null;
  set_by: string | null;
  effective_from: string | null;
  /** The lock that decided, when the value comes from one: no inner layer could change it. */
  lock: { layer: PolicyLayer; scope: PolicyScope; set_by: string; effective_from: string } | null;
}

export interface EffectiveValue<T = unknown> {
  value: T;
  trace: PolicyTrace;
}

/** Why a setting can't be made: a layer the point doesn't declare, or a lock on a point that isn't lockable. */
export function settingIssue(point: PolicyPoint, s: Pick<PolicySetting, "layer" | "scope" | "locked">): string | null {
  if (!layerDeclared(point, s.layer)) return `${point.name} can't be set in the ${s.layer} layer.`;
  if (s.locked && !point.lockable) return `${point.name} is not lockable.`;
  if ((s.layer === "kind") !== (s.scope.pieceKind !== undefined)) return "Only the kind layer names a PieceKind, and it always does.";
  if ((s.scope.kind === "piece") !== (s.scope.tenant !== undefined)) return "Only a piece names the tenant whose value it is, and it always does.";
  if (s.layer === "kind" ? s.scope.kind !== "tenant" && s.scope.kind !== "academy" : s.scope.kind !== s.layer) {
    return `A ${s.layer} value can't be set on a ${s.scope.kind}.`;
  }
  return null;
}

/**
 * The value that applies: the innermost layer with a value, unless an outer layer locked it. Settings in a layer the
 * point doesn't declare are ignored, and so is a lock on a point that isn't lockable; a setting counts from its
 * `effective_from`, so asking `asOf` a date answers with the value that held then.
 */
export function resolvePolicy<T>(point: PolicyPoint<T>, chain: PolicyChain, settings: PolicySetting[], asOf: string): EffectiveValue<T> {
  let trace: PolicyTrace = { point: point.name, value: point.default, layer: "default", scope: null, set_by: null, effective_from: null, lock: null };
  for (const anchor of anchors(point, chain)) {
    const current = settings
      .filter((s) => s.point === point.name && s.layer === anchor.layer && sameScope(s.scope, anchor.scope) && s.effective_from <= asOf)
      .sort((a, b) => a.effective_from.localeCompare(b.effective_from) || (a.id ?? 0) - (b.id ?? 0))
      .at(-1);
    if (!current) continue;
    const locked = current.locked && point.lockable;
    trace = {
      point: point.name,
      value: current.value,
      layer: current.layer,
      scope: current.scope,
      set_by: current.set_by,
      effective_from: current.effective_from,
      lock: locked ? { layer: current.layer, scope: current.scope, set_by: current.set_by, effective_from: current.effective_from } : null,
    };
    if (locked) break; // the outermost lock wins: nothing inside it counts
  }
  return { value: trace.value as T, trace };
}

/** The scopes to look at, from the outside in. In the kind layer, each kind's tenant value, then its academy's. */
function anchors(point: PolicyPoint, chain: PolicyChain): { layer: Exclude<PolicyLayer, "default">; scope: PolicyScope }[] {
  const out: { layer: Exclude<PolicyLayer, "default">; scope: PolicyScope }[] = [];
  const add = (layer: Exclude<PolicyLayer, "default">, scope: PolicyScope) => {
    if (layerDeclared(point, layer)) out.push({ layer, scope });
  };
  add("tenant", { kind: "tenant", id: chain.tenant });
  if (chain.academy) add("academy", { kind: "academy", id: chain.academy });
  for (const pieceKind of chain.kinds) {
    add("kind", { kind: "tenant", id: chain.tenant, pieceKind });
    if (chain.academy) add("kind", { kind: "academy", id: chain.academy, pieceKind });
  }
  if (chain.piece) add("piece", { kind: "piece", id: chain.piece, tenant: chain.tenant });
  if (chain.delivery) add("delivery", { kind: "delivery", id: chain.delivery });
  return out;
}

/**
 * The chain of a learning request. Its Delivery gives the tenant, the academy and the root; the path goes from the
 * root down to the piece: the program's kind, the module's (a tenant's PieceKind such as "final-exam"), then the
 * activity's. Without a unit the request is about the root itself, and the piece layer doesn't take part.
 */
export function requestChain(delivery: Delivery, program: Program, unit: Unit | null): PolicyChain {
  const module = unit ? program.modules.find((m) => m.slug === unit.module) : undefined;
  const kinds = [program.kind, module?.kind, unit?.source?.activity_kind].filter((k): k is string => Boolean(k));
  return { tenant: delivery.tenant_id, academy: delivery.academy_id, kinds, piece: unit ? pieceId(unit) : null, delivery: delivery.id };
}

/**
 * The chain of a governance point (accept, delegate, propose): the piece's own unit, never a learner's path.
 * The tenant, the owning academy, the piece's kinds and the piece itself; no Delivery takes part, and the programs
 * that compose the piece don't count.
 */
export function unitChain(tenant: string, academy: string | null, kinds: string[], piece: string): PolicyChain {
  return { tenant, academy, kinds, piece, delivery: null };
}

/** A piece's identity, never a version: adopting a new version can't erase a policy anchored to it. */
export function pieceId(unit: Unit): string {
  return unit.source ? `${unit.source.package}/${unit.source.activity}` : `${unit.ref.package}/${unit.ref.step}`;
}

function layerDeclared(point: PolicyPoint, layer: PolicyLayer): boolean {
  if (layer === "default") return false;
  return layer === "delivery" ? point.deliveryAdjustable : point.layers.includes(layer);
}

function sameScope(a: PolicyScope, b: PolicyScope): boolean {
  return a.kind === b.kind && a.id === b.id && (a.pieceKind ?? null) === (b.pieceKind ?? null) && (a.tenant ?? null) === (b.tenant ?? null);
}

/**
 * The closed catalog of points: each owner context declares its own in code, complete, once. Organization keeps
 * them and resolves them; it never interprets another context's value.
 */
export class PolicyRegistry {
  private readonly points = new Map<string, PolicyPoint>();

  declare<T>(point: PolicyPoint<T>): PolicyPoint<T> {
    if (!POLICY_POINT_NAME.test(point.name)) throw new Error(`Policy point "${point.name}" must be named <context>.<point> in camelCase.`);
    if (this.points.has(point.name)) throw new Error(`Policy point "${point.name}" is declared twice.`);
    const unknown = point.layers.filter((l: PolicyLayer) => !POLICY_LAYERS.includes(l) || l === "default" || l === "delivery");
    if (unknown.length) throw new Error(`Policy point "${point.name}" declares layers it can't: ${unknown.join(", ")}.`);
    this.points.set(point.name, point as PolicyPoint);
    return point;
  }

  get(name: string): PolicyPoint | undefined {
    return this.points.get(name);
  }

  all(): PolicyPoint[] {
    return [...this.points.values()];
  }
}

/** The platform's points. Each owner context declares its own here, next to the code that uses it. */
export const POLICY_POINTS = new PolicyRegistry();

// Display -----------------------------------------------------------------------------------------

/** The names a trace needs to be read by a person, resolved by the core (the domain does no lookups). */
export interface PolicyNames {
  /** The point's name for people ("Política de IA"). */
  point: string;
  /** The request's tenant: every value in its chain is this tenant's. */
  tenant: string;
  academy: string | null;
  /** The PieceKind's name in the reader's language ("Examen final"). */
  pieceKind: string | null;
  delivery: string | null;
  piece: string | null;
}

/** Where a value came from, ready to show: a card or a page only renders it. */
export interface PolicyTraceDisplay {
  point: string;
  point_label: string;
  layer: PolicyLayer;
  layer_label: string;
  /** Who the value belongs to, by name: the tenant, and inside it the academy, the PieceKind, the group, the piece. */
  scope: { tenant: string; academy: string | null; piece_kind: string | null; delivery: string | null; piece: string | null };
  /** Whose decision it is: the scope that set it ("Facultad de Ingeniería"), or LearnPack for the default. */
  decided_by: string;
  set_by: string | null;
  effective_from: string | null;
  /** No inner layer (the group's included) could change it. */
  locked: boolean;
  /** "Política de IA · Examen final · Facultad de Ingeniería · bloqueada". */
  summary: string;
  /** The reader's language (dates are written in it) and the words that frame the trace in it. */
  language: string;
  labels: PolicyTraceLabels;
}

/** The terms a trace is shown with ("Decide", "Nivel"…), in the reader's language. */
export interface PolicyTraceLabels {
  decided_by: string;
  level: string;
  scope: string;
  set_by: string;
  since: string;
  locked: string;
  locked_tip: string;
  /** Who decides a default: "LearnPack (valor por defecto)". */
  default_decider: string;
}

const TRACE_LABELS: Record<"es" | "en", PolicyTraceLabels> = {
  es: {
    decided_by: "Decide",
    level: "Nivel",
    scope: "Ámbito",
    set_by: "Fijada por",
    since: "Desde",
    locked: "Bloqueada",
    locked_tip: "Ningún nivel interior puede cambiarla, tampoco tu grupo.",
    default_decider: "LearnPack (valor por defecto)",
  },
  en: {
    decided_by: "Decided by",
    level: "Level",
    scope: "Scope",
    set_by: "Set by",
    since: "Since",
    locked: "Locked",
    locked_tip: "No inner level can change it, your group included.",
    default_decider: "LearnPack (default)",
  },
};

const LAYER_LABEL: Record<PolicyLayer, { es: string; en: string }> = {
  default: { es: "valor por defecto", en: "default" },
  tenant: { es: "institución", en: "institution" },
  academy: { es: "academia", en: "academy" },
  kind: { es: "tipo de pieza", en: "kind of piece" },
  piece: { es: "pieza", en: "piece" },
  delivery: { es: "grupo", en: "group" },
};

/** A trace as people read it, in their language. Names come from the core; nothing here looks anything up. */
export function describeTrace(trace: PolicyTrace, names: PolicyNames, language: string): PolicyTraceDisplay {
  const en = language.startsWith("en");
  const scope = trace.scope;
  const academy = scope?.kind === "academy" ? names.academy : null;
  const pieceKind = trace.layer === "kind" ? names.pieceKind ?? scope?.pieceKind ?? null : null;
  const delivery = scope?.kind === "delivery" ? names.delivery : null;
  const piece = scope?.kind === "piece" ? names.piece ?? (en ? "this piece" : "esta pieza") : null;
  const decidedBy = trace.layer === "default" ? "LearnPack" : (academy ?? delivery ?? names.tenant);
  const locked = trace.lock !== null;
  const parts = [
    names.point,
    pieceKind,
    piece,
    trace.layer === "default" ? (en ? "LearnPack's default" : "valor por defecto de LearnPack") : delivery ? (en ? `group ${delivery}` : `grupo ${delivery}`) : decidedBy,
    locked ? (en ? "locked" : "bloqueada") : null,
  ].filter((p): p is string => Boolean(p));
  return {
    point: trace.point,
    point_label: names.point,
    layer: trace.layer,
    layer_label: LAYER_LABEL[trace.layer][en ? "en" : "es"],
    scope: { tenant: names.tenant, academy, piece_kind: pieceKind, delivery, piece },
    decided_by: decidedBy,
    set_by: trace.set_by,
    effective_from: trace.effective_from,
    locked,
    summary: parts.join(" · "),
    language: en ? "en" : "es",
    labels: TRACE_LABELS[en ? "en" : "es"],
  };
}
