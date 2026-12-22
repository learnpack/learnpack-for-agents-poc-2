// Moment 3 end to end, over HTTP as claude.ai does it: the web's tutor-link gives a code, the learner's own agent
// reaches /mcp/<connector key>, the quiz is graded on the server and the web's live feed hears it.
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { LearningCore } from "../src/core/learning.js";
import { apiRouter } from "../src/http/api.js";
import { mcpHttpApp } from "../src/mcp/http.js";
import { DEMO_PLACES, quizAnswers } from "../scripts/demo-lib.js";
import { SEED_STAFF } from "../src/store/seed.js";
import { cleanGovernanceCores, governanceCore, UNIVERSITY } from "./governance-helpers.js";
import { answerKeys, PROGRAM } from "./helpers.js";

type Body = Record<string, any>;

const KEYS = { connector_key: "connector-moment3", rigobot_key: "rigobot-moment3" };
const QUIZ = "tipos-de-datos";
const OPEN = "clasificar-por-tipo";
/** The answers the demo's guide gives the presenter: passing 5/5 here proves them against the content. */
const RIGHT = quizAnswers();
const CLARIFIED = "A light can only be on or off: two states, yes or no. Which data type stores that state?";
const SLOW = { timeout: 180_000 };

let core: LearningCore;
let server: Server;
let base: string;
const feeds: { close: () => void }[] = [];
/** Every MCP and feed body the learners' side saw: no answer key may be in any. */
const seen: unknown[] = [];

beforeAll(async () => {
  ({ core } = await governanceCore());
  const app = mcpHttpApp(core, KEYS);
  app.use("/api", apiRouter(core));
  server = app.listen(0, "127.0.0.1");
  // Accepting runs in this same process and holds the event loop for seconds (git, validating the registry): without
  // this, the server drops the client's idle keep-alive socket at that moment and the next call fails to send.
  server.keepAliveTimeout = 120_000;
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}, 180_000);

afterAll(async () => {
  for (const f of feeds.splice(0)) f.close();
  await new Promise((resolve) => server.close(resolve));
  cleanGovernanceCores();
});

async function tutorLink(as: string, body: Body): Promise<Body> {
  const res = await fetch(`${base}/api/tutor-link?as=${as}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  expect(res.status).toBe(200);
  return (await res.json()) as Body;
}

/** The learner's own agent, as claude.ai connects: the key in the path, nothing in the headers. */
async function agent(): Promise<{ call: (name: string, args?: Body) => Promise<Body>; close: () => Promise<void> }> {
  const client = new Client({ name: "claude-ai-like", version: "0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp/${KEYS.connector_key}`)));
  return {
    call: async (name, args = {}) => {
      const body = (await client.callTool({ name, arguments: args })).structuredContent as Body;
      seen.push(body);
      return body;
    },
    close: () => client.close(),
  };
}

/** The web's live feed for a learner (SSE), read in the background. */
async function feed(as: string): Promise<{ events: { type: string; data: Body }[] }> {
  const controller = new AbortController();
  const events: { type: string; data: Body }[] = [];
  const res = await fetch(`${base}/api/events?as=${as}`, { signal: controller.signal });
  expect(res.status).toBe(200);
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  void (async () => {
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let at: number;
        while ((at = buffer.indexOf("\n\n")) >= 0) {
          const chunk = buffer.slice(0, at);
          buffer = buffer.slice(at + 2);
          const type = /^event: (.*)$/m.exec(chunk)?.[1];
          const data = /^data: (.*)$/m.exec(chunk)?.[1];
          if (type && data) {
            const parsed = JSON.parse(data) as Body;
            seen.push(parsed);
            events.push({ type, data: parsed });
          }
        }
      }
    } catch {
      // Closed.
    }
  })();
  feeds.push({ close: () => controller.abort() });
  return { events };
}

async function until(check: () => boolean, ms = 5000): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (check()) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return check();
}

const graded = (events: { type: string; data: Body }[], learner: string, unit: string) =>
  events.find((e) => e.type === "domain_event" && e.data.type === "check_graded" && e.data.learner_id === learner && e.data.payload.unit === unit);

describe("moment 3 over HTTP, with the connector key", () => {
  it("Ana: the code from tutor-link opens her session, the quiz and the open question pass, the web hears it and her module reaches 100 %", SLOW, async () => {
    const live = await feed("ana");
    const link = await tutorLink("ana", { program: PROGRAM, unit: QUIZ, intent: "review" });
    expect(link.prompt).toContain(link.token);
    expect(link.url).toMatch(/^https:\/\/claude\.ai\/new\?q=/);

    const lp = await agent();
    try {
      const start = await lp.call("start_learning_session", { session_token: link.token });
      expect(start).toMatchObject({ success: true, learner: { name: "Ana" }, institution: { id: "4geeks" } });
      expect(core.resolveSession(start.session)).toMatchObject({ learner: { id: "ana" }, delivery: { root_program: PROGRAM } });
      const before = (await lp.call("get_progress", { session: start.session })).modules.find((m: Body) => m.slug === "guardar-informacion");
      expect(before.percent).toBe(60);

      const check = await lp.call("start_check", { session: start.session, unit: QUIZ });
      expect(check.questions).toHaveLength(5);
      const passed = await lp.call("submit_check", { session: start.session, attempt_id: check.attempt_id, answers: RIGHT });
      expect(passed).toMatchObject({ result: "passed", score: "5/5", module_progress: { before: 60, after: 80 } });
      expect(await until(() => graded(live.events, "ana", QUIZ) !== undefined)).toBe(true);
      expect(graded(live.events, "ana", QUIZ)!.data.payload).toMatchObject({ passed: true });
      // The agent's calls reach the same feed, named by the credential LearnPack saw.
      expect(live.events.some((e) => e.type === "agent_action" && e.data.tool === "submit_check" && e.data.tutor_kind === "learner_agent")).toBe(true);

      const open = await lp.call("start_check", { session: start.session, unit: OPEN });
      const good = await lp.call("submit_check", {
        session: start.session,
        attempt_id: open.attempt_id,
        answers: { 1: DEMO_PLACES.open.sample },
      });
      expect(good).toMatchObject({ result: "passed", module_progress: { before: 80, after: 100 } });
      expect(await until(() => graded(live.events, "ana", OPEN) !== undefined)).toBe(true);

      // The web reads the same progress.
      const program = (await (await fetch(`${base}/api/programs/${PROGRAM}?as=ana`)).json()) as Body;
      expect(JSON.stringify(program)).toContain("guardar-informacion");
      const module = (await lp.call("get_progress", { session: start.session })).modules.find((m: Body) => m.slug === "guardar-informacion");
      expect(module.percent).toBe(100);
    } finally {
      await lp.close();
    }
  });

  it("Valentina: the same over her institution's copy in Programming I", SLOW, async () => {
    const live = await feed("valentina");
    const link = await tutorLink("valentina", { program: UNIVERSITY, unit: QUIZ });
    expect(link.prompt).toContain("Universidad Demo");
    const lp = await agent();
    try {
      const start = await lp.call("start_learning_session", { session_token: link.token });
      expect(start).toMatchObject({ success: true, learner: { name: "Valentina" }, institution: { id: "universidad-demo" } });
      const moduleOf = async () => (await lp.call("get_progress", { session: start.session })).modules.find((m: Body) => m.units?.some((u: Body) => u.slug === QUIZ) ?? false);
      const before = await moduleOf();
      expect(before).toBeDefined();
      const check = await lp.call("start_check", { session: start.session, unit: QUIZ });
      const passed = await lp.call("submit_check", { session: start.session, attempt_id: check.attempt_id, answers: RIGHT });
      expect(passed).toMatchObject({ result: "passed", score: "5/5" });
      expect(passed.module_progress.after).toBeGreaterThan(passed.module_progress.before);
      expect(await until(() => graded(live.events, "valentina", QUIZ) !== undefined)).toBe(true);
      expect((await moduleOf()).percent).toBeGreaterThan(before.percent);
      // Nothing of Ana's in Valentina's feed.
      expect(live.events.every((e) => (e.type === "domain_event" ? e.data.learner_id : e.data.learner_id ?? "valentina") === "valentina")).toBe(true);
    } finally {
      await lp.close();
    }
  });

  it("a quiz open while its new version is accepted: submit_check says so plainly and points to a new attempt", SLOW, async () => {
    const link = await tutorLink("ana", { program: PROGRAM, unit: QUIZ });
    const lp = await agent();
    try {
      const { session } = await lp.call("start_learning_session", { session_token: link.token });
      const open = await lp.call("start_check", { session, unit: QUIZ });

      // Moment 2 happens meanwhile: Camila's clarification, accepted by the reviewer agent.
      const camila = core.createStaffSession(SEED_STAFF.fourGeeksAuthor, "Author");
      const draft = core.submitProposal({ session: camila, program: PROGRAM, unit: QUIZ, language: "en", cause: "improvement", suggested_class: "clarification", rationale: "Clarify question 3.", questions: [{ id: "q3", prompt: CLARIFIED }], agent: "creator-agent" });
      expect((await core.submitForAcceptance(camila, draft.id)).route).toBe("accepted");

      const changed = await lp.call("submit_check", { session, attempt_id: open.attempt_id, answers: RIGHT });
      expect(changed).toMatchObject({
        action_required: "content_changed",
        attempt_id: open.attempt_id,
        unit: { slug: QUIZ },
        next_actions: [{ tool: "start_check", priority: "required", args_hint: { session, unit: QUIZ } }],
      });
      expect(changed.message).toMatch(/changed while the attempt was open/);
      expect(changed.success).toBeUndefined();
      expect(changed.message).not.toMatch(/submit_check|MCP error/);

      // The new attempt shows the clarified question and is graded on the new version.
      const fresh = await lp.call("start_check", { session, unit: QUIZ });
      expect(fresh.questions[2].prompt).toBe(CLARIFIED);
      const passed = await lp.call("submit_check", { session, attempt_id: fresh.attempt_id, answers: RIGHT });
      expect(passed).toMatchObject({ result: "passed" });
      expect(core.store.getAttempt(open.attempt_id)?.status).not.toBe("open");
    } finally {
      await lp.close();
    }
  });

  it("never sent an answer key to the learner's side", SLOW, async () => {
    // On its own (vitest -t) the tests above haven't run: this one makes the learner's side see something first.
    if (seen.length === 0) {
      const link = await tutorLink("ana", { program: PROGRAM, unit: QUIZ });
      const lp = await agent();
      try {
        const { session } = await lp.call("start_learning_session", { session_token: link.token });
        await lp.call("start_check", { session, unit: QUIZ });
      } finally {
        await lp.close();
      }
    }
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.flatMap((b) => answerKeys(b))).toEqual([]);
  });
});
