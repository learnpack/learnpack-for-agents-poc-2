import type { AddressInfo } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import express from "express";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { LearningCore } from "../src/core/learning.js";
import { apiRouter } from "../src/http/api.js";
import { studioApiRouter } from "../src/http/studio.js";
import { createStudioServer } from "../src/mcp/studio.js";
import { CLARIFICATIONS_DELEGATION, REVIEWER_AGENT, SEED_STAFF } from "../src/store/seed.js";
import { cleanGovernanceCores, governanceCore, UNIVERSITY } from "./governance-helpers.js";
import { answerKeys, PROGRAM } from "./helpers.js";

type Body = Record<string, any>;

const QUIZ = "tipos-de-datos";
const SLOW = { timeout: 180_000 };

let core: LearningCore;
let base: string;
let close: () => void;
/** Every studio response a role without `viewReservedMaterial` received, to check that no key ever reached it. */
const seenByAdmins: unknown[] = [];

beforeAll(async () => {
  ({ core } = await governanceCore());
  const app = express();
  app.use(express.json());
  app.use("/api/studio", studioApiRouter(core));
  app.use("/api", apiRouter(core));
  const server = app.listen(0, "127.0.0.1");
  // The core writes to git synchronously and this test shares the server's event loop: an idle keep-alive socket
  // the server would close meanwhile is reused by the next fetch (ECONNRESET). Keep idle sockets open.
  server.keepAliveTimeout = 0;
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => {
    server.closeAllConnections();
    server.close();
  };
}, 180_000);

afterAll(() => {
  close();
  cleanGovernanceCores();
});

async function studio(path: string, init: { session?: string; method?: string; body?: unknown } = {}): Promise<{ status: number; body: Body }> {
  const res = await fetch(`${base}/api/studio${path}`, {
    method: init.method ?? (init.body === undefined ? "GET" : "POST"),
    headers: { "content-type": "application/json", ...(init.session ? { "x-staff-session": init.session } : {}) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  return { status: res.status, body: (await res.json()) as Body };
}

/** A staff session opened the way the web opens one. */
async function open(user: string, role: string): Promise<string> {
  const res = await studio("/sessions", { body: { user, role } });
  expect(res.status).toBe(201);
  return res.body.session as string;
}

/** Keys and what gives them away: a quiz key (`accepted` with options in it), a piece's `keys`, the wrong options chosen. */
function reservedMaterial(value: unknown): string[] {
  const studioKeys = (v: unknown, path: string): string[] => {
    if (Array.isArray(v)) return v.flatMap((x, i) => studioKeys(x, `${path}[${i}]`));
    if (!v || typeof v !== "object") return [];
    return Object.entries(v).flatMap(([k, x]) =>
      (k === "accepted" && Array.isArray(x) && x.length) || (k === "keys" && x !== null) || (k === "wrong_options" && x !== null) ? [`${path}.${k}`] : studioKeys(x, `${path}.${k}`),
    );
  };
  return [...answerKeys(value), ...studioKeys(value, "$")];
}

/** A live feed (SSE), read in the background until closed. */
async function listen(url: string): Promise<{ events: { type: string; data: Body }[]; status: number; close: () => void; ended: () => boolean }> {
  const controller = new AbortController();
  const events: { type: string; data: Body }[] = [];
  let ended = false;
  const res = await fetch(url, { signal: controller.signal });
  if (res.ok && res.body) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    void (async () => {
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) {
            ended = true;
            break;
          }
          buffer += decoder.decode(value, { stream: true });
          let at: number;
          while ((at = buffer.indexOf("\n\n")) >= 0) {
            const chunk = buffer.slice(0, at);
            buffer = buffer.slice(at + 2);
            const type = /^event: (.*)$/m.exec(chunk)?.[1];
            const data = /^data: (.*)$/m.exec(chunk)?.[1];
            if (type && data) events.push({ type, data: JSON.parse(data) as Body });
          }
        }
      } catch {
        // Closed.
      }
    })();
  }
  return { events, status: res.status, close: () => controller.abort(), ended: () => ended };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 150));

describe("studio sessions: demo identity, like ?as=", () => {
  it("opens a session for a person and one of their roles; refuses another role, a learner's session and an unknown one", async () => {
    const staff = await studio("/staff");
    expect(staff.status).toBe(200);
    const people = (staff.body.tenants as Body[]).flatMap((t) => (t.people as Body[]).map((p) => `${t.tenant.id}:${p.user}:${p.roles[0].role}`));
    expect(people).toEqual(expect.arrayContaining(["4geeks:camila:Author", "4geeks:4geeks-admin:TenantAdmin", "universidad-demo:ines:Author", "universidad-demo:julian:Author", "universidad-demo:universidad-demo-admin:TenantAdmin"]));

    const created = await studio("/sessions", { body: { user: SEED_STAFF.fourGeeksAuthor, role: "Author" } });
    expect(created).toMatchObject({ status: 201, body: { session: expect.stringMatching(/^lps_/), user: { id: "camila", name: "Camila Rojas" }, tenant: { id: "4geeks", name: "4Geeks" }, role: "Author" } });
    const me = await studio("/me", { session: created.body.session });
    expect(me.body).toMatchObject({ user: { id: "camila" }, rules: { distinct_acceptor: { value: true, origin: { point: "content.distinctAcceptor" } }, delegations: [{ name: CLARIFICATIONS_DELEGATION, mode: "active" }] } });

    expect(await studio("/sessions", { body: { user: SEED_STAFF.fourGeeksAuthor, role: "TenantAdmin" } })).toMatchObject({ status: 403, body: { code: "role_mismatch", reason: "roleMismatch" } });
    expect(await studio("/sessions", { body: { user: SEED_STAFF.fourGeeksAuthor, role: "Wizard" } })).toMatchObject({ status: 400, body: { code: "invalid_role" } });
    const learnerSession = core.createSessionToken("ana", PROGRAM, null);
    expect(await studio("/proposals", { session: learnerSession })).toMatchObject({ status: 403, body: { code: "role_mismatch" } });
    expect(await studio("/proposals", { session: "lps_made-up" })).toMatchObject({ status: 401, body: { code: "invalid_session_token" } });
    expect(await studio("/proposals")).toMatchObject({ status: 401, body: { code: "invalid_session_token" } });
  });

  it("shows each tenant its own signals only: 41 learners and 68% in 4Geeks", async () => {
    const camila = await open(SEED_STAFF.fourGeeksAuthor, "Author");
    const ines = await open(SEED_STAFF.universityAuthor, "Author");
    const ours = (await studio("/signals", { session: camila })).body.signals as Body[];
    expect(ours).toHaveLength(1);
    expect(ours[0]).toMatchObject({ unit: { slug: QUIZ }, question: { id: "q3", n: 3 }, learners: 41, percent: 68, reserved_material: "included" });
    const theirs = (await studio("/signals", { session: ines })).body.signals as Body[];
    expect(theirs.every((s) => s.program.slug === UNIVERSITY)).toBe(true);
    expect(theirs.map((s) => s.piece)).not.toContain(ours[0].piece);
    expect(theirs[0]).toMatchObject({ learners: 23, percent: 61 });
  });
});

describe("moment 2 in 4Geeks, through the studio's API", () => {
  it("Improve with AI opens the chat with a session for the same person; the agent drafts, Camila sends it and the reviewer agent accepts 1.1", SLOW, async () => {
    const camila = await open(SEED_STAFF.fourGeeksAuthor, "Author");
    const ines = await open(SEED_STAFF.universityAuthor, "Author");
    const ourFeed = await listen(`${base}/api/studio/events?session=${camila}`);
    const theirFeed = await listen(`${base}/api/studio/events?session=${ines}`);
    const learnerFeed = await listen(`${base}/api/events?as=ana`);
    expect([ourFeed.status, theirFeed.status, learnerFeed.status]).toEqual([200, 200, 200]);
    expect((await listen(`${base}/api/studio/events?session=lps_made-up`)).status).toBe(401);

    // "Improve with AI": a prefilled message for claude.ai with a new staff session, never the creator's key.
    const link = await studio("/link", { session: camila, body: { program: PROGRAM, unit: QUIZ, question: "q3" } });
    expect(link.status).toBe(200);
    expect(link.body.url).toMatch(/^https:\/\/claude\.ai\/new\?q=/);
    const prompt = decodeURIComponent(String(link.body.url).slice("https://claude.ai/new?q=".length));
    expect(prompt).toBe(link.body.prompt);
    expect(prompt).toContain("68%");
    expect(prompt).toContain("draft");
    const token = /(lps_[A-Za-z0-9_-]+)$/.exec(prompt)?.[1];
    expect(token).toBeDefined();
    expect(token).not.toBe(camila);
    expect(core.resolveStaffSession(token!)).toMatchObject({ user: { id: "camila" }, role: "Author", tenant: { id: "4geeks" } });
    expect(Object.keys(link.body).sort()).toEqual(["prompt", "url"]);
    expect(JSON.stringify(link.body)).not.toMatch(/studio\/mcp|creator[-_]key|x-creator-key/i);

    // The creator's agent, on the studio's MCP with that session, leaves a draft.
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await createStudioServer(core).connect(serverSide);
    const client = new Client({ name: "creator", version: "0" });
    await client.connect(clientSide);
    const proposed = (
      await client.callTool({
        name: "propose_change",
        arguments: {
          session: token,
          program: PROGRAM,
          unit: QUIZ,
          language: "en",
          cause: "improvement",
          suggested_class: "clarification",
          rationale: "68% choose 'String': the question doesn't say that the light has only two states.",
          questions: [{ id: "q3", prompt: "A light can only be on or off: two states. Which data type stores that state?" }],
        },
      })
    ).structuredContent as Body;
    await client.close();
    expect(proposed).toMatchObject({ success: true, proposal: { status: "draft" } });
    const id = proposed.proposal.id as string;

    const queue = (await studio("/proposals", { session: camila })).body.proposals as Body[];
    expect(queue[0]).toMatchObject({
      id,
      status: "draft",
      proposer: { user: "camila", actor_kind: "agent", agent: "creator-agent" },
      acceptance_route: { kind: "delegation", delegation: { name: CLARIFICATIONS_DELEGATION, mode: "active" }, agent: REVIEWER_AGENT("4geeks") },
      viewer: { can_submit: true, can_withdraw: true },
    });

    // Camila sends it from the web; the reviewer agent accepts it under "Clarifications" and 1.1 is born.
    const sent = await studio(`/proposals/${id}/submit`, { session: camila, body: {} });
    expect(sent.status).toBe(200);
    expect(sent.body).toMatchObject({
      route: "accepted",
      error: null,
      proposal: {
        status: "accepted",
        impact: { learners_with_evidence: 41, completions_lost: 0 },
        provenance: { version: "1.1.0", accepted_by: { id: REVIEWER_AGENT("4geeks"), actor_kind: "agent" }, delegation: { name: CLARIFICATIONS_DELEGATION }, confirmed_class: "clarification" },
        reserved_material: "included",
      },
    });
    expect(core.unit(PROGRAM, QUIZ).source?.activity_version).toBe("1.1.0");
    expect(await studio(`/proposals/${id}/submit`, { session: camila, body: {} })).toMatchObject({ status: 409, body: { code: "proposal_not_draft" } });

    // Tomás (TenantAdmin) reads the same proposal without its keys.
    const tomas = await open(SEED_STAFF.fourGeeksAdmin, "TenantAdmin");
    const asAdmin = await studio(`/proposals/${id}`, { session: tomas });
    seenByAdmins.push(asAdmin.body, (await studio("/signals", { session: tomas })).body, (await studio(`/pieces/${PROGRAM}/${QUIZ}`, { session: tomas })).body);
    expect(asAdmin.body).toMatchObject({ status: "accepted", reserved_material: "withheld" });

    await settle();
    ourFeed.close();
    theirFeed.close();
    learnerFeed.close();
    // The studio's feed: 4Geeks' content events and its creator's agent calls, with their tenant.
    const ourTypes = ourFeed.events.filter((e) => e.type === "domain_event").map((e) => e.data.type);
    expect(ourTypes).toEqual(expect.arrayContaining(["proposal_drafted", "proposal_ready_for_acceptance", "proposal_accepted", "version_published"]));
    expect(ourFeed.events.filter((e) => e.type === "domain_event").every((e) => e.data.payload.tenant_id === "4geeks" && e.data.learner_id === null)).toBe(true);
    const calls = ourFeed.events.filter((e) => e.type === "agent_action").map((e) => e.data);
    expect(calls).toEqual(expect.arrayContaining([expect.objectContaining({ tool: "propose_change", tenant_id: "4geeks", learner_id: null, tutor: "creator_key" })]));
    expect(JSON.stringify(ourFeed.events)).not.toContain(token!);
    expect(ourFeed.events.flatMap((e) => reservedMaterial(e.data))).toEqual([]);
    // Universidad Demo's feed hears nothing of 4Geeks.
    expect(theirFeed.events.every((e) => (e.type === "domain_event" ? e.data.payload.tenant_id : e.data.tenant_id) === "universidad-demo")).toBe(true);
    expect(theirFeed.events.some((e) => e.data.payload?.proposal === id || e.data.tool === "propose_change")).toBe(false);
    // The learner's feed is as it was: none of it.
    expect(learnerFeed.events.some((e) => e.data.learner_id !== "ana")).toBe(false);
    expect(learnerFeed.events.some((e) => e.data.tool === "propose_change" || String(e.data.type).startsWith("proposal_") || e.data.type === "version_published")).toBe(false);
  });
});

describe("moment 2 in Universidad Demo: another person accepts", () => {
  it("the queue says Julián accepts, not Inés; Inés can't, even forcing it; Julián accepts with the impact report", SLOW, async () => {
    const ines = await open(SEED_STAFF.universityAuthor, "Author");
    const julian = await open(SEED_STAFF.universityOtherAuthor, "Author");
    const draft = core.submitProposal({
      session: ines,
      program: UNIVERSITY,
      unit: QUIZ,
      language: "en",
      cause: "improvement",
      suggested_class: "clarification",
      rationale: "El enunciado no dice que la luz solo tiene dos estados.",
      questions: [{ id: "q3", prompt: "A light can only be on or off. Which data type stores that state?" }],
    });
    const sent = await studio(`/proposals/${draft.id}/submit`, { session: ines, body: {} });
    expect(sent.body).toMatchObject({ route: "person", proposal: { status: "submitted", acceptance_route: { kind: "person" } } });

    const mine = (await studio("/proposals", { session: ines })).body.proposals as Body[];
    const entry = mine.find((p) => p.id === draft.id)!;
    expect(entry.acceptance_route.acceptors.map((a: Body) => a.name)).toContain("Julián Ortega");
    expect(entry.acceptance_route.acceptors.map((a: Body) => a.user)).not.toContain(SEED_STAFF.universityAuthor);
    expect(entry.viewer).toMatchObject({ can_accept: false, reason: "sameAsProposer", reasons: { accept: { code: "sameAsProposer" } } });

    const forced = await studio(`/proposals/${draft.id}/accept`, { session: ines, body: {} });
    expect(forced).toMatchObject({ status: 403, body: { code: "acceptance_denied", reason: "sameAsProposer" } });
    expect((await studio(`/proposals/${draft.id}`, { session: ines })).body.denials).toMatchObject([{ id: SEED_STAFF.universityAuthor, reason: "sameAsProposer" }]);

    const seen = (await studio(`/proposals/${draft.id}`, { session: julian })).body;
    expect(seen.viewer).toMatchObject({ can_accept: true, can_reject: true });
    expect(seen.impact).toMatchObject({ learners_with_evidence: 23, completions_lost: 0 });
    // An Author sees the keys in the diff: the option that counts as right.
    expect(seen.reserved_material).toBe("included");
    expect(seen.diff.after[0].accepted.length).toBeGreaterThan(0);

    const accepted = await studio(`/proposals/${draft.id}/accept`, { session: julian, body: { change_note: "We now say that the light has two states." } });
    expect(accepted).toMatchObject({ status: 200, body: { status: "accepted", provenance: { version: "1.1.0", accepted_by: { id: SEED_STAFF.universityOtherAuthor, name: "Julián Ortega" }, delegation: null, change_note: "We now say that the light has two states." } } });
    // Accepting it again is refused as not (or no longer) waiting for acceptance, and that refusal is kept too.
    expect(await studio(`/proposals/${draft.id}/accept`, { session: julian, body: {} })).toMatchObject({ status: 403, body: { code: "acceptance_denied", reason: "notSubmitted" } });
    expect(core.store.acceptanceDenials(draft.id).map((d) => [d.actor, d.reason])).toEqual([
      [SEED_STAFF.universityAuthor, "sameAsProposer"],
      [SEED_STAFF.universityOtherAuthor, "notSubmitted"],
    ]);

    // Rosa (TenantAdmin) never receives a key, in any response.
    const rosa = await open(SEED_STAFF.universityAdmin, "TenantAdmin");
    seenByAdmins.push(
      (await studio("/proposals", { session: rosa })).body,
      (await studio(`/proposals/${draft.id}`, { session: rosa })).body,
      (await studio("/signals", { session: rosa })).body,
      (await studio(`/pieces/${UNIVERSITY}/${QUIZ}`, { session: rosa })).body,
      (await studio("/me", { session: rosa })).body,
    );
  });

  it("a rejection says why; only the proposer withdraws", SLOW, async () => {
    const ines = await open(SEED_STAFF.universityAuthor, "Author");
    const julian = await open(SEED_STAFF.universityOtherAuthor, "Author");
    const propose = (prompt: string) =>
      core.submitProposal({ session: ines, program: UNIVERSITY, unit: QUIZ, language: "en", cause: "improvement", rationale: "Clearer.", questions: [{ id: "q1", prompt }] });
    const first = propose("Which data type is a text like \"hello\"?");
    await studio(`/proposals/${first.id}/submit`, { session: ines, body: {} });
    expect(await studio(`/proposals/${first.id}/reject`, { session: julian, body: {} })).toMatchObject({ status: 400, body: { code: "invalid_note" } });
    expect(await studio(`/proposals/${first.id}/reject`, { session: julian, body: { note: "   " } })).toMatchObject({ status: 400, body: { code: "invalid_note" } });
    const rejected = await studio(`/proposals/${first.id}/reject`, { session: julian, body: { note: "We prefer to leave it as it is." } });
    expect(rejected).toMatchObject({ status: 200, body: { status: "rejected", decision_note: "We prefer to leave it as it is.", decided_by: { id: SEED_STAFF.universityOtherAuthor } } });

    const second = propose("Which data type stores a text?");
    expect(await studio(`/proposals/${second.id}/withdraw`, { session: julian, body: {} })).toMatchObject({ status: 403, body: { code: "not_the_proposer" } });
    expect(await studio(`/proposals/${second.id}/withdraw`, { session: ines, body: {} })).toMatchObject({ status: 200, body: { status: "withdrawn" } });
    expect(await studio(`/proposals/${second.id}/withdraw`, { session: ines, body: {} })).toMatchObject({ status: 409, body: { code: "proposal_already_decided" } });
    expect(await studio(`/proposals/prop_nope`, { session: ines })).toMatchObject({ status: 404, body: { code: "unknown_proposal" } });
  });

  it("whoever proposed it doesn't reject it either (four eyes on deciding); they withdraw it", SLOW, async () => {
    const ines = await open(SEED_STAFF.universityAuthor, "Author");
    const draft = core.submitProposal({ session: ines, program: UNIVERSITY, unit: QUIZ, language: "en", cause: "improvement", rationale: "Clearer.", questions: [{ id: "q2", prompt: "Which data type is 3.14?" }] });
    await studio(`/proposals/${draft.id}/submit`, { session: ines, body: {} });
    expect((await studio(`/proposals/${draft.id}`, { session: ines })).body.viewer).toMatchObject({ can_reject: false, can_withdraw: true, reasons: { reject: { code: "sameAsProposer" } } });
    expect(await studio(`/proposals/${draft.id}/reject`, { session: ines, body: { note: "Better not." } })).toMatchObject({ status: 403, body: { code: "permission_denied", reason: "sameAsProposer" } });
    expect(await studio(`/proposals/${draft.id}/withdraw`, { session: ines, body: {} })).toMatchObject({ status: 200, body: { status: "withdrawn" } });
  });

  it("a role without viewReservedMaterial never received a key", () => {
    expect(seenByAdmins.length).toBeGreaterThanOrEqual(8);
    expect(seenByAdmins.flatMap((b) => reservedMaterial(b))).toEqual([]);
  });
});

describe("edge paths: a piece that moved, a session that ends, a feed that closes, another academy", () => {
  it("when the reviewer agent can't accept it, the queue says a person accepts it, and accepting a stale one is a conflict", SLOW, async () => {
    const camila = await open(SEED_STAFF.fourGeeksAuthor, "Author");
    const tomas = await open(SEED_STAFF.fourGeeksAdmin, "TenantAdmin");
    const propose = (id: string, prompt: string) =>
      core.submitProposal({ session: camila, program: PROGRAM, unit: QUIZ, language: "en", cause: "improvement", suggested_class: "clarification", rationale: "Clearer.", questions: [{ id, prompt }], agent: "creator-agent" });
    const first = propose("q1", "Which data type is a text like \"hello\" in quotes?");
    const second = propose("q2", "Which data type is a number with decimals, like 3.14?");
    expect((await studio(`/proposals/${second.id}`, { session: camila })).body.acceptance_route).toMatchObject({ kind: "delegation" });

    expect((await studio(`/proposals/${first.id}/submit`, { session: camila, body: {} })).body).toMatchObject({ route: "accepted" });
    // The piece moved: the agent's attempt fails while it is sent, and nobody would retry it.
    const sent = await studio(`/proposals/${second.id}/submit`, { session: camila, body: {} });
    expect(sent.body).toMatchObject({ route: "person", error: "stale_proposal", proposal: { status: "submitted" } });
    expect(sent.body.proposal.acceptance_route).toMatchObject({ kind: "person", delegation_not_applied: { name: CLARIFICATIONS_DELEGATION, reason: null } });
    expect(await studio(`/proposals/${second.id}/accept`, { session: tomas, body: {} })).toMatchObject({ status: 409, body: { code: "stale_proposal" } });
  });

  it("an expired staff session is refused on every route and on the feed, and an open feed ends with it", async () => {
    const expire = (token: string) => core.store.db.prepare("UPDATE staff_sessions SET expires_at = ? WHERE token = ?").run("2000-01-01T00:00:00.000Z", token);
    const old = await open(SEED_STAFF.fourGeeksAuthor, "Author");
    const live = await listen(`${base}/api/studio/events?session=${old}`);
    expect(live.status).toBe(200);
    expire(old);
    expect(await studio("/proposals", { session: old })).toMatchObject({ status: 401, body: { code: "expired_session_token" } });
    expect((await listen(`${base}/api/studio/events?session=${old}`)).status).toBe(401);
    // The next event of the tenant finds the session over: the stream ends instead of forwarding it.
    await settle();
    const heard = live.events.length;
    await open(SEED_STAFF.fourGeeksAdmin, "TenantAdmin");
    await settle();
    expect(live.ended()).toBe(true);
    expect(live.events.length).toBe(heard);
  });

  it("a closed feed leaves no listener behind", async () => {
    const before = [core.events.listenerCount("domain_event"), core.events.listenerCount("agent_action")];
    const camila = await open(SEED_STAFF.fourGeeksAuthor, "Author");
    const feeds = await Promise.all([1, 2, 3].map(() => listen(`${base}/api/studio/events?session=${camila}`)));
    await settle();
    expect(core.events.listenerCount("domain_event")).toBe(before[0] + 3);
    for (const f of feeds) f.close();
    await settle();
    expect([core.events.listenerCount("domain_event"), core.events.listenerCount("agent_action")]).toEqual(before);
  });

  it("a role given in another academy hears nothing of this academy's pieces", async () => {
    core.store.upsertAcademy({ id: "4geeks-online", tenant_id: "4geeks", name: "4Geeks Online" });
    core.store.upsertLearner({ id: "lucia", name: "Lucía Paz", goal: "", locale: "es", tenant_id: "4geeks", listed: false });
    core.store.assignRole({ user_id: "lucia", tenant_id: "4geeks", academy_id: "4geeks-online", role: "Author" });
    const lucia = await open("lucia", "Author");
    const camila = await open(SEED_STAFF.fourGeeksAuthor, "Author");
    const hers = await listen(`${base}/api/studio/events?session=${lucia}`);
    const ours = await listen(`${base}/api/studio/events?session=${camila}`);
    await settle();
    // Nothing of 4Geeks Academy's pieces was replayed to her: the earlier proposals, acceptances and versions.
    const replayed = hers.events.filter((e) => e.type === "domain_event").map((e) => e.data.type);
    expect(replayed.some((t) => t.startsWith("proposal_") || t === "version_published" || t === "acceptance_denied")).toBe(false);

    const draft = core.submitProposal({ session: camila, program: PROGRAM, unit: QUIZ, language: "en", cause: "improvement", rationale: "Clearer.", questions: [{ id: "q4", prompt: "¿Qué tipo de dato guarda verdadero o falso?" }] });
    await settle();
    hers.close();
    ours.close();
    expect(ours.events.some((e) => e.data.type === "proposal_drafted" && e.data.payload.proposal === draft.id)).toBe(true);
    expect(hers.events.some((e) => e.data.payload?.proposal === draft.id)).toBe(false);
    expect(hers.events.some((e) => e.data.type === "staff_session_created" && e.data.payload.user === SEED_STAFF.fourGeeksAuthor)).toBe(false);
    expect((await studio("/proposals", { session: lucia })).body.proposals).toEqual([]);
  });
});
