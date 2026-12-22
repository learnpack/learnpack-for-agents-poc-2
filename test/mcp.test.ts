import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { EXTENSION_ID, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { beforeEach, describe, expect, it } from "vitest";
import type { LearningCore } from "../src/core/learning.js";
import { CATALOG } from "../src/mcp/catalog.js";
import { assertCatalogToolNames } from "../src/mcp/respond.js";
import { createMcpServer } from "../src/mcp/server.js";
import { seededCore } from "./helpers.js";

type Body = Record<string, any>;

let core: LearningCore;
let client: Client;
/** Every tool name that any response pointed to, checked against the catalog at the end of each flow. */
let referenced: string[];

async function call(name: string, args: Record<string, unknown> = {}): Promise<Body> {
  const res = await client.callTool({ name, arguments: args });
  const body = res.structuredContent as Body;
  // The text content is the same JSON, for hosts that ignore structuredContent.
  expect(JSON.parse((res.content as { text: string }[])[0].text)).toEqual(body);
  if (body.success === true || body.action_required) {
    expect(Array.isArray(body.warnings)).toBe(true);
    expect(Array.isArray(body.next_actions)).toBe(true);
  }
  referenced.push(...(body.next_actions ?? []).map((a: Body) => a.tool));
  referenced.push(...(body.discovery_path?.items ?? []).filter((i: Body) => i.kind === "tool").map((i: Body) => i.tool));
  return body;
}

beforeEach(async () => {
  core = await seededCore();
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await createMcpServer(core).connect(serverSide);
  client = new Client({ name: "test", version: "0" });
  await client.connect(clientSide);
  referenced = [];
});

describe("catalog", () => {
  it("registers exactly the catalog tools", async () => {
    const { tools } = await client.listTools();
    expect(new Set(tools.map((t) => t.name))).toEqual(CATALOG);
  });
});

describe("the demo learning loop", () => {
  it("bootstraps, teaches, fails, remediates, passes and moves progress, pointing only to real tools", async () => {
    const start = await call("start_learning_session");
    expect(start).toMatchObject({ success: true, learner: { name: "Ana" }, current_module: { percent: 60 } });
    expect(start.tutor_conventions.content).toContain("Integridad");
    expect(start.warnings).toEqual([]);
    expect(start.next_actions.find((a: Body) => a.priority === "required")).toMatchObject({ tool: "start_check", args_hint: { unit: "tipos-de-datos" } });
    const session = start.session as string;
    // No token: the demo learner, in her institution and the Delivery of her program.
    expect(core.resolveSession(session)).toMatchObject({ learner: { id: "ana" }, tenant: { id: "4geeks" }, delivery: { root_program: "fundamentos-programacion" } });

    const again = await call("start_learning_session", { session_token: session, known_conventions_version: start.tutor_conventions.version });
    expect(again.tutor_conventions.content).toBeUndefined();

    const unit = await call("get_unit", { session, unit: "tipos-de-datos" });
    expect(unit.unit.content).not.toMatch(/\[x\]/);
    expect(unit.discovery_path.items[0]).toMatchObject({ kind: "think", id: "address_misconception" });
    expect(unit.last_attempt.wrong_questions.map((q: Body) => q.n)).toEqual([1, 3]);
    // The program and the package are both in English, so there is nothing to translate on the fly.
    expect(unit.unit).toMatchObject({ source_language: "en", content_language: "en" });
    expect(unit.warnings.map((w: Body) => w.code)).not.toContain("content_language");

    const playbook = await call("get_unit_playbook", { session, unit: "tipos-de-datos" });
    expect(playbook.hints.length).toBeGreaterThan(1);

    const check = await call("start_check", { session, unit: "tipos-de-datos" });
    expect(JSON.stringify(check)).not.toMatch(/"correct"/);
    expect(check.questions).toHaveLength(5);

    const failed = await call("submit_check", { session, attempt_id: check.attempt_id, answers: { 1: 1, 2: 3, 3: 2, 4: 1, 5: 3 } });
    expect(failed).toMatchObject({ result: "failed", score: "3/5", module_progress: { before: 60, after: 60 } });
    expect(failed.warnings[0].code).toBe("progress_unchanged");
    expect(JSON.stringify(failed)).not.toMatch(/Integer/);

    const retry = await call("start_check", { session, unit: "tipos-de-datos" });
    const passed = await call("submit_check", { session, attempt_id: retry.attempt_id, answers: { 1: 2, 2: 3, 3: 2, 4: 2, 5: 3 } });
    expect(passed).toMatchObject({ result: "passed", score: "5/5", module_progress: { before: 60, after: 80 } });
    // "quiz-perfecto" was already earned on the variables quiz, so only the comeback is new.
    expect(passed.new_achievements.map((a: Body) => a.slug)).toEqual(["perseverancia"]);
    expect(passed.side_effects.map((s: Body) => s.kind)).toEqual(["evidence_recorded", "progress_updated", "achievement_earned"]);

    // A card re-mounted later asks the server what happened to its attempt.
    const replay = await call("get_check_result", { session, attempt_id: retry.attempt_id });
    expect(replay).toMatchObject({ status: "submitted", graded: { result: "passed", score: "5/5" } });

    const open = await call("start_check", { session, unit: "clasificar-por-tipo" });
    expect(open).toMatchObject({ display_language: "en", prompts: [{ n: 1, prompt: expect.stringMatching(/^What is the importance of classifying/), min_words: 8 }] });

    // The server corrects the open answer: not yet, with feedback the tutor builds on.
    const weak = await call("submit_check", { session, attempt_id: open.attempt_id, answers: { 1: "Es importante porque así todo queda más ordenado y prolijo en el programa." } });
    expect(weak).toMatchObject({ result: "failed", feedback: [{ n: 1, passed: false }] });
    expect(weak.warnings.map((w: Body) => w.code)).toContain("progress_unchanged");
    expect((await call("get_progress", { session })).modules[1]).toMatchObject({ slug: "guardar-informacion", percent: 80 });
    // Answered on a card, the tutor still sees what the learner wrote and what the correction said.
    const after = await call("get_unit", { session, unit: "clasificar-por-tipo" });
    expect(after.last_attempt).toMatchObject({ passed: false, answers: [{ n: 1, text: expect.stringContaining("ordenado"), passed: false, feedback: expect.any(String) }] });

    const second = await call("start_check", { session, unit: "clasificar-por-tipo" });
    const good = await call("submit_check", { session, attempt_id: second.attempt_id, answers: { 1: "Porque así la computadora sabe qué puede hacer con cada dato: con números hace cuentas, con texto no." } });
    expect(good).toMatchObject({ result: "passed", feedback: [{ n: 1, passed: true }], module_progress: { before: 80, after: 100 } });

    expect(assertCatalogToolNames(referenced, CATALOG)).toEqual({ ok: true });
  });

  it("keeps a completed unit completed when a review attempt fails, and says so", async () => {
    const session = (await call("start_learning_session")).session as string;
    const first = await call("start_check", { session, unit: "tipos-de-datos" });
    await call("submit_check", { session, attempt_id: first.attempt_id, answers: { 1: 2, 2: 3, 3: 2, 4: 2, 5: 3 } });

    // A spaced review: the same check again, failed this time.
    const review = await call("start_check", { session, unit: "tipos-de-datos" });
    const failed = await call("submit_check", { session, attempt_id: review.attempt_id, answers: { 1: 1, 2: 3, 3: 2, 4: 1, 5: 3 } });
    expect(failed).toMatchObject({ result: "failed", score: "3/5", module_progress: { before: 80, after: 80 } });
    expect(failed.warnings[0]).toMatchObject({ code: "progress_unchanged", message: expect.stringMatching(/stays completed/) });
    expect(failed.warnings[0].message).not.toMatch(/pending/);
    // Retrying is up to the learner: nothing is pending.
    expect(failed.next_actions.find((a: Body) => a.tool === "start_check")).toMatchObject({ priority: "optional" });

    const progress = await call("get_progress", { session });
    expect(progress.modules[1].units.find((u: Body) => u.slug === "tipos-de-datos")).toMatchObject({ status: "completed" });
    expect(assertCatalogToolNames(referenced, CATALOG)).toEqual({ ok: true });
  });
});

describe("gates", () => {
  it("keeps answers locked, opens any unit and sends counting a check as done to a mentor", async () => {
    const { session } = await call("start_learning_session");

    const solution = await call("request_solution", { session, unit: "tipos-de-datos" });
    expect(solution).toMatchObject({ action_required: "solution_locked", attempts_needed: 1 });

    const ahead = await call("get_unit", { session, unit: "hola-mundo" });
    expect(ahead).toMatchObject({ success: true, unit: { slug: "hola-mundo" } });
    expect(ahead.warnings.map((w: Body) => w.code)).toContain("recommended_before");

    const skip = await call("request_skip", { session, unit: "tipos-de-datos", reason: "Ya lo sé" });
    expect(skip).toMatchObject({ action_required: "mentor_approval_required", mentor_notified: true });
    expect(core.store.events(1)[0].type).toBe("mentor_attention_requested");

    expect(assertCatalogToolNames(referenced, CATALOG)).toEqual({ ok: true });
  });

  it("stops the agent from submitting another learner's attempt or an unknown session", async () => {
    const { session } = await call("start_learning_session");
    const leo = core.createSessionToken("leo", "fundamentos-programacion");
    const { attempt_id } = await call("start_check", { session: leo, unit: "variables" });

    expect(await call("submit_check", { session, attempt_id, answers: { 1: 2, 2: 3, 3: 3 } })).toMatchObject({ success: false, code: "attempt_not_yours" });
    expect(await call("get_progress", { session: "lp_forged" })).toMatchObject({ success: false, code: "invalid_session_token" });
  });
});

describe("audit log", () => {
  it("records every tool call with its outcome and offered next_actions, without the session token", async () => {
    const { session } = await call("start_learning_session");
    await call("request_solution", { session, unit: "tipos-de-datos" });
    const [last, first] = core.store.agentActions(2);
    expect(first).toMatchObject({ tool: "start_learning_session", learner_id: "ana", outcome: "ok" });
    expect(last).toMatchObject({ tool: "request_solution", outcome: "action_required:solution_locked", args: { unit: "tipos-de-datos" } });
    expect(JSON.stringify(last.args)).not.toContain("lp_");
  });
});

describe("what the client shows", () => {
  async function instructionsFor(capabilities: Record<string, unknown>): Promise<string> {
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await createMcpServer(core).connect(serverSide);
    // `extensions` is where MCP Apps hosts declare the UI (SEP-1724); the SDK types don't list it yet.
    const other = new Client({ name: "host", version: "0" }, { capabilities: capabilities as never });
    await other.connect(clientSide);
    const start = (await other.callTool({ name: "start_learning_session", arguments: {} })).structuredContent as Body;
    const check = (await other.callTool({ name: "start_check", arguments: { session: start.session, unit: "tipos-de-datos" } })).structuredContent as Body;
    return check.instructions as string;
  }

  it("tells the tutor the quiz is on screen when the client declared MCP Apps", async () => {
    const ui = { extensions: { [EXTENSION_ID]: { mimeTypes: [RESOURCE_MIME_TYPE] } } };
    expect(await instructionsFor(ui)).toMatch(/^The learner sees this quiz on a card/);
  });

  it("asks for the questions in text when the client declared no cards", async () => {
    expect(await instructionsFor({})).toMatch(/^This chat shows no cards: show every question/);
  });
});

describe("search", () => {
  it("lets the tutor find where something is, in this program or another of the learner's", async () => {
    const { session } = await call("start_learning_session");
    const found = await call("search_content", { session, query: "boolean" });
    expect(found.results[0]).toMatchObject({ unit: { slug: "tipos-de-datos" }, in_this_session: true, status: "in_progress" });
    expect(found.results[0].excerpt).toBeTypeOf("string");
    expect(found.next_actions).toContainEqual(expect.objectContaining({ tool: "get_unit", args_hint: { session, unit: expect.any(String) } }));

    // This core only loads the bootcamp; results from the learner's other programs are covered in search.test.ts.
    const onlyHere = await call("search_content", { session, query: "loop", scope: "program" });
    expect(onlyHere.results.length).toBeGreaterThan(0);
    expect(onlyHere.results.every((r: Body) => r.in_this_session)).toBe(true);

    expect(await call("search_content", { session, query: "xylofono" })).toMatchObject({ results: [], warnings: [expect.objectContaining({ code: "no_results" })] });
    expect(assertCatalogToolNames(referenced, CATALOG)).toEqual({ ok: true });
  });
});

describe("learner notes", () => {
  it("only proposes a note: the learner's click on the card keeps it, and the tutor sees it next time", async () => {
    const { session } = await call("start_learning_session");
    const check = await call("start_check", { session, unit: "tipos-de-datos" });
    const passed = await call("submit_check", { session, attempt_id: check.attempt_id, answers: { 1: 2, 2: 3, 3: 2, 4: 2, 5: 3 } });
    // Nothing pushes the tutor to write notes after every check.
    expect(passed.next_actions.map((a: Body) => a.tool)).not.toContain("propose_note");

    const unit = await call("get_unit", { session, unit: "tipos-de-datos" });
    expect(unit.unit.sections.map((s: Body) => s.id)).toContain("why-does-this-matter");
    expect(unit.learner_notes).toHaveLength(2);

    const proposed = await call("propose_note", { session, unit: "tipos-de-datos", section: "why-does-this-matter", text: "Azúcar y sal: parecen iguales, no son el mismo tipo." });
    expect(proposed).toMatchObject({ success: true, note: { status: "proposed", where: { unit: "Different kinds of information", section: "Why Does This Matter?" } } });
    expect((await call("get_unit", { session, unit: "tipos-de-datos" })).learner_notes).toHaveLength(2);

    // What the card calls when the learner presses Save (after rewording it).
    const kept = await call("decide_note", { session, note_id: proposed.note.id, decision: "save", text: "Azúcar y sal: mismo aspecto, distinto tipo." });
    expect(kept.note).toMatchObject({ status: "saved", text: "Azúcar y sal: mismo aspecto, distinto tipo." });
    expect(await call("get_note", { session, note_id: proposed.note.id })).toMatchObject({ note: { status: "saved" } });
    expect(await call("decide_note", { session, note_id: proposed.note.id, decision: "discard" })).toMatchObject({ success: false, code: "note_already_decided" });

    const again = await call("get_unit", { session, unit: "tipos-de-datos" });
    expect(again.learner_notes[0]).toMatchObject({ text: "Azúcar y sal: mismo aspecto, distinto tipo.", section: "why-does-this-matter", written_by: "you, accepted by the learner" });
    expect(assertCatalogToolNames(referenced, CATALOG)).toEqual({ ok: true });
  });

  it("hides the decision tools from the model, and rejects a section the unit doesn't have", async () => {
    const { tools } = await client.listTools();
    for (const name of ["decide_note", "get_note"]) expect(tools.find((t) => t.name === name)?._meta).toMatchObject({ ui: { visibility: ["app"] } });
    expect(tools.find((t) => t.name === "propose_note")?._meta).toMatchObject({ ui: { resourceUri: expect.stringMatching(/^ui:\/\/learnpack\/note-/) } });

    const { session } = await call("start_learning_session");
    expect(await call("propose_note", { session, unit: "tipos-de-datos", section: "nope", text: "x" })).toMatchObject({ success: false, code: "unknown_section" });
  });
});

describe("imported 4Geeks content in the chat", () => {
  async function session(): Promise<string> {
    await core.load(["ai-engineering"]);
    core.store.enroll("ana", "ai-engineering");
    return core.createSessionToken("ana", "ai-engineering");
  }

  it("mentions an image instead of a link the chat can't show", async () => {
    const res = await call("get_unit", { session: await session(), unit: "welcome-to-rag" });
    expect(res.unit.content).toContain("[imagen]");
    expect(res.unit.content).not.toMatch(/asset:|\/api\/assets\//);
  });

  it("says what the chat can't do: deliver a project, check a practice; and that the company isn't chosen yet", async () => {
    const s = await session();
    const project = await call("get_unit", { session: s, unit: "ai-eng-milestone-rag-knowledge-base" });
    expect(project.warnings.map((w: Body) => w.code)).toEqual(expect.arrayContaining(["delivery_required", "variant_not_chosen"]));
    expect(project.unit.company).toBeNull();
    core.choose("ana", "ai-engineering", "ai-engineering-companies", "trackflow");
    const chosen = await call("get_unit", { session: s, unit: "ai-eng-milestone-rag-knowledge-base" });
    expect(chosen.unit.company).toBe("TrackFlow");
    expect(chosen.unit.content).toContain("trackflow_knowledge");
    expect(chosen.warnings.map((w: Body) => w.code)).not.toContain("variant_not_chosen");

    const practice = core.program("ai-engineering").modules.flatMap((m) => m.units).find((u) => u.kind === "practice")!;
    const shown = await call("get_unit", { session: s, unit: practice.slug });
    expect(shown.warnings.map((w: Body) => w.code)).toContain("unchecked_practice");
    expect(shown.next_actions[0]).toMatchObject({ tool: "get_progress" });
  });
});
