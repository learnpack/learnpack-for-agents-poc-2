import { beforeAll, describe, expect, it } from "vitest";
import { findUnit } from "../src/domain/content.js";
import { IMPACT_MEASUREMENT, measureImpact } from "../src/domain/impact.js";
import { POLICY_POINTS, type EffectiveValue, type PolicyTrace } from "../src/domain/policy.js";
import {
  AGENT_ACCEPTANCE_BLOCKED,
  computedMinimumClass,
  decideAcceptance,
  diffIsEmpty,
  DISTINCT_ACCEPTOR,
  shadowDelegation,
  SIGNAL_DATA_USE,
  type AcceptanceDelegation,
  type AcceptanceInput,
  type QuizDiff,
  type QuizQuestionState,
} from "../src/domain/proposals.js";
import { usageSignals } from "../src/domain/signals.js";
import type { Evidence, Program, Unit } from "../src/domain/types.js";
import { PROGRAM, testContent } from "./helpers.js";

const q = (id: string, accepted: number[], prompt = `Prompt ${id}`, options = ["A", "B", "C"]): QuizQuestionState => ({ id, prompt, options, accepted });
const diff = (before: QuizQuestionState[], after: QuizQuestionState[], removed?: string[]): QuizDiff => ({ kind: "quiz", language: "es", before, after, removed });

describe("content governance points", () => {
  it("declares content.distinctAcceptor as the model says: on, unit layers, lockable, never by Delivery", () => {
    expect(POLICY_POINTS.get("content.distinctAcceptor")).toBe(DISTINCT_ACCEPTOR);
    expect(DISTINCT_ACCEPTOR).toMatchObject({ default: true, layers: ["tenant", "academy", "kind", "piece"], lockable: true, deliveryAdjustable: false });
    expect(POLICY_POINTS.get("content.acceptanceDelegations")).toMatchObject({ default: [], lockable: false, deliveryAdjustable: false });
    expect(AGENT_ACCEPTANCE_BLOCKED).toMatchObject({ default: false, lockable: true, deliveryAdjustable: false });
    expect(POLICY_POINTS.get("content.signalDataUse")).toBe(SIGNAL_DATA_USE);
    expect(SIGNAL_DATA_USE).toMatchObject({ default: { minGroup: 5 }, layers: ["tenant"], lockable: false });
    // Assessment's point: whether it may re-run submissions for an ImpactReport.
    expect(POLICY_POINTS.get("assessment.impactMeasurement")).toBe(IMPACT_MEASUREMENT);
    expect(IMPACT_MEASUREMENT).toMatchObject({ default: true, layers: ["tenant"], lockable: true, deliveryAdjustable: false });
  });
});

describe("computedMinimumClass", () => {
  const before = [q("q1", [2]), q("q2", [3])];
  it("text alone is editorial at least", () => {
    expect(computedMinimumClass(diff(before, [q("q1", [2], "Otra forma de preguntarlo")]))).toBe("editorial");
    expect(computedMinimumClass(diff(before, [q("q1", [2], "Prompt q1", ["A", "B", "Otra C"])]))).toBe("editorial");
  });
  it("a key that accepts more is favorable; one that accepts less or other options is unfavorable", () => {
    expect(computedMinimumClass(diff(before, [q("q1", [1, 2])]))).toBe("favorable_correction");
    expect(computedMinimumClass(diff([q("q1", [1, 2])], [q("q1", [2])]))).toBe("unfavorable_correction");
    expect(computedMinimumClass(diff(before, [q("q1", [3])]))).toBe("unfavorable_correction");
    // The weightiest question decides.
    expect(computedMinimumClass(diff(before, [q("q1", [1, 2]), q("q2", [1])]))).toBe("unfavorable_correction");
  });
  it("adding or removing questions (or options) is a requirement change", () => {
    expect(computedMinimumClass(diff(before, [q("q3", [1])]))).toBe("requirement_change");
    expect(computedMinimumClass(diff(before, [], ["q2"]))).toBe("requirement_change");
    expect(computedMinimumClass(diff(before, [q("q1", [2], "Prompt q1", ["A", "B", "C", "D"])]))).toBe("requirement_change");
  });
  it("knows an empty diff", () => {
    expect(diffIsEmpty(diff(before, [q("q1", [2])]))).toBe(true);
    expect(diffIsEmpty(diff(before, [q("q1", [2], "x")]))).toBe(false);
  });
});

describe("decideAcceptance", () => {
  const trace = (point: string, value: unknown): PolicyTrace => ({ point, value, layer: "default", scope: null, set_by: null, effective_from: null, lock: null });
  const value = <T>(point: string, v: T): EffectiveValue<T> => ({ value: v, trace: trace(point, v) });
  const delegation = (mode: AcceptanceDelegation["mode"], classes: AcceptanceDelegation["classes"] = ["editorial", "clarification"]): AcceptanceDelegation => ({
    id: `dlg_${mode}`,
    tenant_id: "t",
    name: "Clarifications",
    scope: { kind: "academy", id: "a" },
    classes,
    causes: ["error", "world_change", "improvement"],
    mode,
    created_by: "admin",
    created_at: "2026-10-01T00:00:00Z",
  });
  const input = (over: Partial<AcceptanceInput> = {}): AcceptanceInput => ({
    proposal: { status: "submitted", cause: "improvement", minimum_class: "editorial", proposer: "ines", co_proposers: [], proposer_actor: "agent:creator-agent", generator_agent: "creator-agent" },
    acceptor: { kind: "user", user: "julian" },
    confirmedClass: "clarification",
    distinctAcceptor: value("content.distinctAcceptor", true),
    agentAcceptanceBlocked: value("content.agentAcceptanceBlocked", false),
    delegations: [],
    ...over,
  });
  const agent = { kind: "agent" as const, agent: "agent:content-reviewer", service_grant: "sg_1" };

  it("lets another person accept, with both traces", () => {
    const d = decideAcceptance(input());
    expect(d).toMatchObject({ decision: "accepted", trace: { distinct_acceptor: { point: "content.distinctAcceptor" }, confirmed_class: "clarification", delegation: null } });
  });
  it("refuses the proposer (and a co-proposer) while distinctAcceptor holds, and lets them when it doesn't", () => {
    expect(decideAcceptance(input({ acceptor: { kind: "user", user: "ines" } }))).toMatchObject({ decision: "denied", reason: "sameAsProposer" });
    const co = input({ acceptor: { kind: "user", user: "julian" }, proposal: { ...input().proposal, co_proposers: ["julian"] } });
    expect(decideAcceptance(co)).toMatchObject({ decision: "denied", reason: "sameAsProposer" });
    expect(decideAcceptance(input({ acceptor: { kind: "user", user: "ines" }, distinctAcceptor: value("content.distinctAcceptor", false) }))).toMatchObject({ decision: "accepted" });
  });
  it("never confirms below the computed minimum", () => {
    const d = decideAcceptance(input({ proposal: { ...input().proposal, minimum_class: "favorable_correction" }, confirmedClass: "clarification" }));
    expect(d).toMatchObject({ decision: "denied", reason: "classBelowMinimum" });
  });
  it("an agent needs an active delegation covering class and cause", () => {
    expect(decideAcceptance(input({ acceptor: agent }))).toMatchObject({ decision: "denied", reason: "noDelegation" });
    expect(decideAcceptance(input({ acceptor: agent, delegations: [delegation("shadow")] }))).toMatchObject({ decision: "denied", reason: "delegationNotActive" });
    expect(decideAcceptance(input({ acceptor: agent, delegations: [delegation("paused")] }))).toMatchObject({ decision: "denied", reason: "delegationNotActive" });
    expect(decideAcceptance(input({ acceptor: agent, delegations: [delegation("active", ["editorial"])] }))).toMatchObject({ decision: "denied", reason: "noDelegation" });
    expect(decideAcceptance(input({ acceptor: agent, delegations: [delegation("active")] }))).toMatchObject({
      decision: "accepted",
      trace: { delegation: { id: "dlg_active", mode: "active" } },
    });
  });
  it("an agent never accepts a proposal it sent or generated, even under an active delegation", () => {
    const own = { kind: "agent" as const, agent: "agent:creator-agent", service_grant: "sg_2" };
    expect(decideAcceptance(input({ acceptor: own, delegations: [delegation("active")] }))).toMatchObject({ decision: "denied", reason: "sameAsProposer" });
    const sent = input({ acceptor: agent, delegations: [delegation("active")], proposal: { ...input().proposal, proposer_actor: "agent:content-reviewer", generator_agent: null } });
    expect(decideAcceptance(sent)).toMatchObject({ decision: "denied", reason: "sameAsProposer" });
  });
  it("a restriction beats a delegation", () => {
    const d = decideAcceptance(input({ acceptor: agent, delegations: [delegation("active")], agentAcceptanceBlocked: value("content.agentAcceptanceBlocked", true) }));
    expect(d).toMatchObject({ decision: "denied", reason: "agentAcceptanceBlocked" });
  });
  it("only a submitted proposal is accepted", () => {
    expect(decideAcceptance(input({ proposal: { ...input().proposal, status: "draft" } }))).toMatchObject({ decision: "denied", reason: "notSubmitted" });
  });
  it("a shadow delegation only says what it would have accepted", () => {
    expect(shadowDelegation([delegation("shadow")], "clarification", "improvement")?.id).toBe("dlg_shadow");
    expect(shadowDelegation([delegation("active")], "clarification", "improvement")).toBeNull();
  });
});

let nextId = 1;
const attempt = (learner: string, ref: string, wrong: number[], answers: Record<number, number> = {}, at = "2026-09-01T00:00:00Z"): Evidence => ({
  id: nextId++,
  learner_id: learner,
  unit_slug: "tipos-de-datos",
  kind: "quiz_attempt",
  passed: wrong.length <= 1,
  score: (5 - wrong.length) / 5,
  detail: { wrong, answers },
  source: "seed",
  created_at: at,
  content_ref: ref,
});

describe("usageSignals", () => {
  const ids = (ref: string) => (ref === "p@1.0.0/a@1.0.0" ? ["q1", "q2", "q3"] : null);
  it("raises a question failed by half or more, from the minimum group up, with the options chosen instead and no identities", () => {
    const evidence = ["a", "b", "c", "d", "e"].map((l, i) => attempt(l, "p@1.0.0/a@1.0.0", i < 3 ? [3] : [], { 3: i === 0 ? 3 : 1 }));
    const signals = usageSignals(evidence, ids, 5);
    expect(signals).toEqual([{ content_ref: "p@1.0.0/a@1.0.0", question_id: "q3", question_n: 3, learners: 5, failed: 3, rate: 0.6, wrong_options: { "1": 2, "3": 1 } }]);
    expect(JSON.stringify(signals)).not.toMatch(/"a"|"b"/);
  });
  it("stays silent under the minimum group, and counts each learner's first attempt only", () => {
    const four = ["a", "b", "c", "d"].map((l) => attempt(l, "p@1.0.0/a@1.0.0", [3]));
    expect(usageSignals(four, ids, 5)).toEqual([]);
    const retries = [...four, attempt("e", "p@1.0.0/a@1.0.0", []), ...four.map((e) => ({ ...e, id: nextId++, detail: { wrong: [] }, created_at: "2026-09-02T00:00:00Z" }))];
    expect(usageSignals(retries, ids, 5)[0]).toMatchObject({ learners: 5, failed: 4 });
  });
  it("leaves out versions whose questions it can't name", () => {
    expect(usageSignals(["a", "b", "c", "d", "e"].map((l) => attempt(l, "p@9.0.0/a@1.0.0", [1])), ids, 5)).toEqual([]);
  });
});

describe("measureImpact", () => {
  let program: Program;
  beforeAll(async () => {
    program = await testContent().loadProgram(PROGRAM);
  });

  it("grades stored answers again per Delivery, counts the population and withdraws no completion under the default policy", () => {
    const unit = findUnit(program, "tipos-de-datos") as Unit;
    const ref = "x@1.0.0/y@1.0.0";
    // q1 also accepting option 1 would let a learner who failed only q1 pass.
    const after = unit.quiz.map((qq) => (qq.n === 1 ? { ...qq, correct: [1, 2] } : qq));
    const passed = { ...attempt("p", ref, [], { 1: 2, 2: 3, 3: 2, 4: 2, 5: 3 }), passed: true };
    const failed = { ...attempt("f", ref, [3, 4], { 1: 2, 2: 3, 3: 1, 4: 1, 5: 3 }), passed: false };
    const nearly = { ...attempt("n", ref, [1, 2], { 1: 1, 2: 1, 3: 2, 4: 2, 5: 3 }), passed: false };
    const report = measureImpact({
      piece: "x/y",
      program,
      unit: "tipos-de-datos",
      contentRef: ref,
      after,
      learners: [
        { delivery: "d1", evidence: [passed] },
        { delivery: "d1", evidence: [failed] },
        { delivery: "d2", evidence: [nearly] },
        { delivery: "d2", evidence: [] },
      ],
    });
    expect(report).toEqual({
      piece: "x/y",
      content_ref: ref,
      deliveries: [
        { delivery: "d1", passes_that_would_fail: 0, fails_that_would_pass: 0 },
        { delivery: "d2", passes_that_would_fail: 0, fails_that_would_pass: 1 },
      ],
      learners_with_evidence: 3,
      completions_lost: 0,
    });
    // A key that rejects what passed: the pass would fail, and with the default policy (keep) nobody loses the completion.
    const stricter = unit.quiz.map((qq) => (qq.n === 3 ? { ...qq, correct: [1] } : qq.n === 2 ? { ...qq, correct: [1] } : qq));
    const strict = measureImpact({ piece: "x/y", program, unit: "tipos-de-datos", contentRef: ref, after: stricter, learners: [{ delivery: "d1", evidence: [passed] }] });
    expect(strict).toMatchObject({ deliveries: [{ passes_that_would_fail: 1 }], completions_lost: 0 });
  });
});
