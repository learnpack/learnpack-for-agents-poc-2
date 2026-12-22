import { describe, expect, it } from "vitest";
import { PolicyRegistry, resolvePolicy, settingIssue, type PolicyChain, type PolicyPoint, type PolicySetting } from "../src/domain/policy.js";

// Points declared here, for the tests only: the platform's own are declared by their owner contexts.
const points = new PolicyRegistry();
const help = points.declare<string[]>({
  name: "testing.allowedHelp",
  meaning: "Which kinds of help a tutor may give.",
  default: ["explain"],
  layers: ["tenant", "academy", "kind", "piece"],
  lockable: true,
  deliveryAdjustable: true,
});
const tenantOnly = points.declare<number>({
  name: "testing.retentionDays",
  meaning: "How long something is kept.",
  default: 0,
  layers: ["tenant"],
  lockable: false,
  deliveryAdjustable: false,
});

const CHAIN: PolicyChain = {
  tenant: "universidad-demo",
  academy: "facultad-ingenieria",
  kinds: ["course", "final-exam", "exercise"],
  piece: "python-functions-programming-exercises/function-that-returns",
  delivery: "programacion-1-2026-2",
};
const NOW = "2026-10-01T12:00:00.000Z";

let nextId = 1;
function setting(s: Partial<PolicySetting> & Pick<PolicySetting, "layer" | "scope" | "value">, point: PolicyPoint = help): PolicySetting {
  return { id: nextId++, point: point.name, locked: false, set_by: "staff", effective_from: "2026-01-01T00:00:00.000Z", ...s };
}
const tenant = (value: unknown, extra: Partial<PolicySetting> = {}) => setting({ layer: "tenant", scope: { kind: "tenant", id: "universidad-demo" }, value, ...extra });
const academy = (value: unknown, extra: Partial<PolicySetting> = {}) => setting({ layer: "academy", scope: { kind: "academy", id: "facultad-ingenieria" }, value, ...extra });
const kind = (pieceKind: string, value: unknown, extra: Partial<PolicySetting> = {}) =>
  setting({ layer: "kind", scope: { kind: "academy", id: "facultad-ingenieria", pieceKind }, value, ...extra });
const piece = (value: unknown, extra: Partial<PolicySetting> = {}) => setting({ layer: "piece", scope: { kind: "piece", id: CHAIN.piece!, tenant: CHAIN.tenant }, value, ...extra });
const delivery = (value: unknown, extra: Partial<PolicySetting> = {}) => setting({ layer: "delivery", scope: { kind: "delivery", id: CHAIN.delivery! }, value, ...extra });

describe("resolvePolicy", () => {
  it("answers with the neutral default when no layer sets a value, and says so in the trace", () => {
    expect(resolvePolicy(help, CHAIN, [], NOW)).toEqual({
      value: ["explain"],
      trace: { point: "testing.allowedHelp", value: ["explain"], layer: "default", scope: null, set_by: null, effective_from: null, lock: null },
    });
  });

  it("takes the innermost layer that has a value", () => {
    const settings = [tenant(["explain", "write_code"]), academy(["explain", "hint"]), piece(["hint"], { set_by: "prof-garcia" })];
    const { value, trace } = resolvePolicy(help, CHAIN, settings, NOW);
    expect(value).toEqual(["hint"]);
    expect(trace).toMatchObject({ layer: "piece", scope: { kind: "piece", id: CHAIN.piece, tenant: CHAIN.tenant }, set_by: "prof-garcia", lock: null });
  });

  it("reads a value on a shared piece only for the tenant that set it", () => {
    const theirs = setting({ layer: "piece", scope: { kind: "piece", id: CHAIN.piece!, tenant: "4geeks" }, value: ["write_code"], locked: true });
    expect(resolvePolicy(help, CHAIN, [theirs], NOW).trace).toMatchObject({ value: ["explain"], layer: "default", lock: null });
    expect(resolvePolicy(help, { ...CHAIN, tenant: "4geeks", academy: null }, [theirs], NOW).trace).toMatchObject({ value: ["write_code"], layer: "piece" });
  });

  it("lets an outer lock win over every inner layer, the Delivery included, and names the lock", () => {
    const settings = [tenant(["explain", "write_code"], { locked: true, set_by: "rector" }), academy(["hint"]), piece(["write_code"]), delivery(["write_code", "hint"])];
    const { value, trace } = resolvePolicy(help, CHAIN, settings, NOW);
    expect(value).toEqual(["explain", "write_code"]);
    expect(trace).toMatchObject({ layer: "tenant", set_by: "rector", lock: { layer: "tenant", scope: { kind: "tenant", id: "universidad-demo" }, set_by: "rector" } });
  });

  it("takes the outermost lock when two layers lock", () => {
    const settings = [academy(["hint"], { locked: true }), kind("final-exam", ["explain"], { locked: true })];
    expect(resolvePolicy(help, CHAIN, settings, NOW).trace).toMatchObject({ value: ["hint"], layer: "academy", lock: { layer: "academy" } });
  });

  it("ignores a setting whose effective_from is still in the future, and answers asOf a past date", () => {
    const settings = [tenant(["explain"], { effective_from: "2026-01-01T00:00:00.000Z" }), tenant(["explain", "write_code"], { effective_from: "2026-12-01T00:00:00.000Z" })];
    expect(resolvePolicy(help, CHAIN, settings, NOW).value).toEqual(["explain"]);
    expect(resolvePolicy(help, CHAIN, settings, "2026-12-02T00:00:00.000Z").value).toEqual(["explain", "write_code"]);
    // Append-only: the later of two settings in the same scope replaces the earlier one from its date.
    const changed = [tenant(["a"], { effective_from: "2026-02-01T00:00:00.000Z" }), tenant(["b"], { effective_from: "2026-03-01T00:00:00.000Z" })];
    expect(resolvePolicy(help, CHAIN, changed, NOW).trace).toMatchObject({ value: ["b"], effective_from: "2026-03-01T00:00:00.000Z" });
    expect(resolvePolicy(help, CHAIN, changed, "2026-02-15T00:00:00.000Z").value).toEqual(["a"]);
  });

  it("ignores a value in a layer the point doesn't declare, and a lock on a point that isn't lockable", () => {
    const academyValue = setting({ layer: "academy", scope: { kind: "academy", id: "facultad-ingenieria" }, value: 30 }, tenantOnly);
    expect(resolvePolicy(tenantOnly, CHAIN, [academyValue], NOW).trace).toMatchObject({ value: 0, layer: "default" });
    const lockedTenant = setting({ layer: "tenant", scope: { kind: "tenant", id: "universidad-demo" }, value: 90, locked: true }, tenantOnly);
    expect(resolvePolicy(tenantOnly, CHAIN, [lockedTenant], NOW).trace).toMatchObject({ value: 90, layer: "tenant", lock: null });
  });

  it("walks the kinds from the root to the piece: the innermost kind wins unless an outer kind locks", () => {
    const outer = kind("final-exam", ["explain"]);
    const inner = kind("exercise", ["explain", "write_code"]);
    expect(resolvePolicy(help, CHAIN, [inner, outer], NOW).trace).toMatchObject({ value: ["explain", "write_code"], scope: { pieceKind: "exercise" } });
    const lockedOuter = kind("final-exam", ["explain"], { locked: true });
    expect(resolvePolicy(help, CHAIN, [inner, lockedOuter], NOW).trace).toMatchObject({
      value: ["explain"],
      layer: "kind",
      lock: { layer: "kind", scope: { kind: "academy", id: "facultad-ingenieria", pieceKind: "final-exam" } },
    });
    // A kind that isn't in the chain doesn't count, and a kind outside its tenant's or academy's scope neither.
    expect(resolvePolicy(help, CHAIN, [kind("project", ["hint"])], NOW).trace.layer).toBe("default");
    const elsewhere = setting({ layer: "kind", scope: { kind: "tenant", id: "4geeks", pieceKind: "final-exam" }, value: ["hint"] });
    expect(resolvePolicy(help, CHAIN, [elsewhere], NOW).trace.layer).toBe("default");
  });

  it("has a delivery layer only for points the staff may adjust in a Delivery", () => {
    expect(resolvePolicy(help, CHAIN, [academy(["explain"]), delivery(["hint"])], NOW).trace).toMatchObject({ value: ["hint"], layer: "delivery" });
    const notAdjustable = points.declare<string[]>({ ...help, name: "testing.fixedHelp", deliveryAdjustable: false });
    const settings = [academy(["explain"]), delivery(["hint"])].map((s) => ({ ...s, point: notAdjustable.name }));
    expect(resolvePolicy(notAdjustable, CHAIN, settings, NOW).trace).toMatchObject({ value: ["explain"], layer: "academy" });
    // Without a Delivery (an author checking their piece) the delivery layer doesn't take part either.
    expect(resolvePolicy(help, { ...CHAIN, delivery: null }, [delivery(["hint"])], NOW).trace.layer).toBe("default");
  });
});

describe("policy settings and points", () => {
  it("refuses a setting in an undeclared layer, a lock on a point that isn't lockable, a kind without its PieceKind and a piece without its tenant", () => {
    expect(settingIssue(tenantOnly, { layer: "academy", scope: { kind: "academy", id: "x" }, locked: false })).toMatch(/academy layer/);
    expect(settingIssue(tenantOnly, { layer: "tenant", scope: { kind: "tenant", id: "x" }, locked: true })).toMatch(/not lockable/);
    expect(settingIssue(tenantOnly, { layer: "delivery", scope: { kind: "delivery", id: "x" }, locked: false })).toMatch(/delivery layer/);
    expect(settingIssue(help, { layer: "kind", scope: { kind: "academy", id: "x" }, locked: false })).toMatch(/PieceKind/);
    expect(settingIssue(help, { layer: "piece", scope: { kind: "tenant", id: "x" }, locked: false })).toMatch(/piece value/);
    expect(settingIssue(help, { layer: "piece", scope: { kind: "piece", id: "pkg/step" }, locked: false })).toMatch(/tenant/);
    expect(settingIssue(help, { layer: "piece", scope: { kind: "piece", id: "pkg/step", tenant: "4geeks" }, locked: false })).toBeNull();
    expect(settingIssue(help, { layer: "kind", scope: { kind: "tenant", id: "x", pieceKind: "final-exam" }, locked: true })).toBeNull();
  });

  it("declares each point once, named <context>.<point>, only in layers it can have", () => {
    const registry = new PolicyRegistry();
    registry.declare({ ...help });
    expect(() => registry.declare({ ...help })).toThrow(/twice/);
    expect(() => registry.declare({ ...help, name: "allowedHelp" })).toThrow(/<context>.<point>/);
    expect(() => registry.declare({ ...help, name: "testing.other", layers: ["delivery" as never] })).toThrow(/layers/);
    expect(registry.get("testing.allowedHelp")?.default).toEqual(["explain"]);
  });
});
