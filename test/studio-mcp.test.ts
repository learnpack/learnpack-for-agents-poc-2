import type { AddressInfo } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { LearningCore } from "../src/core/learning.js";
import { CATALOG, CREATOR_CATALOG } from "../src/mcp/catalog.js";
import { mcpHttpApp } from "../src/mcp/http.js";
import { assertCatalogToolNames } from "../src/mcp/respond.js";
import { createMcpServer } from "../src/mcp/server.js";
import { createStudioServer, studioHttpApp } from "../src/mcp/studio.js";
import { SEED_STAFF } from "../src/store/seed.js";
import { cleanGovernanceCores, governanceCore, UNIVERSITY } from "./governance-helpers.js";
import { PROGRAM } from "./helpers.js";

type Body = Record<string, any>;

let core: LearningCore;
beforeAll(async () => {
  ({ core } = await governanceCore());
}, 180_000);
afterAll(cleanGovernanceCores);

async function connect(server: McpServer): Promise<{ client: Client; call: (name: string, args?: Record<string, unknown>) => Promise<Body> }> {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  const client = new Client({ name: "test", version: "0" });
  await client.connect(clientSide);
  return { client, call: async (name, args = {}) => (await client.callTool({ name, arguments: args })).structuredContent as Body };
}

const names = async (client: Client) => new Set((await client.listTools()).tools.map((t) => t.name));

describe("the creator's tools live on their own server", () => {
  it("the connector's and Rigobot's servers list none of them; the studio lists exactly them", async () => {
    for (const caller of [undefined, { tutorKind: "tenant_tutor" as const, credential: "rigobot_key" as const }]) {
      const { client } = await connect(createMcpServer(core, caller));
      const tools = await names(client);
      expect([...tools].filter((t) => CREATOR_CATALOG.has(t))).toEqual([]);
      expect(tools).toEqual(CATALOG);
      await client.close();
    }
    const { client } = await connect(createStudioServer(core));
    expect(await names(client)).toEqual(CREATOR_CATALOG);
    expect(client.getServerVersion()?.name).toBe("learnpack-studio");
    await client.close();
    // The tutor's server is never opened for the creator.
    expect(() => createMcpServer(core, { kind: "creator", credential: "creator_key" })).toThrow();
  });

  it("each path takes only its own key: /mcp refuses the creator's, /studio/mcp the connector's", async () => {
    const app = mcpHttpApp(core, { connector_key: "connector-secret", rigobot_key: "rigobot-secret" });
    app.use(studioHttpApp(core, "creator-secret"));
    const server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const initialize = (path: string) =>
      fetch(`${base}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "0" } } }),
      });
    try {
      expect((await initialize("/mcp/creator-secret")).status).toBe(401);
      expect((await initialize("/studio/mcp/connector-secret")).status).toBe(401);
      expect((await initialize("/studio/mcp/rigobot-secret")).status).toBe(401);
      const studio = await initialize("/studio/mcp/creator-secret");
      expect(studio.status).toBe(200);
      expect(await studio.text()).toContain("learnpack-studio");
      expect((await initialize("/mcp/connector-secret")).status).toBe(200);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

describe("studio tools", () => {
  it("reads signals and the piece (keys only for an Author) and proposes a draft, pointing only to its own tools", async () => {
    const { client, call } = await connect(createStudioServer(core));
    const referenced: string[] = [];
    const track = (b: Body) => {
      referenced.push(...(b.next_actions ?? []).map((a: Body) => a.tool));
      return b;
    };
    const camila = core.createStaffSession(SEED_STAFF.fourGeeksAuthor, "Author");

    const signals = track(await call("get_signals", { session: camila }));
    expect(signals).toMatchObject({ success: true, institution: { id: "4geeks" }, signals: [{ unit: { slug: "tipos-de-datos" }, learners: 41, percent: 68 }] });
    expect(signals.next_actions[0]).toMatchObject({ tool: "get_piece", args_hint: { program: PROGRAM, unit: "tipos-de-datos" } });

    const piece = track(await call("get_piece", { session: camila, program: PROGRAM, unit: "tipos-de-datos" }));
    expect(piece).toMatchObject({ piece: { reserved_material: "included", keys: expect.arrayContaining([expect.objectContaining({ id: "q3", accepted: [2] })]) }, warnings: [] });

    const admin = core.createStaffSession(SEED_STAFF.fourGeeksAdmin, "TenantAdmin");
    const withheld = await call("get_piece", { session: admin, program: PROGRAM, unit: "tipos-de-datos" });
    expect(withheld).toMatchObject({ piece: { reserved_material: "withheld", keys: null }, warnings: [{ code: "reserved_material_withheld" }] });
    expect(JSON.stringify(withheld)).not.toMatch(/"accepted"/);

    const proposed = track(
      await call("propose_change", {
        session: camila,
        program: PROGRAM,
        unit: "tipos-de-datos",
        language: "en",
        cause: "improvement",
        suggested_class: "editorial",
        rationale: "Say that the light has two states.",
        questions: [{ id: "q3", prompt: "A light can only be on or off. Which data type stores that state?" }],
      }),
    );
    expect(proposed).toMatchObject({
      success: true,
      proposal: { status: "draft", computed_minimum_class: "editorial", proposer: { user: "camila", actor_kind: "agent", agent: "creator-agent" } },
      side_effects: [{ kind: "proposal_drafted" }],
    });
    expect(proposed.warnings.map((w: Body) => w.code)).toContain("not_applied");
    // The audit log names the creator, with no learner.
    expect(core.store.agentActions(1)[0]).toMatchObject({ tool: "propose_change", outcome: "ok", learner_id: null, tutor_kind: null, tutor: "creator_key" });

    // A key in a proposal never reaches the log, and neither does a session token (args or next_actions' args_hint).
    const keyed = await call("propose_change", { session: camila, program: PROGRAM, unit: "tipos-de-datos", language: "en", cause: "error", rationale: "'@' is a character.", questions: [{ id: "q5", accepted: [3] }] });
    expect(keyed).toMatchObject({ success: true, proposal: { computed_minimum_class: "unfavorable_correction" } });
    expect(core.store.agentActions(1)[0].args).toMatchObject({ questions: [{ id: "q5", accepted: "withheld" }] });
    expect(JSON.stringify(core.store.agentActions(10))).not.toContain(camila);

    expect(assertCatalogToolNames(referenced, CREATOR_CATALOG)).toEqual({ ok: true });
    await client.close();
  });

  it("refuses a learner's session, and a learner's tutor refuses a staff one", async () => {
    const studio = await connect(createStudioServer(core));
    const learner = core.createSessionToken("ana", PROGRAM);
    expect(await studio.call("get_signals", { session: learner })).toMatchObject({ success: false, code: "role_mismatch" });
    const tutor = await connect(createMcpServer(core));
    const camila = core.createStaffSession(SEED_STAFF.fourGeeksAuthor, "Author");
    expect(await tutor.call("start_learning_session", { session_token: camila })).toMatchObject({ success: false, code: "role_mismatch" });
    // Another institution's program doesn't exist for this session.
    expect(await studio.call("get_piece", { session: camila, program: UNIVERSITY, unit: "tipos-de-datos" })).toMatchObject({ success: false, code: "unknown_program" });
    await studio.client.close();
    await tutor.client.close();
  });
});

describe("a draft is its proposer's until it is sent", () => {
  it("another person of the staff sees neither the draft, its drafting nor the agent's text, until it is sent", async () => {
    const camila = core.createStaffSession(SEED_STAFF.fourGeeksAuthor, "Author");
    const tomas = core.createStaffSession(SEED_STAFF.fourGeeksAdmin, "TenantAdmin");
    const studio = await connect(createStudioServer(core));
    const prompt = "A light can only be on or off: two states. Which data type stores that state?";
    const drafted = await studio.call("propose_change", { session: camila, program: PROGRAM, unit: "tipos-de-datos", language: "en", cause: "improvement", suggested_class: "clarification", rationale: "Clearer.", questions: [{ id: "q3", prompt }] });
    const id = drafted.proposal.id as string;

    // Camila: in her queue, in the piece her agent reads, and in her feed with the agent's call.
    const feedOf = (session: string) => JSON.stringify(core.studioFeed(session, 200).replay);
    expect(core.proposalQueue(camila).map((p) => p.id)).toContain(id);
    expect((await studio.call("get_piece", { session: camila, program: PROGRAM, unit: "tipos-de-datos" })).piece.proposals.map((p: Body) => p.id)).toContain(id);
    expect(feedOf(camila)).toContain(prompt);
    expect(feedOf(camila)).toContain(`"proposal":"${id}"`);

    // Tomás: nothing of it, not even that it exists.
    expect(core.proposalQueue(tomas).map((p) => p.id)).not.toContain(id);
    expect(() => core.proposalDetail(tomas, id)).toThrow("Unknown proposal.");
    expect((await studio.call("get_piece", { session: tomas, program: PROGRAM, unit: "tipos-de-datos" })).piece.proposals.map((p: Body) => p.id)).not.toContain(id);
    expect(feedOf(tomas)).not.toContain(prompt);
    expect(feedOf(tomas)).not.toContain(id);

    // Sent, it is everyone's in scope: the queue, its drafting and the agent's call reach Tomás too.
    await core.submitForAcceptance(camila, id);
    expect(core.proposalQueue(tomas).map((p) => p.id)).toContain(id);
    expect(feedOf(tomas)).toContain(prompt);
    await studio.client.close();
  });
});
