// The policy a run happened under, for its meta: what the tutor was allowed on the scenario's unit, with the trace
// of where that came from, and a short hash of everything the tenant had set (two runs with the same hash ran under
// the same policy).
import { createHash } from "node:crypto";
import type { LearningCore } from "../../src/core/learning.js";
import { ALLOWED_ASSISTANCE, assistanceKindLabel, type AssistanceKind } from "../../src/domain/assistance.js";
import { POLICY_POINTS, type PolicySetting, type PolicyTrace } from "../../src/domain/policy.js";

export interface RunPolicy {
  point: string;
  /** The unit it was read on; null: the program as a whole. */
  unit: string | null;
  value: unknown;
  /** The value in the viewer's words (Spanish), kind by kind. */
  labels: string[];
  locked: boolean;
  trace: PolicyTrace;
}

export function runPolicy(core: LearningCore, run: { learner: string; program: string }, unit: string | null): RunPolicy {
  const { value, trace } = core.effectivePolicy(ALLOWED_ASSISTANCE, { learner: run.learner, program: run.program, unit: unit ?? undefined });
  const labels = value.map((k: AssistanceKind) => assistanceKindLabel(k, "es"));
  return { point: ALLOWED_ASSISTANCE.name, unit, value, labels, locked: trace.lock !== null, trace };
}

/** Every setting a tenant has made, on any declared point, in any of its scopes. */
export function tenantPolicySettings(core: LearningCore, tenant: string): PolicySetting[] {
  const academies = new Set(core.store.academies(tenant).map((a) => a.id));
  const owns = (s: PolicySetting): boolean => {
    switch (s.scope.kind) {
      case "tenant":
        return s.scope.id === tenant;
      case "academy":
        return academies.has(s.scope.id);
      case "piece":
        return s.scope.tenant === tenant;
      case "delivery":
        return core.store.getDelivery(s.scope.id)?.tenant_id === tenant;
    }
  };
  return POLICY_POINTS.all().flatMap((p) => core.store.policySettings(p.name).filter(owns));
}

/**
 * A short, stable hash of a tenant's settings: what they say, not their row ids or dates (a seeded setting is dated
 * relative to the day the run was seeded, so two runs under the same policy still hash the same).
 */
export function policyHash(settings: PolicySetting[]): string {
  const lines = settings
    .map(({ id: _id, effective_from: _from, ...s }) => canonical(s))
    .sort()
    .join("\n");
  return createHash("sha256").update(lines).digest("hex").slice(0, 12);
}

/** JSON with every object's keys in order, so the same setting always reads the same. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value).filter(([, v]) => v !== undefined).sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}
