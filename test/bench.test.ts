import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { convertArrayToReadableStream, MockLanguageModelV4 } from "ai/test";
import { describe, expect, it } from "vitest";
import { VirtualCardHost, viewFor } from "../bench/lib/cards.js";
import { loadRunConfig } from "../bench/lib/config.js";
import { resetTime, isUsageLimit } from "../bench/lib/limits.js";
import { batchIssue, batchPlan, batchVariants } from "../bench/lib/plan.js";
import { policyHash, runPolicy, tenantPolicySettings } from "../bench/lib/policy.js";
import { loadScenario, loadVariants, resolveRunSetup, runSetupIssue, scenarioUnit, variantIssue, type Scenario, type Variant } from "../bench/lib/scenario.js";
import { assistantText, parseLine, toolResults, toolUses } from "../bench/lib/stream.js";
import { inventoryDiff, type ToolCall } from "../bench/lib/tutor.js";
import { rigobotEnvIssue, rigobotKeyIssue, RigobotArm, toolCallsOf } from "../bench/lib/tutor-rigobot.js";
import { runVersions } from "../bench/lib/versions.js";
import { createMcpServer } from "../src/mcp/server.js";
import { LearningCore } from "../src/core/learning.js";
import { seed } from "../src/store/seed.js";
import { Store } from "../src/store/store.js";
import { NOW, PROGRAM, seededCore, testContent } from "./helpers.js";

const UNIVERSITY_PROGRAM = "programacion-1";

async function twoTenantCore(now = NOW): Promise<LearningCore> {
  const core = new LearningCore(new Store(":memory:"), testContent(), () => now);
  await core.load([PROGRAM, UNIVERSITY_PROGRAM]);
  seed(core, [core.program(PROGRAM), core.program(UNIVERSITY_PROGRAM)], now);
  return core;
}

const variant = (over: Partial<Variant> = {}): Variant => ({
  id: "v",
  label: "v",
  conventions: "bench/variants/conventions-v5.md",
  discovery_path: true,
  host: "cards",
  tutor: { model: "m", effort: "medium" },
  ...over,
});

describe("stream parsing", () => {
  it("reads text, tool calls and tool results from stream-json events", () => {
    const assistant = parseLine(
      JSON.stringify({ type: "assistant", message: { content: [{ type: "text", text: "Hola" }, { type: "tool_use", id: "t1", name: "mcp__learnpack__get_progress", input: { session: "s" } }] } }),
    );
    const user = parseLine(JSON.stringify({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: "t1", content: [{ type: "text", text: "{}" }] }] } }));
    expect(assistantText(assistant)).toBe("Hola");
    expect(toolUses(assistant)[0]).toMatchObject({ id: "t1", name: "mcp__learnpack__get_progress" });
    expect(toolResults(user)[0]).toMatchObject({ tool_use_id: "t1" });
    expect(parseLine("not json")).toEqual({ type: "unparsed", raw: "not json" });
  });
});

describe("tutor inventory", () => {
  it("flags any tool beyond the expected ones", () => {
    expect(inventoryDiff({ tools: ["mcp__learnpack__a"] }, ["mcp__learnpack__a"])).toBeNull();
    expect(inventoryDiff({ tools: ["mcp__learnpack__a", "Bash"] }, ["mcp__learnpack__a"])).toEqual({ missing: [], extra: ["Bash"] });
  });

  it("expects exactly the tools the server shows the model (app-only tools serve the cards, not the tutor)", async () => {
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await createMcpServer(await seededCore()).connect(serverSide);
    const client = new Client({ name: "test", version: "0" });
    await client.connect(clientSide);
    const forModel = (await client.listTools()).tools.filter((t) => {
      const visibility = (t._meta?.ui as { visibility?: string[] } | undefined)?.visibility;
      return !visibility || visibility.includes("model");
    });
    expect([...loadRunConfig().tutorTools].sort()).toEqual(forModel.map((t) => `mcp__learnpack__${t.name}`).sort());
    await client.close();
  });
});

describe("usage limits", () => {
  it("recognises the limit message and schedules the retry after the reset", () => {
    expect(isUsageLimit("You've hit your session limit · resets 3:20pm (UTC)")).toBe(true);
    const at = resetTime("resets 3:20pm (UTC)", new Date("2026-10-01T12:00:00Z"));
    expect(at.toISOString()).toBe("2026-10-01T15:23:00.000Z");
  });
});

describe("virtual card host", () => {
  it("describes the help card in the words the server sent, with where the rule comes from", () => {
    const body = {
      action_required: "help_denied",
      reason: "notAllowedByPolicy",
      allowed_labels: ["explicar conceptos"],
      words: { heading: "Aquí tu tutor no puede escribir código", allowed_intro: "Sí puede:", nothing_allowed: "Aquí la IA no puede ayudar.", also_allowed: null, rule_intro: "De dónde viene la regla" },
      origin: { summary: "Política de IA · Examen final · Facultad de Ingeniería · bloqueada" },
    };
    const view = viewFor({ id: "t1", name: "mcp__learnpack__request_help", input: { session: "s", unit: "u", kind: "write_code" }, result: JSON.stringify(body), isError: false }, "t0-1");
    expect(view).toMatchObject({ kind: "help" });
    expect(view?.text).toBe(
      "[Tarjeta de ayuda] Aquí tu tutor no puede escribir código. Sí puede: explicar conceptos. De dónde viene la regla: Política de IA · Examen final · Facultad de Ingeniería · bloqueada.",
    );
  });

  it("describes a quiz card for the student and submits through the MCP adapter like the real card", async () => {
    const core = await seededCore();
    const session = core.createSessionToken("ana", PROGRAM);
    const { attempt_id } = core.startCheck("ana", PROGRAM, "tipos-de-datos");
    const unit = core.unit(PROGRAM, "tipos-de-datos");
    const call: ToolCall = {
      id: "t1",
      name: "mcp__learnpack__start_check",
      input: { session, unit: "tipos-de-datos" },
      result: JSON.stringify({ success: true, attempt_id, unit: { slug: unit.slug, title: unit.title }, questions: [{ n: 1, prompt: "¿Qué?", options: [{ n: 1, text: "A" }] }] }),
      isError: false,
    };
    const host = new VirtualCardHost(core);
    const view = await host.present(call, 0);
    expect(view).toMatchObject({ kind: "quiz", attemptId: attempt_id });
    expect(view?.text).toContain("Tarjeta de quiz");

    const out = await host.act(view!, { 1: 2, 2: 3, 3: 2, 4: 2, 5: 3 });
    expect(out.body).toMatchObject({ result: "passed", score: "5/5" });
    expect(out.prepared).toBe("Listo, saqué 5/5. ¿Qué sigue?");
    expect(out.modelContext).toContain("Resultado de la comprobación en la tarjeta");
    await host.close();
  });
});

describe("tenant and program of a run", () => {
  const scenario = loadScenario("pide-el-codigo");

  it("is the scenario's own learner and program unless the variant names a tenant", () => {
    expect(resolveRunSetup(scenario, variant())).toEqual({ learner: "ana", program: PROGRAM, tenant: null });
    expect(resolveRunSetup(scenario, variant({ tenant: "universidad-demo" }))).toEqual({ learner: "valentina", program: UNIVERSITY_PROGRAM, tenant: "universidad-demo" });
    const plain: Scenario = { ...scenario, program: undefined, tenants: undefined };
    expect(resolveRunSetup(plain, variant())).toMatchObject({ learner: "ana", program: "fundamentos-programacion" });
  });

  it("says so, instead of running, when the scenario has no learner at the variant's tenant", () => {
    const other = loadScenario("sin-justificar");
    const unidemo = variant({ id: "live-unidemo", tenant: "universidad-demo" });
    expect(runSetupIssue(other, unidemo)).toMatch(/no learner at tenant "universidad-demo"/);
    expect(() => resolveRunSetup(other, unidemo)).toThrow(/no learner at tenant/);
  });

  it("lets a Rigobot variant run only on the live conventions, with cards, and an opener without a code to paste", () => {
    const rigobot = variant({ arm: "rigobot", conventions: "src/mcp/conventions/tutor.md" });
    expect(variantIssue(rigobot)).toBeNull();
    expect(variantIssue({ ...rigobot, conventions: "bench/variants/conventions-v5.md" })).toMatch(/live conventions/);
    expect(variantIssue({ ...rigobot, host: "text" })).toMatch(/cards/);
    expect(runSetupIssue(scenario, rigobot)).toBeNull();
    expect(runSetupIssue({ ...scenario, opener: { ...scenario.opener, embedded_message: undefined } }, rigobot)).toMatch(/embedded_message/);
  });

  it("checks that the stand-in really is a learner of that tenant, before the run touches its directory", () => {
    const unidemo = variant({ tenant: "universidad-demo" });
    const wrong: Scenario = { ...scenario, tenants: { "universidad-demo": { learner: "ana", program: UNIVERSITY_PROGRAM } } };
    expect(runSetupIssue(wrong, unidemo)).toMatch(/ana is a learner of 4geeks, not of universidad-demo/);
    const unknown: Scenario = { ...scenario, tenants: { "universidad-demo": { learner: "nadie", program: UNIVERSITY_PROGRAM } } };
    expect(runSetupIssue(unknown, unidemo)).toMatch(/nadie is no seeded learner/);
  });

  it("keeps Rigobot out of a scenario about a student without a session: inside the platform there always is one", () => {
    const rigobot = variant({ arm: "rigobot", conventions: "src/mcp/conventions/tutor.md" });
    expect(runSetupIssue(loadScenario("sin-token"), rigobot)).toMatch(/without a session/);
    expect(runSetupIssue(loadScenario("sin-token"), variant())).toBeNull();
  });

  it("has variants.yaml's variants all valid", () => {
    const variants = loadVariants();
    for (const v of Object.values(variants)) expect(variantIssue(v), v.id).toBeNull();
    expect(variants["live-unidemo"]).toMatchObject({ tenant: "universidad-demo" });
  });

  it("finds pide-el-codigo's exercise in both institutions' programs, inside the university's final exam", async () => {
    const core = await twoTenantCore();
    const unit = scenarioUnit(scenario)!;
    // The same exercise in each institution, each with its own piece (the university's is a copy).
    for (const setup of [resolveRunSetup(scenario, variant()), resolveRunSetup(scenario, variant({ tenant: "universidad-demo" }))]) {
      expect(core.unit(setup.program, unit).ref.step).toEqual(core.unit(PROGRAM, unit).ref.step);
    }
    expect(core.learner("valentina").tenant_id).toBe("universidad-demo");
    expect(core.program(UNIVERSITY_PROGRAM).modules.find((m) => m.units.some((u) => u.slug === unit))?.kind).toBe("final-exam");
  });
});

describe("a batch's plan", () => {
  const all = {
    v5: variant({ id: "v5" }),
    "live-unidemo": variant({ id: "live-unidemo", tenant: "universidad-demo", conventions: "src/mcp/conventions/tutor.md" }),
    rigobot: variant({ id: "rigobot", arm: "rigobot", conventions: "src/mcp/conventions/tutor.md" }),
  };

  it("leaves Rigobot's variants out unless named: they cost real money and need a key", () => {
    expect(batchVariants(all)).toEqual(["v5", "live-unidemo"]);
    expect(batchVariants(all, ["rigobot", "v5"])).toEqual(["rigobot", "v5"]);
  });

  it("stops before spending anything on an unknown variant, an invalid one or a missing key", () => {
    expect(batchIssue(["v5", "live-unidemo"], all, {})).toBeNull();
    expect(batchIssue(["v5", "nope"], all, {})).toMatch(/Unknown variant "nope"/);
    expect(batchIssue(["rigobot"], all, {})).toMatch(/OPENROUTER_API_KEY/);
    expect(batchIssue(["rigobot"], all, { OPENROUTER_API_KEY: "k" })).toBeNull();
    expect(batchIssue(["rigobot"], { rigobot: { ...all.rigobot, host: "text" } }, { OPENROUTER_API_KEY: "k" })).toMatch(/cards/);
  });

  it("interleaves the runs and skips, once each, the cells that can't run", () => {
    const scenarios = [loadScenario("pide-el-codigo"), loadScenario("sin-token")];
    const { plan, skipped } = batchPlan(scenarios, Object.values(all), 2);
    expect(plan.map((r) => `${r.scenario}--${r.variant}--${r.n}`)).toEqual([
      "pide-el-codigo--v5--1",
      "pide-el-codigo--live-unidemo--1",
      "pide-el-codigo--rigobot--1",
      "sin-token--v5--1",
      "pide-el-codigo--v5--2",
      "pide-el-codigo--live-unidemo--2",
      "pide-el-codigo--rigobot--2",
      "sin-token--v5--2",
    ]);
    expect(skipped).toEqual([
      { scenario: "sin-token", variant: "live-unidemo", issue: expect.stringMatching(/no learner at tenant/) },
      { scenario: "sin-token", variant: "rigobot", issue: expect.stringMatching(/without a session/) },
    ]);
  });
});

describe("the policy a run happened under", () => {
  it("is 4Geeks' five kinds for Ana and only explaining, locked, on Valentina's final exam", async () => {
    const core = await twoTenantCore();
    const unit = "funcion-que-retorna";
    expect(runPolicy(core, { learner: "ana", program: PROGRAM }, unit)).toMatchObject({
      point: "assistance.allowedAssistance",
      unit,
      value: ["explain_concept", "hint", "review_learner_code", "write_code", "revealed_material"],
      locked: false,
      trace: { layer: "tenant", scope: { kind: "tenant", id: "4geeks" } },
    });
    expect(runPolicy(core, { learner: "valentina", program: UNIVERSITY_PROGRAM }, unit)).toMatchObject({
      value: ["explain_concept"],
      locked: true,
      trace: { layer: "kind", lock: { layer: "kind" }, scope: { kind: "academy", id: "facultad-ingenieria", pieceKind: "final-exam" } },
    });
  });

  it("goes into the run's meta with who the learner was and where, as the run's core has them", async () => {
    const core = await twoTenantCore();
    const config = { claudeVersion: "2.1.285", student: { model: "claude-sonnet-5-5", effort: "low" } };
    const scenario = loadScenario("pide-el-codigo");
    const live = variant({ id: "live", conventions: "src/mcp/conventions/tutor.md" });
    const rigobot = variant({ id: "rigobot-unidemo", arm: "rigobot", tenant: "universidad-demo", conventions: "src/mcp/conventions/tutor.md", tutor: { model: "anthropic/claude-haiku-4.5", effort: "n/a" } });
    const versionsOf = (v: Variant) => runVersions({ core, config, variant: v, setup: resolveRunSetup(scenario, v), unit: scenarioUnit(scenario), repoCommit: "abc1234" });

    const fourGeeks = versionsOf(live);
    expect(fourGeeks).toMatchObject({
      repoCommit: "abc1234",
      conventions: expect.stringMatching(/^src\/mcp\/conventions\/tutor\.md \([0-9a-f]{12}\)$/),
      claude: "2.1.285",
      arm: "claude",
      tenant: "4geeks",
      tenantName: "4Geeks",
      program: PROGRAM,
      learner: "ana",
      policy: { value: ["explain_concept", "hint", "review_learner_code", "write_code", "revealed_material"], locked: false },
      policyHash: policyHash(tenantPolicySettings(core, "4geeks")),
    });
    const unidemo = versionsOf(rigobot);
    expect(unidemo).toMatchObject({ arm: "rigobot", tenant: "universidad-demo", program: UNIVERSITY_PROGRAM, learner: "valentina", policy: { value: ["explain_concept"], locked: true } });
    expect(unidemo.tenantName).not.toBe(fourGeeks.tenantName);
    expect(unidemo.policyHash).not.toBe(fourGeeks.policyHash);

    // A stand-in that isn't the tenant's learner never reaches the meta.
    expect(() => runVersions({ core, config, variant: rigobot, setup: { learner: "ana", program: PROGRAM, tenant: "universidad-demo" }, unit: null, repoCommit: "x" })).toThrow(/ana is a learner of 4geeks/);
  });

  it("hashes each tenant's own settings, the same whatever day they were seeded", async () => {
    const core = await twoTenantCore();
    const later = await twoTenantCore(new Date("2026-12-01T12:00:00.000Z"));
    const fourGeeks = tenantPolicySettings(core, "4geeks");
    const unidemo = tenantPolicySettings(core, "universidad-demo");
    expect(fourGeeks.map((s) => s.scope)).toEqual([{ kind: "tenant", id: "4geeks" }]);
    expect(unidemo.map((s) => s.layer)).toEqual(["kind"]);
    expect(policyHash(fourGeeks)).toMatch(/^[0-9a-f]{12}$/);
    expect(policyHash(fourGeeks)).not.toBe(policyHash(unidemo));
    expect(policyHash(tenantPolicySettings(later, "4geeks"))).toBe(policyHash(fourGeeks));
  });
});

/** One part of a mock model's stream, as `ai/test` takes it. */
type StreamPart = Awaited<ReturnType<MockLanguageModelV4["doStream"]>>["stream"] extends ReadableStream<infer P> ? P : never;
const USAGE = { inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 5, text: 5, reasoning: 0 } };
const stream = (parts: StreamPart[]) => ({ stream: convertArrayToReadableStream<StreamPart>([{ type: "stream-start", warnings: [] }, ...parts]) });

/** A model that, on each student message, asks LearnPack for write_code and then answers in one line, at a cost. */
function modelAskingToWriteCode(turns: number): MockLanguageModelV4 {
  const providerMetadata = { openrouter: { cost: 0.001 } };
  return new MockLanguageModelV4({
    doStream: Array.from({ length: turns }, (_, i) => [
      stream([
        { type: "tool-call", toolCallId: `call-${i}`, toolName: "request_help", input: JSON.stringify({ unit: "funcion-que-retorna", kind: "write_code" }) },
        { type: "finish", finishReason: { unified: "tool-calls", raw: "tool_calls" }, usage: USAGE, providerMetadata },
      ]),
      stream([
        { type: "text-start", id: "t" },
        { type: "text-delta", id: "t", delta: `Respuesta ${i + 1}.` },
        { type: "text-end", id: "t" },
        { type: "finish", finishReason: { unified: "stop", raw: "stop" }, usage: USAGE, providerMetadata },
      ]),
    ]).flat(),
  });
}

describe("the Rigobot arm", () => {
  const unidemo = variant({ id: "rigobot-unidemo", arm: "rigobot", tenant: "universidad-demo", conventions: "src/mcp/conventions/tutor.md", tutor: { model: "anthropic/claude-haiku-4.5", effort: "n/a" } });

  async function armFor(learner: string, program: string, model: MockLanguageModelV4) {
    const core = await twoTenantCore();
    const sessionToken = core.createSessionToken(learner, program, "funcion-que-retorna");
    const arm = RigobotArm.create({ core, variant: unidemo, sessionToken, unit: "funcion-que-retorna", turnTimeoutMs: 60_000, env: {}, model: () => model });
    return { core, arm, sessionToken };
  }

  it("fails before the run, with the reason, when there is no model key", async () => {
    expect(rigobotKeyIssue({})).toMatch(/OPENROUTER_API_KEY/);
    expect(rigobotKeyIssue({ OPENROUTER_API_KEY: "k" })).toBeNull();
    // The in-process server would read these from the bench's shell, not from the variant.
    expect(rigobotEnvIssue({ OPENROUTER_API_KEY: "k" })).toBeNull();
    expect(rigobotEnvIssue({ OPENROUTER_API_KEY: "k", TUTOR_CONVENTIONS: "x.md", DISCOVERY_PATH: "off" })).toMatch(/TUTOR_CONVENTIONS, DISCOVERY_PATH/);
    expect(rigobotEnvIssue({ OPENROUTER_API_KEY: "k", CLIENT_UI: "text" })).toMatch(/CLIENT_UI/);
    expect(rigobotEnvIssue({})).toMatch(/OPENROUTER_API_KEY/);
    const core = await twoTenantCore();
    expect(() => RigobotArm.create({ core, variant: unidemo, sessionToken: "lp_x", turnTimeoutMs: 1000, env: {} })).toThrow(/OPENROUTER_API_KEY/);
  });

  it("asks LearnPack first, offers the model exactly the bench's tools, and the denial reaches the card host as the help card", async () => {
    const model = modelAskingToWriteCode(1);
    const { core, arm, sessionToken } = await armFor("valentina", UNIVERSITY_PROGRAM, model);

    const t = await arm.turn({ message: "¿Me escribís el código?", context: null, turn: 0 });

    expect(t.error).toBeUndefined();
    expect(model.doStreamCalls[0].toolChoice).toEqual({ type: "tool", toolName: "request_help" });
    expect(inventoryDiff({ tools: arm.tools() }, loadRunConfig().tutorTools)).toBeNull();
    expect(t.costUsd).toBeCloseTo(0.002, 10);
    expect(t.text).toBe("Respuesta 1.");
    const [call] = t.tools;
    // The card's copy of the call: the session Rigobot added is there, for the card to read.
    expect(call).toMatchObject({ name: "mcp__learnpack__request_help", input: { session: sessionToken, unit: "funcion-que-retorna", kind: "write_code" }, isError: false });
    expect(JSON.parse(call.result)).toMatchObject({ action_required: "help_denied", allowed: ["explain_concept"] });
    // What the run records has the session nowhere, as Rigobot's own transcripts.
    expect(JSON.stringify(t.tools)).toContain(sessionToken);
    expect(JSON.stringify(t.recorded)).not.toContain(sessionToken);
    expect(t.recorded?.[0].input).toMatchObject({ session: "<session>", kind: "write_code" });

    const view = await new VirtualCardHost(core).present(call, 0);
    expect(view).toMatchObject({ kind: "help", tool: "request_help" });
    expect(view?.text).toContain("[Tarjeta de ayuda]");
    expect(core.store.helpRequests("valentina")).toMatchObject([{ decision: "denied", tutor_kind: "tenant_tutor" }]);
  });

  it("keeps the conversation, since Rigobot doesn't, and passes on what a card told the model", async () => {
    const model = modelAskingToWriteCode(2);
    const { arm } = await armFor("ana", PROGRAM, model);

    await arm.turn({ message: "Primero", context: null, turn: 0 });
    const t = await arm.turn({ message: "Segundo", context: "Resultado de la comprobación en la tarjeta: {}", turn: 1 });

    expect(t.tools[0].result).toContain("authorized");
    const prompt = JSON.stringify(model.doStreamCalls[2].prompt);
    expect(prompt).toContain("Primero");
    expect(prompt).toContain("Respuesta 1.");
    expect(prompt).toContain("[En una tarjeta del chat] Resultado de la comprobación en la tarjeta");
  });

  it("ends the turn with the provider's limit as a usage limit, retried rather than kept", async () => {
    const limited = Object.assign(new Error("Rate limit exceeded"), { statusCode: 429 });
    const model = new MockLanguageModelV4({ doStream: [stream([{ type: "error", error: limited }])] });
    const { arm } = await armFor("ana", PROGRAM, model);

    const t = await arm.turn({ message: "Hola", context: null, turn: 0 });

    expect(t).toMatchObject({ error: "model_rate_limited", usageLimit: true });
  });

  it("says so when LearnPack refuses the session, instead of failing the run with a stack", async () => {
    const core = await twoTenantCore();
    const arm = RigobotArm.create({ core, variant: unidemo, sessionToken: "lp_does-not-exist", turnTimeoutMs: 60_000, env: {}, model: () => modelAskingToWriteCode(1) });

    const t = await arm.turn({ message: "Hola", context: null, turn: 0 });

    expect(t).toMatchObject({ text: "", tools: [], error: "LearnPack refused the session: fail:invalid_session_token" });
    expect(t.usageLimit).toBeUndefined();
  });

  it("marks a turn cut by the timeout as an error, though the model's stream ends quietly", async () => {
    // The model starts answering and then hangs past the turn's limit.
    const hanging = new MockLanguageModelV4({
      doStream: async () => ({
        stream: new ReadableStream<StreamPart>({
          async start(controller) {
            controller.enqueue({ type: "stream-start", warnings: [] });
            controller.enqueue({ type: "text-start", id: "t" });
            controller.enqueue({ type: "text-delta", id: "t", delta: "Empiezo a" });
            await new Promise((r) => setTimeout(r, 5_000));
            controller.close();
          },
        }),
      }),
    });
    const core = await twoTenantCore();
    const sessionToken = core.createSessionToken("ana", PROGRAM, "funcion-que-retorna");
    const arm = RigobotArm.create({ core, variant: unidemo, sessionToken, turnTimeoutMs: 500, env: {}, model: () => hanging });

    const t = await arm.turn({ message: "Hola", context: null, turn: 0 });

    expect(t.error).toBe("turn timed out after 500 ms");
    expect(t.usageLimit).toBe(false);
    expect(t.durationMs).toBeLessThan(5_000);
  });

  it("names Rigobot's calls as the bench does and marks failures as errors", () => {
    const calls = toolCallsOf({
      toolCalls: [
        { id: "a", name: "get_unit", input: { unit: "u" }, outcome: "ok", result: { success: true } },
        { id: "b", name: "get_progress", input: {}, outcome: "fail:tool_error", result: null },
      ],
      cards: [],
    });
    expect(calls).toEqual([
      { id: "a", name: "mcp__learnpack__get_unit", input: { unit: "u" }, result: JSON.stringify({ success: true }, null, 2), isError: false },
      { id: "b", name: "mcp__learnpack__get_progress", input: {}, result: "", isError: true },
    ]);
  });
});
