import { once } from "node:events";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { convertArrayToReadableStream, MockLanguageModelV4 } from "ai/test";
import express, { type Express } from "express";
import { afterEach, describe, expect, it } from "vitest";
import { createRigobot } from "../rigobot/agent.js";
import { createHeadlessRigobot } from "../rigobot/headless.js";
import { rigobotRouter } from "../rigobot/router.js";
import { credentialOfKey, TUTOR_KEY_HEADER, tutorKindOf } from "../src/auth.js";
import { LearningCore } from "../src/core/learning.js";
import { mcpHttpApp } from "../src/mcp/http.js";
import { createMcpServer } from "../src/mcp/server.js";
import { seed } from "../src/store/seed.js";
import { Store } from "../src/store/store.js";
import { NOW, PROGRAM, testContent } from "./helpers.js";

type Body = Record<string, any>;
/** One part of a mock model's stream, as `ai/test` takes it. */
type StreamPart = Awaited<ReturnType<MockLanguageModelV4["doStream"]>>["stream"] extends ReadableStream<infer P> ? P : never;

const UNIVERSITY_PROGRAM = "programacion-1";
/** The same piece in both institutions: 4Geeks' bootcamp exercise, inside the university's final exam. */
const EXERCISE = "funcion-que-retorna";
const KEYS = { connector_key: "connector-test-key", rigobot_key: "rigobot-test-key" };

async function twoTenantCore(): Promise<LearningCore> {
  const core = new LearningCore(new Store(":memory:"), testContent(), () => NOW);
  await core.load([PROGRAM, UNIVERSITY_PROGRAM]);
  seed(core, [core.program(PROGRAM), core.program(UNIVERSITY_PROGRAM)], NOW);
  return core;
}

const servers: { close: () => void }[] = [];
afterEach(() => {
  for (const s of servers.splice(0)) s.close();
});

/** An app on a loopback port of this process: LearnPack's real /mcp, with its auth, and no network. */
async function serve(app: Express): Promise<string> {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  servers.push(server);
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

const USAGE = {
  inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 5, text: 5, reasoning: 0 },
};

const stream = (parts: StreamPart[]) => ({ stream: convertArrayToReadableStream<StreamPart>([{ type: "stream-start", warnings: [] }, ...parts]) });

/** A model that asks LearnPack for `write_code` on the exercise, then answers in one line. */
function modelAskingToWriteCode(): MockLanguageModelV4 {
  return modelCalling(["request_help", { unit: EXERCISE, kind: "write_code", question: "Write the code for me" }]);
}

/** A model that calls these tools, one per step, then answers in one line. */
function modelCalling(...calls: [toolName: string, input: Body][]): MockLanguageModelV4 {
  return new MockLanguageModelV4({
    doStream: [
      ...calls.map(([toolName, input], i) =>
        stream([
          { type: "tool-call", toolCallId: `call-${i + 1}`, toolName, input: JSON.stringify(input) },
          { type: "finish", finishReason: { unified: "tool-calls", raw: "tool_calls" }, usage: USAGE },
        ]),
      ),
      stream([
        { type: "text-start", id: "t1" },
        { type: "text-delta", id: "t1", delta: "Listo." },
        { type: "text-end", id: "t1" },
        { type: "finish", finishReason: { unified: "stop", raw: "stop" }, usage: USAGE },
      ]),
    ],
  });
}

/** A model that asks for help, then answers, reporting a cost on each step as OpenRouter does. */
function modelWithCost(): MockLanguageModelV4 {
  const providerMetadata = { openrouter: { cost: 0.0015 } };
  return new MockLanguageModelV4({
    doStream: [
      stream([
        { type: "tool-call", toolCallId: "call-1", toolName: "request_help", input: JSON.stringify({ unit: EXERCISE, kind: "write_code", question: "Write the code for me" }) },
        { type: "finish", finishReason: { unified: "tool-calls", raw: "tool_calls" }, usage: USAGE, providerMetadata },
      ]),
      stream([
        { type: "text-start", id: "t1" },
        { type: "text-delta", id: "t1", delta: "No puedo <b>escribirlo</b>." },
        { type: "text-end", id: "t1" },
        { type: "finish", finishReason: { unified: "stop", raw: "stop" }, usage: USAGE, providerMetadata },
      ]),
    ],
  });
}

async function rigobotFor(core: LearningCore, model: MockLanguageModelV4) {
  const url = await serve(mcpHttpApp(core, KEYS));
  return createRigobot({ learnpack: { mcpUrl: `${url}/mcp`, tutorKey: KEYS.rigobot_key }, model: () => model });
}

describe("Rigobot", () => {
  it("asks LearnPack before writing code on Valentina's final exam and gets the HelpDenial with its trace", async () => {
    const core = await twoTenantCore();
    const model = modelAskingToWriteCode();
    const rigobot = await rigobotFor(core, model);
    const session = core.createSessionToken("valentina", UNIVERSITY_PROGRAM, EXERCISE);

    const out = await rigobot.respond({ sessionToken: session, messages: [{ role: "user", content: "Write the code for me" }], unit: EXERCISE });

    expect(out.error).toBeUndefined();
    expect(model.doStreamCalls[0].toolChoice).toEqual({ type: "tool", toolName: "request_help" });
    expect(out.text).toBe("Listo.");
    expect(out.toolCalls).toHaveLength(1);
    const [call] = out.toolCalls;
    // The model never sent the session: Rigobot added it.
    expect(call).toMatchObject({ name: "request_help", input: { unit: EXERCISE, kind: "write_code" }, outcome: "action_required:help_denied" });
    expect(call.input).not.toHaveProperty("session");
    expect(call.result).toMatchObject({
      action_required: "help_denied",
      reason: "notAllowedByPolicy",
      allowed: ["explain_concept"],
      trace: { point: "assistance.allowedAssistance", layer: "kind", lock: { layer: "kind" } },
      origin: { decided_by: "Faculty of Engineering", locked: true },
    });
    // The help card, with the call it came from (the card reads the session there).
    expect(out.cards).toHaveLength(1);
    expect(out.cards[0]).toMatchObject({ tool: "request_help", input: { session, unit: EXERCISE, kind: "write_code" } });
    expect(out.cards[0].resourceUri).toMatch(/^ui:\/\/learnpack\/help-/);

    // LearnPack recorded the request as a tenant tutor's, and logged each call as Rigobot's.
    expect(core.store.helpRequests("valentina")).toMatchObject([{ kind: "write_code", decision: "denied", tutor_kind: "tenant_tutor", channel: "mcp" }]);
    const actions = core.store.agentActions(10);
    // get_unit: the open unit, read by Rigobot before the model answered.
    expect(actions.map((a) => a.tool).sort()).toEqual(["get_unit", "request_help", "start_learning_session"]);
    expect(actions.every((a) => a.tutor_kind === "tenant_tutor" && a.tutor === "rigobot_key")).toBe(true);
  });

  it("is authorized to write code on the same exercise for Ana in 4Geeks", async () => {
    const core = await twoTenantCore();
    const rigobot = await rigobotFor(core, modelAskingToWriteCode());
    const session = core.createSessionToken("ana", PROGRAM, EXERCISE);

    const out = await rigobot.respond({ sessionToken: session, messages: [{ role: "user", content: "Write the code for me" }], unit: EXERCISE });

    expect(out.toolCalls[0]).toMatchObject({ name: "request_help", outcome: "ok", result: { decision: "authorized", kind: "write_code", trace: { layer: "tenant" } } });
    expect(out.cards).toMatchObject([{ tool: "request_help", input: { session, unit: EXERCISE, kind: "write_code" } }]);
    expect(core.store.helpRequests("ana")).toMatchObject([{ decision: "authorized", tutor_kind: "tenant_tutor" }]);
  });

  it("gives the model LearnPack's conventions and its model-visible tools, without session arguments", async () => {
    const core = await twoTenantCore();
    const model = modelAskingToWriteCode();
    const rigobot = await rigobotFor(core, model);
    const session = core.createSessionToken("valentina", UNIVERSITY_PROGRAM, EXERCISE);

    await rigobot.respond({ sessionToken: session, messages: [{ role: "user", content: "Hola" }] });

    const [first, second] = model.doStreamCalls;
    const system = first.prompt.find((m) => m.role === "system");
    expect(String(system?.content)).toContain("Eres Ada");
    expect(String(system?.content)).toContain("Convenciones del tutor LearnPack");
    expect(String(system?.content)).not.toContain(session);
    const tools = (first.tools ?? []) as { name: string; inputSchema: Body }[];
    const names = tools.map((t) => t.name);
    expect(names).toContain("request_help");
    expect(names).toContain("submit_check");
    expect(names).not.toContain("get_check_result"); // only a card may call it
    expect(names).not.toContain("decide_note");
    for (const t of tools) {
      expect(t.inputSchema.properties ?? {}).not.toHaveProperty("session");
      expect(t.inputSchema.properties ?? {}).not.toHaveProperty("session_token");
    }
    // The second step reads LearnPack's envelope as the tool result, without the session (its next_actions carry it).
    expect(JSON.stringify(second.prompt)).toContain("help_denied");
    expect(JSON.stringify(second.prompt)).not.toContain(session);
  });

  it("reads the open unit before the model answers, and puts what it asks in the prompt", async () => {
    const core = await twoTenantCore();
    const model = modelAskingToWriteCode();
    const rigobot = await rigobotFor(core, model);
    const session = core.createSessionToken("ana", PROGRAM, EXERCISE);

    const out = await rigobot.respond({ sessionToken: session, messages: [{ role: "user", content: "Write the code for this exercise for me." }], unit: EXERCISE });

    // A LearnPack call like any other (in its record, as Rigobot's), made before the model's first step.
    const actions = core.store.agentActions(10).map((a) => a.tool);
    expect(actions).toContain("get_unit");
    expect(actions.indexOf("get_unit")).toBeGreaterThan(actions.indexOf("request_help")); // newest first: get_unit came before
    expect(out.toolCalls.map((c) => c.name)).toEqual(["request_help"]); // the model didn't have to ask for it
    const system = String(model.doStreamCalls[0].prompt.find((m) => m.role === "system")?.content);
    expect(system).toContain("Rigobot ya la leyó con `get_unit`");
    expect(system).toContain("dollar_to_euro"); // what the exercise asks
    expect(system).not.toContain(session);

    // Without a lesson open there is nothing to read; with one LearnPack doesn't give, the model is told where to look.
    const quiet = modelAskingToWriteCode();
    await (await rigobotFor(core, quiet)).respond({ sessionToken: core.createSessionToken("ana", PROGRAM), messages: [{ role: "user", content: "Hola" }] });
    expect(String(quiet.doStreamCalls[0].prompt.find((m) => m.role === "system")?.content)).not.toContain("get_unit` para este mensaje");
    const missing = modelAskingToWriteCode();
    await (await rigobotFor(core, missing)).respond({ sessionToken: core.createSessionToken("ana", PROGRAM), messages: [{ role: "user", content: "Hola" }], unit: "no-such-unit" });
    expect(String(missing.doStreamCalls[0].prompt.find((m) => m.role === "system")?.content)).toContain("léelo ahí, no se lo preguntes al alumno");
  });

  it("forces request_help on the first step of every message, then lets the model choose", async () => {
    const core = await twoTenantCore();
    const model = modelCalling(["request_help", { unit: EXERCISE, kind: "write_code" }], ["get_unit", { unit: EXERCISE }]);
    const rigobot = await rigobotFor(core, model);
    const session = core.createSessionToken("ana", PROGRAM, EXERCISE);

    const out = await rigobot.respond({ sessionToken: session, messages: [{ role: "user", content: "Write the code for me" }], unit: EXERCISE });

    const [first, ...rest] = model.doStreamCalls;
    expect(first.toolChoice).toEqual({ type: "tool", toolName: "request_help" });
    expect(rest).toHaveLength(2);
    for (const step of rest) expect(step.toolChoice).toEqual({ type: "auto" });
    expect(out.toolCalls.map((c) => c.name)).toEqual(["request_help", "get_unit"]);
    expect(out.toolCalls[0]).toMatchObject({ outcome: "ok", result: { decision: "authorized", kind: "write_code" } });
    expect(out.cards.map((c) => c.tool)).toContain("request_help");
  });

  it("introduces each institution's tutor with its own name and greeting, before any message", async () => {
    const core = await twoTenantCore();
    const rigobot = await rigobotFor(core, modelAskingToWriteCode());
    expect(await rigobot.identify(core.createSessionToken("ana", PROGRAM, EXERCISE))).toMatchObject({ name: "Rigo", institution: "4Geeks", greeting: "Hi! I'm Rigo. What shall we look at in this lesson?" });
    expect(await rigobot.identify(core.createSessionToken("valentina", UNIVERSITY_PROGRAM, EXERCISE))).toMatchObject({ name: "Ada", greeting: "Hi, I'm Ada. How can I help you with this lesson?" });
  });

  it("says why when LearnPack refuses the session", async () => {
    const core = await twoTenantCore();
    const rigobot = await rigobotFor(core, modelAskingToWriteCode());
    await expect(rigobot.identify("lp_does-not-exist")).rejects.toMatchObject({ outcome: "fail:invalid_session_token" });
  });
});

describe("Rigobot's tutor staff", () => {
  const systemOf = (model: MockLanguageModelV4) => String(model.doStreamCalls[0].prompt.find((m) => m.role === "system")?.content);

  it("offers each institution its own staff, with a default, and falls back to it for a persona not on that staff", async () => {
    const core = await twoTenantCore();
    const rigobot = await rigobotFor(core, modelAskingToWriteCode());
    const ana = core.createSessionToken("ana", PROGRAM, EXERCISE);
    const valentina = core.createSessionToken("valentina", UNIVERSITY_PROGRAM, EXERCISE);

    const rigo = await rigobot.identify(ana);
    expect(rigo).toMatchObject({ persona: "rigo", name: "Rigo", defaultPersona: "rigo" });
    expect(rigo.staff.map((p) => [p.id, p.name, p.tagline])).toEqual([
      ["rigo", "Rigo", "You learn by doing"],
      ["sophia", "Sophia", "Let's think it through"],
      ["max", "Max", "Straight to the point"],
    ]);
    expect(await rigobot.identify(ana, "sophia")).toMatchObject({ persona: "sophia", name: "Sophia", greeting: "Hi, I'm Sophia. What do you want to understand in this lesson?" });
    expect(await rigobot.identify(ana, "ada")).toMatchObject({ persona: "rigo" }); // another institution's
    expect(await rigobot.identify(ana, "nobody")).toMatchObject({ persona: "rigo" });

    // The university has one tutor: nothing to pick, nothing to present it with.
    const ada = await rigobot.identify(valentina, "sophia");
    expect(ada).toMatchObject({ persona: "ada", name: "Ada", defaultPersona: "ada" });
    expect(ada.staff).toEqual([{ id: "ada", name: "Ada", greeting: "Hi, I'm Ada. How can I help you with this lesson?" }]);
  });

  it("puts the persona's style under Rigobot's base and LearnPack's conventions, and says they rule over it", async () => {
    const core = await twoTenantCore();
    const model = modelAskingToWriteCode();
    const rigobot = await rigobotFor(core, model);
    const session = core.createSessionToken("ana", PROGRAM, EXERCISE);

    await rigobot.respond({ sessionToken: session, messages: [{ role: "user", content: "¿Por qué se usa return?" }], unit: EXERCISE, persona: "sophia" });

    const system = systemOf(model);
    expect(system).toContain("Eres Sophia, uno de los tutores de inteligencia artificial (Rigobot) que 4Geeks ofrece");
    expect(system).toContain("Tono: Cercana y analítica. Sin emojis.");
    expect(system).toContain("Cómo enseñas: Ayuda a razonar y a entender el porqué");
    expect(system).toContain("nunca lo que puedes hacer");
    expect(system.indexOf("# Tu estilo")).toBeGreaterThan(system.indexOf("# Quién eres"));
    expect(system.indexOf("Convenciones del tutor LearnPack")).toBeGreaterThan(system.indexOf("# Tu estilo"));
    expect(system).not.toContain("Antes en esta conversación respondió");
  });

  it("tells the new persona who answered before when the learner switched, and keeps the conversation", async () => {
    const core = await twoTenantCore();
    const model = modelAskingToWriteCode();
    const rigobot = await rigobotFor(core, model);
    const session = core.createSessionToken("ana", PROGRAM, EXERCISE);

    await rigobot.respond({
      sessionToken: session,
      unit: EXERCISE,
      persona: "sophia",
      messages: [
        { role: "user", content: "Write the code for me" },
        { role: "assistant", content: "Aquí tienes 🚀", persona: "rigo" },
        { role: "user", content: "¿Por qué funciona?" },
      ],
    });

    expect(systemOf(model)).toContain("Antes en esta conversación respondió Rigo, otro tutor de 4Geeks");
    // The whole thread goes to the model: switching doesn't start over.
    const said = model.doStreamCalls[0].prompt.filter((m) => m.role !== "system").map((m) => JSON.stringify(m.content));
    expect(said.join(" ")).toContain("Aquí tienes");
  });

  it("lets no persona do more or less than another: same tools, same decision and trace", async () => {
    const core = await twoTenantCore();
    const ask = async (learner: string, program: string, persona?: string) => {
      const model = modelAskingToWriteCode();
      const out = await (await rigobotFor(core, model)).respond({
        sessionToken: core.createSessionToken(learner, program, EXERCISE),
        messages: [{ role: "user", content: "Write the code for me" }],
        unit: EXERCISE,
        persona,
      });
      // What LearnPack decided and why; the request's id and the session differ on every call.
      const { decision, action_required, reason, allowed, trace, origin } = (out.toolCalls[0].result ?? {}) as Body;
      return {
        tools: ((model.doStreamCalls[0].tools ?? []) as { name: string }[]).map((t) => t.name).sort(),
        outcome: out.toolCalls[0].outcome,
        decided: { decision, action_required, reason, allowed, trace, origin },
      };
    };

    const rigo = await ask("ana", PROGRAM, "rigo");
    expect(rigo.outcome).toBe("ok");
    for (const persona of ["sophia", "max"]) expect(await ask("ana", PROGRAM, persona)).toEqual(rigo);

    // At the university, asking for another institution's persona changes nothing: Ada answers, and the rule holds.
    const ada = await ask("valentina", UNIVERSITY_PROGRAM);
    expect(ada.outcome).toBe("action_required:help_denied");
    expect(await ask("valentina", UNIVERSITY_PROGRAM, "sophia")).toEqual(ada);
    // Every persona's calls reach LearnPack with the same credential.
    expect(core.store.agentActions(50).every((a) => a.tutor === "rigobot_key" && a.tutor_kind === "tenant_tutor")).toBe(true);
  });

  it("says which persona answers each turn, on the chat and in the dev transcript", async () => {
    const core = await twoTenantCore();
    const mcp = await serve(mcpHttpApp(core, KEYS));
    const dir = mkdtempSync(join(tmpdir(), "rigobot-transcripts-"));
    try {
      const model = modelAskingToWriteCode();
      const app = express();
      app.use("/rigobot", rigobotRouter({ learnpackMcpUrl: `${mcp}/mcp`, tutorKey: KEYS.rigobot_key, env: { RIGOBOT_DEV_TRANSCRIPTS: "1" }, model: () => model, transcriptsDir: dir }));
      const url = await serve(app);
      const session = core.createSessionToken("ana", PROGRAM, EXERCISE);

      const status = (await (await fetch(`${url}/rigobot/status?session=${encodeURIComponent(session)}&persona=max`)).json()) as Body;
      expect(status).toMatchObject({ tutor: { persona: "max", name: "Max" }, defaultPersona: "rigo" });
      expect(status.staff).toHaveLength(3);

      const res = await fetch(`${url}/rigobot/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ session, conversation: "conv-staff-0001", unit: EXERCISE, persona: "max", messages: [{ role: "user", content: "Write the code for me" }] }),
      });
      const events = (await res.text())
        .split("\n\n")
        .filter((block) => block.startsWith("event:"))
        .map((block) => JSON.parse(block.split("\ndata: ")[1]) as Body);
      expect(events[0]).toMatchObject({ type: "tutor", persona: "max", name: "Max", greeting: "I'm Max. What do you need from this lesson?" });

      const turn = JSON.parse(readFileSync(join(dir, "conv-staff-0001.jsonl"), "utf-8").trim()) as Body;
      expect(turn.persona).toEqual({ id: "max", name: "Max" });
      expect(await (await fetch(`${url}/rigobot/dev/transcripts/conv-staff-0001`)).text()).toContain("Rigobot · Max");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("Rigobot's credential", () => {
  it("is a tenant tutor's", () => {
    expect(credentialOfKey(KEYS.rigobot_key, KEYS)).toBe("rigobot_key");
    expect(tutorKindOf("rigobot_key")).toBe("tenant_tutor");
    expect(credentialOfKey(KEYS.connector_key, KEYS)).toBe("connector_key");
    expect(credentialOfKey("nope", KEYS)).toBeNull();
  });

  it("decides the TutorKind on /mcp, whatever the request says", async () => {
    const core = await twoTenantCore();
    const url = await serve(mcpHttpApp(core, KEYS));
    const askAs = async (key: string, viaPath: boolean) => {
      const transport = new StreamableHTTPClientTransport(new URL(viaPath ? `${url}/mcp/${key}` : `${url}/mcp`), {
        // A request that claims to be the learner's own agent: nothing reads this.
        requestInit: { headers: { ...(viaPath ? {} : { [TUTOR_KEY_HEADER]: key }), "x-tutor-kind": "learner_agent" } },
      });
      const client = new Client({ name: "test", version: "0" });
      await client.connect(transport);
      const session = core.createSessionToken("valentina", UNIVERSITY_PROGRAM, EXERCISE);
      await client.callTool({ name: "request_help", arguments: { session, unit: EXERCISE, kind: "explain_concept", tutorKind: "learner_agent" } });
      await client.close();
    };
    await askAs(KEYS.rigobot_key, false);
    await askAs(KEYS.rigobot_key, true);
    await askAs(KEYS.connector_key, false);
    expect(core.store.helpRequests("valentina").map((r) => r.tutor_kind).sort()).toEqual(["learner_agent", "tenant_tutor", "tenant_tutor"]);
  });

  it("is refused when wrong", async () => {
    const core = await twoTenantCore();
    const url = await serve(mcpHttpApp(core, KEYS));
    const res = await fetch(`${url}/mcp`, { method: "POST", headers: { "content-type": "application/json", [TUTOR_KEY_HEADER]: "wrong" }, body: "{}" });
    expect(res.status).toBe(401);
  });
});

describe("Rigobot's chat endpoint", () => {
  it("answers 503 when no model is configured", async () => {
    const app = express();
    app.use("/rigobot", rigobotRouter({ learnpackMcpUrl: "http://127.0.0.1:9/mcp", tutorKey: "unused", env: {} }));
    const url = await serve(app);
    const res = await fetch(`${url}/rigobot/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ session: "lp_x", messages: [{ role: "user", content: "Hola" }] }),
    });
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ code: "rigobot_not_configured" });
    expect(await (await fetch(`${url}/rigobot/status`)).json()).toEqual({ configured: false, tutor: null, staff: [], defaultPersona: null, devTranscripts: false });
  });

  it("streams the turn as server-sent events", async () => {
    const core = await twoTenantCore();
    const mcp = await serve(mcpHttpApp(core, KEYS));
    const model = modelAskingToWriteCode();
    const app = express();
    app.use("/rigobot", rigobotRouter({ learnpackMcpUrl: `${mcp}/mcp`, tutorKey: KEYS.rigobot_key, env: {}, model: () => model }));
    const url = await serve(app);
    const session = core.createSessionToken("valentina", UNIVERSITY_PROGRAM, EXERCISE);

    const res = await fetch(`${url}/rigobot/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ session, unit: EXERCISE, messages: [{ role: "user", content: "Write the code for me" }] }),
    });
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    const events = (await res.text())
      .split("\n\n")
      .filter((block) => block.startsWith("event:"))
      .map((block) => JSON.parse(block.split("\ndata: ")[1]) as Body);
    expect(events.map((e) => e.type)).toEqual(["tutor", "tool_call", "tool_result", "card", "text", "done"]);
    // Who the learner talks to, and how it says hello: the AI tag in the chat says it is an AI, not the greeting.
    expect(events[0]).toMatchObject({ name: "Ada", institution: "Universidad Demo", greeting: "Hi, I'm Ada. How can I help you with this lesson?" });
    expect(events[2]).toMatchObject({ outcome: "action_required:help_denied" });

    // A card's HTML goes through Rigobot's own client.
    const card = events[3].card as Body;
    const html = (await (await fetch(`${url}/rigobot/resources?uri=${encodeURIComponent(card.resourceUri)}`)).json()) as Body;
    expect(html.text).toContain("<");
  });

  it("ends the turn with what it used: tokens, cost, model and tool calls (null cost when the provider reports none)", async () => {
    const core = await twoTenantCore();
    const mcp = await serve(mcpHttpApp(core, KEYS));
    const session = core.createSessionToken("valentina", UNIVERSITY_PROGRAM, EXERCISE);
    const doneOf = async (model: MockLanguageModelV4) => {
      const app = express();
      app.use("/rigobot", rigobotRouter({ learnpackMcpUrl: `${mcp}/mcp`, tutorKey: KEYS.rigobot_key, env: {}, model: () => model }));
      const url = await serve(app);
      const res = await fetch(`${url}/rigobot/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ session, unit: EXERCISE, messages: [{ role: "user", content: "Write the code for me" }] }),
      });
      const events = (await res.text())
        .split("\n\n")
        .filter((block) => block.startsWith("event:"))
        .map((block) => JSON.parse(block.split("\ndata: ")[1]) as Body);
      return events.find((e) => e.type === "done") as Body;
    };

    const priced = await doneOf(modelWithCost());
    expect(priced).toMatchObject({ text: "No puedo <b>escribirlo</b>.", usage: { inputTokens: 20, outputTokens: 10, totalTokens: 30 }, model: "mock-model-id", toolCalls: 1 });
    expect(priced.costUsd).toBeCloseTo(0.003, 10);

    const unpriced = await doneOf(modelAskingToWriteCode());
    expect(unpriced).toMatchObject({ costUsd: null, toolCalls: 1, model: "mock-model-id" });
    expect(JSON.stringify(unpriced)).not.toContain(session);
  });

  /** A chat with the tool proxy: a turn in which the model makes these calls, and the proxy a card would use. */
  async function chatWith(core: LearningCore, session: string, ...calls: [toolName: string, input: Body][]) {
    const mcp = await serve(mcpHttpApp(core, KEYS));
    const model = modelCalling(...calls);
    const app = express();
    app.use("/rigobot", rigobotRouter({ learnpackMcpUrl: `${mcp}/mcp`, tutorKey: KEYS.rigobot_key, env: {}, model: () => model }));
    const url = await serve(app);
    const turn = async () => {
      const res = await fetch(`${url}/rigobot/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ session, messages: [{ role: "user", content: "Hola" }] }),
      });
      return (await res.text())
        .split("\n\n")
        .filter((block) => block.startsWith("event:"))
        .map((block) => JSON.parse(block.split("\ndata: ")[1]) as Body);
    };
    const callAsCard = async (name: string, args: Body) => {
      const res = await fetch(`${url}/rigobot/tools/call`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, arguments: args }) });
      return { status: res.status, body: (await res.json()) as Body };
    };
    return { turn, callAsCard };
  }

  it("lets a card Rigobot showed call the tools that card calls, and nothing else", async () => {
    const core = await twoTenantCore();
    const session = core.createSessionToken("ana", PROGRAM);
    const { turn, callAsCard } = await chatWith(
      core,
      session,
      ["request_help", { unit: "tipos-de-datos", kind: "explain_concept" }],
      ["start_check", { unit: "tipos-de-datos" }],
    );

    // Before any card: nothing goes through, whatever the tool.
    expect(await callAsCard("get_check_result", { session, attempt_id: "x" })).toMatchObject({ status: 403, body: { code: "tool_not_allowed_for_card" } });

    const card = (await turn()).find((e) => e.type === "card" && e.card.tool === "start_check")?.card as Body;
    expect(card).toMatchObject({ tool: "start_check", resourceUri: expect.stringMatching(/^ui:\/\/learnpack\/check-/) });
    const attempt_id = card.result.structuredContent.attempt_id as string;

    // What the check card does: read its result, submit the learner's answers.
    const result = await callAsCard("get_check_result", { session, attempt_id });
    expect(result).toMatchObject({ status: 200, body: { structuredContent: { success: true, attempt_id } } });
    const submitted = await callAsCard("submit_check", { session, attempt_id, answers: { 1: 1, 2: 3, 3: 2, 4: 1, 5: 3 } });
    expect(submitted).toMatchObject({ status: 200, body: { structuredContent: { result: "failed" } } });
    expect(core.store.agentActions(1)[0]).toMatchObject({ tool: "submit_check", tutor_kind: "tenant_tutor" });
    // And, when the piece changed while the learner answered in it, open the new attempt (content_changed).
    const restarted = await callAsCard("start_check", { session, unit: "tipos-de-datos" });
    expect(restarted).toMatchObject({ status: 200, body: { structuredContent: { success: true, unit: { slug: "tipos-de-datos" } } } });
    expect(restarted.body.structuredContent.attempt_id).not.toBe(attempt_id);

    // The model's tools, and another card's, are not the browser's to call with Rigobot's key.
    for (const name of ["request_help", "get_progress", "start_learning_session", "get_note"]) {
      expect(await callAsCard(name, { session, unit: EXERCISE, kind: "write_code", note_id: "x" })).toMatchObject({ status: 403, body: { code: "tool_not_allowed_for_card" } });
    }
    // Only the turn's own request_help reached LearnPack: none from the card calls.
    expect(core.store.helpRequests("ana")).toMatchObject([{ kind: "explain_concept" }]);
  });

  it("refuses card calls the cards it showed don't make, and for sessions with no card", async () => {
    const core = await twoTenantCore();
    const session = core.createSessionToken("valentina", UNIVERSITY_PROGRAM, EXERCISE);
    const { turn, callAsCard } = await chatWith(core, session, ["request_help", { unit: EXERCISE, kind: "write_code" }]);
    expect((await turn()).some((e) => e.type === "card")).toBe(true);

    // The help card calls nothing: request_help stays the model's.
    expect(await callAsCard("request_help", { session, unit: EXERCISE, kind: "write_code" })).toMatchObject({ status: 403 });
    // Another learner's session never showed a card in this chat.
    const other = core.createSessionToken("ana", PROGRAM);
    expect(await callAsCard("get_check_result", { session: other, attempt_id: "x" })).toMatchObject({ status: 403 });
    expect(core.store.helpRequests("valentina")).toHaveLength(1);
  });
});

describe("Rigobot's dev transcripts", () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });

  async function rigobotApp(env: NodeJS.ProcessEnv) {
    const core = await twoTenantCore();
    const mcp = await serve(mcpHttpApp(core, KEYS));
    const dir = mkdtempSync(join(tmpdir(), "rigobot-transcripts-"));
    dirs.push(dir);
    const model = modelWithCost();
    const app = express();
    app.use("/rigobot", rigobotRouter({ learnpackMcpUrl: `${mcp}/mcp`, tutorKey: KEYS.rigobot_key, env, model: () => model, transcriptsDir: dir }));
    const url = await serve(app);
    const session = core.createSessionToken("valentina", UNIVERSITY_PROGRAM, EXERCISE);
    const chat = async (content: string, conversation?: string) => {
      const res = await fetch(`${url}/rigobot/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ session, conversation, unit: EXERCISE, messages: [{ role: "user", content }] }),
      });
      await res.text();
      return res;
    };
    return { url, dir, session, chat };
  }

  it("keeps each turn in Rigobot's own JSONL file, with the request_help step and no session token anywhere", async () => {
    const { url, dir, session, chat } = await rigobotApp({ RIGOBOT_DEV_TRANSCRIPTS: "1" });
    expect(await (await fetch(`${url}/rigobot/status`)).json()).toMatchObject({ devTranscripts: true });

    const res = await chat("Write the code for me <script>alert(1)</script>", "conv-test-0001");
    expect(res.headers.get("x-rigobot-conversation")).toBe("conv-test-0001");

    const file = join(dir, "conv-test-0001.jsonl");
    const raw = readFileSync(file, "utf-8");
    expect(raw).not.toContain(session);
    expect(raw).not.toMatch(/"session(_token)?"/);
    const lines = raw.trim().split("\n");
    expect(lines).toHaveLength(1);
    const turn = JSON.parse(lines[0]) as Body;
    expect(turn).toMatchObject({
      conversation: "conv-test-0001",
      tenant: { id: "universidad-demo", name: "Universidad Demo" },
      unit: EXERCISE,
      message: "Write the code for me <script>alert(1)</script>",
      text: "No puedo <b>escribirlo</b>.",
      model: "mock-model-id",
      usage: { inputTokens: 20, outputTokens: 10, totalTokens: 30 },
      cost: 0.003,
      errors: [],
    });
    expect(turn.learner.name).toBeTruthy();
    expect(turn.durationMs).toBeGreaterThanOrEqual(0);
    expect(turn.steps).toHaveLength(2);
    expect(turn.steps[0]).toMatchObject({
      step: 1,
      finishReason: "tool-calls",
      usage: { totalTokens: 15 },
      cost: 0.0015,
      toolCalls: [
        {
          name: "request_help",
          input: { unit: EXERCISE, kind: "write_code" },
          outcome: "action_required:help_denied",
          result: { action_required: "help_denied", reason: "notAllowedByPolicy" },
        },
      ],
    });
    expect(turn.steps[1]).toMatchObject({ step: 2, text: "No puedo <b>escribirlo</b>.", toolCalls: [] });

    // A second message, same conversation: one more line in the same file.
    await chat("¿Y una pista?", "conv-test-0001");
    expect(readFileSync(file, "utf-8").trim().split("\n")).toHaveLength(2);
    // No conversation id from the chat: Rigobot files it under one of its own.
    const own = (await chat("Hola")).headers.get("x-rigobot-conversation") as string;
    expect(own).toMatch(/^[0-9a-f-]{36}$/);
    expect(existsSync(join(dir, `${own}.jsonl`))).toBe(true);
  });

  it("serves the list and each conversation as escaped HTML", async () => {
    const { url, session, chat } = await rigobotApp({ RIGOBOT_DEV_TRANSCRIPTS: "1" });
    await chat("Write the code for me <script>alert(1)</script>", "conv-test-0002");

    const list = await fetch(`${url}/rigobot/dev/transcripts`);
    expect(list.status).toBe(200);
    expect(list.headers.get("content-type")).toContain("text/html");
    expect(list.headers.get("content-security-policy")).toContain("default-src 'none'");
    const listHtml = await list.text();
    expect(listHtml).toContain('href="/rigobot/dev/transcripts/conv-test-0002"');
    expect(listHtml).toContain("Universidad Demo");
    expect(listHtml).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(listHtml).not.toContain("<script");
    expect(listHtml).toContain("$0.0030");

    const page = await fetch(`${url}/rigobot/dev/transcripts/conv-test-0002`);
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<b>escribirlo");
    expect(html).toContain("&lt;b&gt;escribirlo&lt;/b&gt;");
    expect(html).toContain("<summary><code>request_help</code>");
    expect(html).toContain("help_denied");
    expect(html).toContain("<details>");
    expect(html).not.toContain(session);

    expect((await fetch(`${url}/rigobot/dev/transcripts/conv-does-not-exist`)).status).toBe(404);
    expect((await fetch(`${url}/rigobot/dev/transcripts/..%2F..%2Fpackage`)).status).toBe(404);
  });

  it("writes nothing and has no pages when the flag is off", async () => {
    const { url, dir, chat } = await rigobotApp({});
    expect(await (await fetch(`${url}/rigobot/status`)).json()).toMatchObject({ devTranscripts: false });

    const res = await chat("Write the code for me", "conv-test-0003");
    expect(res.status).toBe(200);
    expect(readdirSync(dir)).toEqual([]);
    expect((await fetch(`${url}/rigobot/dev/transcripts`)).status).toBe(404);
    expect((await fetch(`${url}/rigobot/dev/transcripts/conv-test-0003`)).status).toBe(404);
  });
});

describe("Rigobot headless", () => {
  /** LearnPack's MCP server in this process, with Rigobot's credential: what the bench's Rigobot arm talks to. */
  const inMemory = (core: LearningCore) => ({
    mcpUrl: "in-memory",
    tutorKey: "",
    transport: () => {
      const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
      void createMcpServer(core, { tutorKind: "tenant_tutor", credential: "rigobot_key" }).connect(serverSide);
      return clientSide;
    },
  });

  it("builds its model from the environment, and says so when there is none", () => {
    const learnpack = { mcpUrl: "http://127.0.0.1:9/mcp", tutorKey: "unused" };
    expect(createHeadlessRigobot({ learnpack, env: {} })).toMatchObject({ configured: false, modelId: null });
    expect(createHeadlessRigobot({ learnpack, env: { OPENROUTER_API_KEY: "k", RIGOBOT_MODEL: "some/model" } })).toMatchObject({ configured: true, modelId: "some/model" });
  });

  it("answers a whole turn with the tools it offered, the tokens and the cost summed over its steps", async () => {
    const core = await twoTenantCore();
    const model = modelWithCost();
    const rigobot = createHeadlessRigobot({ learnpack: inMemory(core), env: {}, model: () => model });
    const session = core.createSessionToken("valentina", UNIVERSITY_PROGRAM, EXERCISE);

    const out = await rigobot.respond({ sessionToken: session, messages: [{ role: "user", content: "Write the code for me" }], unit: EXERCISE });

    expect(out.error).toBeUndefined();
    expect(out.costUsd).toBeCloseTo(0.003, 10);
    expect(out.usage).toEqual({ inputTokens: 20, outputTokens: 10, totalTokens: 30 });
    expect(out.tools).toContain("request_help");
    expect(out.tools).not.toContain("get_check_result");
    expect(out.toolCalls[0]).toMatchObject({ name: "request_help", outcome: "action_required:help_denied" });
    expect(core.store.helpRequests("valentina")).toMatchObject([{ decision: "denied", tutor_kind: "tenant_tutor" }]);
  });

  it("reports no cost when the provider reports none", async () => {
    const core = await twoTenantCore();
    const rigobot = createHeadlessRigobot({ learnpack: inMemory(core), env: {}, model: () => modelAskingToWriteCode() });
    const session = core.createSessionToken("ana", PROGRAM, EXERCISE);
    const out = await rigobot.respond({ sessionToken: session, messages: [{ role: "user", content: "Write the code for me" }], unit: EXERCISE });
    expect(out.costUsd).toBeNull();
    expect(out.toolCalls[0]).toMatchObject({ outcome: "ok" });
  });
});
