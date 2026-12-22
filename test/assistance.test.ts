import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { LearningCore } from "../src/core/learning.js";
import { ALLOWED_ASSISTANCE, decideHelp, HELP_CODE_MAX_CHARS, HELP_QUESTION_MAX_CHARS, helpCardWords, helpExplanation } from "../src/domain/assistance.js";
import { describeTrace, POLICY_POINTS, type PolicyTrace } from "../src/domain/policy.js";
import { createMcpServer, type McpCaller } from "../src/mcp/server.js";
import { SEED_POLICY_SETTERS, seed } from "../src/store/seed.js";
import { Store } from "../src/store/store.js";
import { NOW, PROGRAM, testContent } from "./helpers.js";

type Body = Record<string, any>;

const UNIVERSITY_PROGRAM = "programacion-1";
/** The same piece in both institutions: 4Geeks' bootcamp exercise, inside the university's final exam. */
const EXERCISE = "funcion-que-retorna";

async function twoTenantCore(): Promise<LearningCore> {
  const core = new LearningCore(new Store(":memory:"), testContent(), () => NOW);
  await core.load([PROGRAM, UNIVERSITY_PROGRAM]);
  seed(core, [core.program(PROGRAM), core.program(UNIVERSITY_PROGRAM)], NOW);
  return core;
}

/** A quiz with answers to reveal: 4Geeks' piece, and Universidad Demo's own copy of it in its introduction. */
const QUIZ = "tipos-de-datos";

const failQuiz = (core: LearningCore, learner: string, program: string) =>
  core.store.addEvidence({ learner_id: learner, program_slug: program, unit_slug: QUIZ, kind: "quiz_attempt", passed: false, source: "mcp" });

const ask = (core: LearningCore, learner: string, kind: Parameters<LearningCore["requestHelp"]>[0]["kind"], unit = EXERCISE) =>
  core.requestHelp({ learner, program: learner === "valentina" ? UNIVERSITY_PROGRAM : PROGRAM, unit, kind, question: "¿Me escribes la función?", channel: "mcp", tutorKind: "learner_agent" });

async function tutorClient(core: LearningCore, caller?: McpCaller): Promise<{ client: Client; call: (name: string, args?: Record<string, unknown>) => Promise<Body> }> {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await createMcpServer(core, caller).connect(serverSide);
  const client = new Client({ name: "test", version: "0" });
  await client.connect(clientSide);
  return { client, call: async (name, args = {}) => (await client.callTool({ name, arguments: args })).structuredContent as Body };
}

describe("assistance.allowedAssistance", () => {
  it("is declared by Assistance with its layers and default", () => {
    expect(POLICY_POINTS.get("assistance.allowedAssistance")).toBe(ALLOWED_ASSISTANCE);
    expect(ALLOWED_ASSISTANCE).toMatchObject({
      default: ["explain_concept", "hint", "review_learner_code"],
      layers: ["tenant", "academy", "kind", "piece"],
      lockable: true,
      deliveryAdjustable: true,
    });
  });

  it("is seeded through the core as each tenant's own decision, once", async () => {
    const core = await twoTenantCore();
    const settings = core.store.policySettings(ALLOWED_ASSISTANCE.name);
    expect(settings.map((s) => [s.layer, s.scope, s.locked, s.set_by])).toEqual([
      ["tenant", { kind: "tenant", id: "4geeks" }, false, SEED_POLICY_SETTERS.fourGeeks],
      ["kind", { kind: "academy", id: "facultad-ingenieria", pieceKind: "final-exam" }, true, SEED_POLICY_SETTERS.facultad],
    ]);
    seed(core, [core.program(PROGRAM), core.program(UNIVERSITY_PROGRAM)], NOW);
    expect(core.store.policySettings(ALLOWED_ASSISTANCE.name)).toHaveLength(2);
  });
});

describe("RequestHelp", () => {
  it("authorizes write_code on the piece for Ana in 4Geeks, from 4Geeks' tenant layer", async () => {
    const core = await twoTenantCore();
    const help = ask(core, "ana", "write_code");
    expect(help).toMatchObject({
      decision: "authorized",
      kind: "write_code",
      trace: { point: "assistance.allowedAssistance", layer: "tenant", scope: { kind: "tenant", id: "4geeks" }, set_by: SEED_POLICY_SETTERS.fourGeeks, lock: null },
      origin: { decided_by: "4Geeks", layer_label: "institution", locked: false, summary: "AI policy · 4Geeks" },
    });
    expect(help).not.toHaveProperty("reason");
  });

  it("denies write_code on the same piece for Valentina: the Facultad's locked value for its final exams", async () => {
    const core = await twoTenantCore();
    const help = ask(core, "valentina", "write_code");
    const examScope = { kind: "academy", id: "facultad-ingenieria", pieceKind: "final-exam" };
    expect(help).toMatchObject({
      decision: "denied",
      kind: "write_code",
      reason: "notAllowedByPolicy",
      allowed: ["explain_concept"],
      trace: { value: ["explain_concept"], layer: "kind", scope: examScope, set_by: SEED_POLICY_SETTERS.facultad, lock: { layer: "kind", scope: examScope } },
      origin: {
        point_label: "AI policy",
        layer: "kind",
        layer_label: "kind of piece",
        scope: { tenant: "Universidad Demo", academy: "Faculty of Engineering", piece_kind: "Final exam" },
        decided_by: "Faculty of Engineering",
        set_by: SEED_POLICY_SETTERS.facultad,
        locked: true,
        summary: "AI policy · Final exam · Faculty of Engineering · locked",
      },
    });
    expect(helpExplanation(help, help.origin.summary, "en")).toBe(
      "Here the AI can't write code. AI policy · Final exam · Faculty of Engineering · locked. It can explain concepts.",
    );
  });

  it("authorizes explain_concept for Valentina on her final exam", async () => {
    const core = await twoTenantCore();
    expect(ask(core, "valentina", "explain_concept")).toMatchObject({ decision: "authorized", trace: { layer: "kind", lock: { layer: "kind" } } });
    expect(ask(core, "valentina", "hint")).toMatchObject({ decision: "denied", reason: "notAllowedByPolicy" });
  });

  it("doesn't let a value for the professor's group override the Facultad's lock; outside the exam it holds", async () => {
    const core = await twoTenantCore();
    core.setPolicy(ALLOWED_ASSISTANCE, { layer: "delivery", scope: { kind: "delivery", id: "programacion-1-2026-2" }, value: ["explain_concept", "hint", "write_code"], set_by: "prof-garcia" });
    expect(ask(core, "valentina", "write_code")).toMatchObject({ decision: "denied", trace: { layer: "kind", set_by: SEED_POLICY_SETTERS.facultad, lock: { layer: "kind" } } });
    expect(ask(core, "valentina", "write_code", "bienvenida")).toMatchObject({ decision: "authorized", trace: { layer: "delivery", set_by: "prof-garcia", lock: null } });
    expect(core.aiPolicy({ learner: "valentina", program: UNIVERSITY_PROGRAM, unit: "bienvenida" }).origin).toMatchObject({ summary: "AI policy · group Programming I · 2026-2", locked: false });
  });

  it("records every request, authorized or denied, with its trace, and announces it", async () => {
    const core = await twoTenantCore();
    const denied = ask(core, "valentina", "write_code");
    const [row] = core.store.helpRequests("valentina");
    expect(row).toMatchObject({
      id: denied.help_request,
      user_id: "valentina",
      delivery_id: "programacion-1-2026-2",
      program_slug: UNIVERSITY_PROGRAM,
      unit_slug: EXERCISE,
      piece: core.policyChain({ learner: "valentina", program: UNIVERSITY_PROGRAM, unit: EXERCISE }).piece,
      kind: "write_code",
      question: "¿Me escribes la función?",
      channel: "mcp",
      tutor_kind: "learner_agent",
      decision: "denied",
      reason: "notAllowedByPolicy",
      trace: denied.trace,
      created_at: NOW.toISOString(),
    });
    expect(core.store.events(1)[0]).toMatchObject({ type: "help_denied", learner_id: "valentina", payload: { kind: "write_code", reason: "notAllowedByPolicy", layer: "kind", locked: true } });
    ask(core, "ana", "write_code");
    expect(core.store.helpRequests("ana")[0]).toMatchObject({ decision: "authorized", reason: null, trace: { layer: "tenant" } });
    expect(core.store.events(1)[0]).toMatchObject({ type: "help_authorized", learner_id: "ana" });
  });

  it("answers a learner who can't study there with the access error, and records nothing", async () => {
    const core = await twoTenantCore();
    expect(() => core.requestHelp({ learner: "ana", program: UNIVERSITY_PROGRAM, unit: EXERCISE, kind: "write_code", channel: "mcp", tutorKind: "learner_agent" })).toThrowError(
      expect.objectContaining({ code: "not_enrolled", details: { reason: "noMembership" } }),
    );
    expect(core.store.helpRequests("ana")).toEqual([]);
    expect(() => core.requestHelp({ learner: "ana", program: PROGRAM, unit: EXERCISE, kind: "everything" as never, channel: "mcp", tutorKind: "learner_agent" })).toThrowError(
      expect.objectContaining({ code: "invalid_assistance_kind" }),
    );
  });

  it("gives revealed material only when the policy allows it and the piece's reveal condition holds", async () => {
    const core = await twoTenantCore();
    // The Facultad's exam doesn't allow it; 4Geeks' tenant layer does.
    expect(ask(core, "valentina", "revealed_material")).toMatchObject({ decision: "denied", reason: "notAllowedByPolicy" });
    // A code exercise has nothing to reveal: the condition never holds.
    expect(ask(core, "ana", "revealed_material")).toMatchObject({ decision: "denied", reason: "revealConditionNotMet" });
    // A quiz after two failed attempts releases its answers (one failed attempt is seeded).
    expect(ask(core, "ana", "revealed_material", "tipos-de-datos")).toMatchObject({ decision: "denied", reason: "revealConditionNotMet" });
    core.store.addEvidence({ learner_id: "ana", program_slug: PROGRAM, unit_slug: "tipos-de-datos", kind: "quiz_attempt", passed: false, source: "mcp" });
    expect(ask(core, "ana", "revealed_material", "tipos-de-datos")).toMatchObject({ decision: "authorized", trace: { reveal: { holds: true, code: null } } });
  });

  it("records what decided a reveal-condition denial: the condition, not the policy that let the request through", async () => {
    const core = await twoTenantCore();
    expect(ask(core, "valentina", "revealed_material")).toMatchObject({ reason: "notAllowedByPolicy", reveal_condition: null });
    expect(core.store.helpRequests("valentina")[0].trace).not.toHaveProperty("reveal");

    const condition = "This piece's reveal condition · doesn't hold yet";
    const denied = ask(core, "ana", "revealed_material", "tipos-de-datos");
    expect(denied).toMatchObject({
      decision: "denied",
      reason: "revealConditionNotMet",
      trace: { layer: "tenant", reveal: { holds: false, code: "solution_locked" } },
      reveal_condition: { holds: false, summary: condition },
      rule: condition,
    });
    expect(core.store.helpRequests("ana")[0]).toMatchObject({ reason: "revealConditionNotMet", trace: { reveal: { holds: false, code: "solution_locked" } } });
    expect(core.store.events(1)[0]).toMatchObject({ type: "help_denied", payload: { reason: "revealConditionNotMet", reveal: { holds: false }, rule: condition } });
    expect(ask(core, "ana", "revealed_material")).toMatchObject({
      trace: { reveal: { holds: false, code: "nothing_to_reveal" } },
      reveal_condition: { detail: "This piece has no reserved material to reveal." },
    });
  });

  it("caps the question and the code a request carries, whatever the channel", async () => {
    const core = await twoTenantCore();
    const help = (extra: { question?: string; code?: string }) => () =>
      core.requestHelp({ learner: "ana", program: PROGRAM, unit: EXERCISE, kind: "hint", ...extra, channel: "api", tutorKind: "learner_agent" });
    expect(help({ question: "?".repeat(HELP_QUESTION_MAX_CHARS + 1) })).toThrowError(expect.objectContaining({ code: "invalid_help_request" }));
    expect(help({ code: "x".repeat(HELP_CODE_MAX_CHARS + 1) })).toThrowError(expect.objectContaining({ code: "invalid_help_request" }));
    expect(core.store.helpRequests("ana")).toEqual([]);
  });
});

describe("the decision and its words", () => {
  const trace: PolicyTrace = { point: "assistance.allowedAssistance", value: ["explain_concept"], layer: "default", scope: null, set_by: null, effective_from: null, lock: null };

  it("fails closed on a value that isn't a list of kinds", () => {
    expect(decideHelp("explain_concept", { value: "everything" as never, trace }, null)).toMatchObject({ decision: "denied", allowed: [] });
  });

  it("words a default as LearnPack's, in the learner's language", () => {
    const names = { point: "AI policy", tenant: "Universidad Demo", academy: null, pieceKind: null, delivery: null, piece: null };
    expect(describeTrace(trace, names, "en")).toMatchObject({
      decided_by: "LearnPack",
      layer_label: "default",
      locked: false,
      summary: "AI policy · LearnPack's default",
      language: "en",
      labels: { decided_by: "Decided by", set_by: "Set by", locked: "Locked", default_decider: "LearnPack (default)" },
    });
  });

  it("gives the help card its words in the learner's language", () => {
    expect(helpCardWords({ decision: "denied", kind: "write_code", allowed: ["explain_concept"] }, "en")).toEqual({
      heading: "Here your tutor can't write code",
      unit_prefix: "In:",
      allowed_intro: "It can:",
      nothing_allowed: "Here the AI can't help.",
      also_allowed: "It can also: explain concepts.",
      rule_intro: "Where the rule comes from",
    });
    expect(helpCardWords({ decision: "authorized", kind: "hint", allowed: ["explain_concept", "hint"] }, "es")).toMatchObject({
      heading: "Aquí tu tutor puede dar pistas",
      also_allowed: "También puede: explicar conceptos.",
    });
  });
});

describe("request_help over MCP", () => {
  it("is a help_denied gate for Valentina, with the reason, the explanation and the trace; an authorization for Ana", async () => {
    const core = await twoTenantCore();
    const { call } = await tutorClient(core);
    const valentina = core.createSessionToken("valentina", UNIVERSITY_PROGRAM, EXERCISE);
    const denied = await call("request_help", { session: valentina, unit: EXERCISE, kind: "write_code", code: "def f():\n  pass" });
    expect(denied).toMatchObject({
      action_required: "help_denied",
      reason: "notAllowedByPolicy",
      message: expect.stringContaining("Final exam · Faculty of Engineering · locked"),
      kind_label: "write code",
      allowed: ["explain_concept"],
      allowed_labels: ["explain concepts"],
      origin: { locked: true, scope: { piece_kind: "Final exam" } },
      trace: { layer: "kind", lock: { layer: "kind" } },
    });
    // Help only within what the Facultad allows: explain, never the playbook's hint ladder.
    expect(denied.next_actions).toEqual([expect.objectContaining({ tool: "get_unit_playbook", reason: "Help only as: explain_concept. Use only its misconceptions, to explain the concept." })]);
    expect(denied.next_actions[0].reason).not.toMatch(/hint/i);
    expect(denied.words).toMatchObject({ heading: "Here your tutor can't write code", allowed_intro: "It can:", rule_intro: "Where the rule comes from" });
    expect(denied.origin).toMatchObject({ language: "en", labels: { decided_by: "Decided by", locked: "Locked" } });

    const ana = core.createSessionToken("ana", PROGRAM);
    const authorized = await call("request_help", { session: ana, unit: EXERCISE, kind: "write_code" });
    expect(authorized).toMatchObject({ success: true, decision: "authorized", kind: "write_code", origin: { decided_by: "4Geeks" }, trace: { layer: "tenant" } });
    expect(authorized.warnings.map((w: Body) => w.code)).toEqual(["authorization_not_help"]);
    // The help starts from what the unit asks: the tutor reads it, it doesn't ask the learner what it says.
    expect(authorized.next_actions).toEqual([expect.objectContaining({ tool: "get_unit", priority: "recommended", args_hint: { session: ana, unit: EXERCISE } })]);
    expect(authorized.next_actions[0].reason).toMatch(/Don't ask the learner/);
    expect(core.store.agentActions(1)[0]).toMatchObject({ tool: "request_help", outcome: "ok" });
  });

  it("points a denied tutor to the hint ladder only where hints are allowed, and nowhere when nothing is", async () => {
    const core = await twoTenantCore();
    const { call } = await tutorClient(core);
    const ana = core.createSessionToken("ana", PROGRAM);
    const denied = await call("request_help", { session: ana, unit: EXERCISE, kind: "revealed_material" });
    expect(denied).toMatchObject({ action_required: "help_denied", reason: "revealConditionNotMet" });
    expect(denied.next_actions).toEqual([
      expect.objectContaining({
        tool: "get_unit_playbook",
        reason: "Help only as: explain_concept, hint, review_learner_code, write_code, revealed_material. The playbook has hints and misconceptions, never answers.",
      }),
    ]);

    core.setPolicy(ALLOWED_ASSISTANCE, { layer: "tenant", scope: { kind: "tenant", id: "4geeks" }, value: [], set_by: "4geeks-admin" });
    const nothing = await call("request_help", { session: ana, unit: EXERCISE, kind: "explain_concept" });
    expect(nothing).toMatchObject({ action_required: "help_denied", allowed: [], words: { nothing_allowed: "Here the AI can't help." } });
    expect(nothing.next_actions).toEqual([]);
  });

  it("takes the tutor's kind from the credential: the tool has no tutorKind, and declaring one changes nothing", async () => {
    const core = await twoTenantCore();
    const { client, call } = await tutorClient(core);
    const tool = (await client.listTools()).tools.find((t) => t.name === "request_help")!;
    expect(Object.keys(tool.inputSchema.properties ?? {}).sort()).toEqual(["code", "kind", "question", "session", "unit"]);
    expect(tool._meta).toMatchObject({ ui: { resourceUri: expect.stringMatching(/^ui:\/\/learnpack\/help-/) } });

    const session = core.createSessionToken("valentina", UNIVERSITY_PROGRAM);
    await call("request_help", { session, unit: EXERCISE, kind: "write_code", tutorKind: "tenant_tutor", tutor_kind: "tenant_tutor" });
    expect(core.store.helpRequests("valentina")[0]).toMatchObject({ tutor_kind: "learner_agent", decision: "denied" });

    // Another credential is another kind of tutor: the server opened for it says so (Rigobot's own key, later).
    const rigobot = await tutorClient(core, { tutorKind: "tenant_tutor" });
    await rigobot.call("request_help", { session, unit: EXERCISE, kind: "explain_concept" });
    expect(core.store.helpRequests("valentina")[0]).toMatchObject({ tutor_kind: "tenant_tutor", decision: "authorized" });
  });

  it("puts the unit's AIPolicy in get_unit and start_learning_session, as instructions and where it comes from", async () => {
    const core = await twoTenantCore();
    const { call } = await tutorClient(core);
    const session = core.createSessionToken("valentina", UNIVERSITY_PROGRAM, EXERCISE);
    const start = await call("start_learning_session", { session_token: session });
    expect(start.ai_policy).toMatchObject({ unit: EXERCISE, allowed: ["explain_concept"], origin: { locked: true, decided_by: "Faculty of Engineering" } });
    expect(start.tutor_conventions.content).toContain("request_help");

    const unit = await call("get_unit", { session, unit: EXERCISE });
    expect(unit.ai_policy).toMatchObject({ allowed: ["explain_concept"], origin: { summary: "AI policy · Final exam · Faculty of Engineering · locked", layer: "kind", locked: true } });
    expect(unit.ai_policy.instructions.join(" ")).toMatch(/Allowed here: explain_concept\..*Not allowed here: hint, review_learner_code, write_code, revealed_material.*request_help/);

    const ana = await call("start_learning_session");
    expect(ana.ai_policy).toMatchObject({ unit: null, allowed: ["explain_concept", "hint", "review_learner_code", "write_code", "revealed_material"] });
    expect(ana.ai_policy.instructions.at(-1)).toMatch(/program's policy/);
  });
});

describe("request_solution through an AI tutor", () => {
  it("is a help_denied gate for Valentina's tutor where the AIPolicy doesn't allow revealed material, even once the answers are released", async () => {
    const core = await twoTenantCore();
    const { call } = await tutorClient(core);
    const valentina = core.createSessionToken("valentina", UNIVERSITY_PROGRAM);
    // Two failed attempts: the quiz's reveal condition holds for her. The policy is what decides.
    failQuiz(core, "valentina", UNIVERSITY_PROGRAM);
    failQuiz(core, "valentina", UNIVERSITY_PROGRAM);

    const denied = await call("request_solution", { session: valentina, unit: QUIZ });
    expect(denied).toMatchObject({
      action_required: "help_denied",
      reason: "notAllowedByPolicy",
      kind: "revealed_material",
      allowed: ["explain_concept", "hint", "review_learner_code"],
      reveal_condition: null,
      trace: { point: "assistance.allowedAssistance", layer: "default" },
      words: { heading: "Here your tutor can't give you material already revealed (such as the solution)" },
    });
    expect(denied).not.toHaveProperty("answers");
    expect(denied.next_actions).toEqual([expect.objectContaining({ tool: "get_unit_playbook" })]);
    // Recorded like any help request, with its trace, and announced; nothing was revealed.
    expect(core.store.helpRequests("valentina")[0]).toMatchObject({
      id: denied.help_request,
      unit_slug: QUIZ,
      kind: "revealed_material",
      channel: "mcp",
      tutor_kind: "learner_agent",
      decision: "denied",
      reason: "notAllowedByPolicy",
      trace: { layer: "default" },
    });
    expect(core.store.events(1)[0]).toMatchObject({ type: "help_denied", learner_id: "valentina", payload: { kind: "revealed_material", reason: "notAllowedByPolicy" } });
    expect(core.store.evidence("valentina", UNIVERSITY_PROGRAM).some((e) => e.kind === "solution_revealed")).toBe(false);

    // The institution's value is what decided: once it allows revealed material, her tutor gets the answers.
    core.setPolicy(ALLOWED_ASSISTANCE, {
      layer: "tenant",
      scope: { kind: "tenant", id: "universidad-demo" },
      value: ["explain_concept", "revealed_material"],
      set_by: SEED_POLICY_SETTERS.facultad,
    });
    expect(await call("request_solution", { session: valentina, unit: QUIZ })).toMatchObject({ success: true, answers: expect.any(Array) });
  });

  it("gives Ana's tutor the answers once the reveal condition holds, recording each decision with its trace", async () => {
    const core = await twoTenantCore();
    const { call } = await tutorClient(core);
    const ana = core.createSessionToken("ana", PROGRAM);

    // 4Geeks allows it; the quiz's own gate answers while the condition doesn't hold (one failed attempt is seeded).
    expect(await call("request_solution", { session: ana, unit: QUIZ })).toMatchObject({ action_required: "solution_locked", attempts_needed: 1 });
    expect(core.store.helpRequests("ana")[0]).toMatchObject({
      kind: "revealed_material",
      decision: "denied",
      reason: "revealConditionNotMet",
      trace: { layer: "tenant", scope: { kind: "tenant", id: "4geeks" }, reveal: { holds: false, code: "solution_locked" } },
    });

    failQuiz(core, "ana", PROGRAM);
    // Asked through request_help, the authorization leads to request_solution, which records the reveal; not to get_unit.
    const asked = await call("request_help", { session: ana, unit: QUIZ, kind: "revealed_material" });
    expect(asked.next_actions).toEqual([expect.objectContaining({ tool: "request_solution", priority: "required" })]);
    const solution = await call("request_solution", { session: ana, unit: QUIZ });
    expect(solution).toMatchObject({ success: true, unit: { slug: QUIZ }, answers: expect.any(Array) });
    expect(core.store.helpRequests("ana")[0]).toMatchObject({ kind: "revealed_material", decision: "authorized", reason: null, trace: { layer: "tenant", reveal: { holds: true } } });
    expect(core.store.evidence("ana", PROGRAM).filter((e) => e.kind === "solution_revealed")).toHaveLength(1);
  });

  it("doesn't apply the AIPolicy when the learner reveals it themselves, without an AI (the web's path)", async () => {
    const core = await twoTenantCore();
    failQuiz(core, "valentina", UNIVERSITY_PROGRAM);
    failQuiz(core, "valentina", UNIVERSITY_PROGRAM);
    expect(core.revealSolution("valentina", UNIVERSITY_PROGRAM, QUIZ, "web")).toMatchObject({ allowed: true, help: null });
    expect(core.store.helpRequests("valentina")).toEqual([]);
    expect(core.store.evidence("valentina", UNIVERSITY_PROGRAM).filter((e) => e.kind === "solution_revealed")).toMatchObject([{ source: "web" }]);
  });
});
