import type { AddressInfo } from "node:net";
import express from "express";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { HELP_CODE_MAX_CHARS, HELP_QUESTION_MAX_CHARS } from "../src/domain/assistance.js";
import { allUnits } from "../src/domain/content.js";
import { apiRouter } from "../src/http/api.js";
import { LearningCore as Core, type LearningCore } from "../src/core/learning.js";
import { seed } from "../src/store/seed.js";
import { Store } from "../src/store/store.js";
import { answerKeys, NOW, PROGRAM, testContent } from "./helpers.js";

type Body = Record<string, any>;

let core: LearningCore;
let base: string;
let close: () => void;
/** Every response body, to check at the end that no answer key ever left the server. */
const seen: unknown[] = [];

async function api(path: string, init?: { method?: string; body?: unknown; as?: string }): Promise<{ status: number; body: Body }> {
  const url = `${base}/api${path}${path.includes("?") ? "&" : "?"}as=${init?.as ?? "ana"}`;
  const res = await fetch(url, {
    method: init?.method ?? "GET",
    headers: { "content-type": "application/json" },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const body = (await res.json()) as Body;
  seen.push(body);
  return { status: res.status, body };
}


beforeAll(async () => {
  const content = testContent();
  core = new Core(new Store(":memory:"), content, () => NOW);
  const slugs = await content.listPrograms();
  await core.load(slugs);
  seed(core, slugs.map((s) => core.program(s)), NOW);
  const app = express();
  app.use(express.json());
  app.use("/api", apiRouter(core));
  const server = app.listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => server.close();
});

afterAll(() => close());

describe("REST adapter", () => {
  it("lists the demo learners with who they are, for the learner picker", async () => {
    const { body } = await api("/learners");
    expect(body.learners.find((l: Body) => l.id === "ana")).toMatchObject({ name: "Ana", goal: expect.stringContaining("logistics") });
  });

  it("lists the institutions, each with only its own learners, for the institution picker", async () => {
    const { body } = await api("/tenants");
    expect(body.tenants.map((t: Body) => t.id)).toEqual(["4geeks", "universidad-demo"]);
    const [fourGeeks, university] = body.tenants;
    expect(fourGeeks).toMatchObject({ name: "4Geeks" });
    expect(fourGeeks.learners.map((l: Body) => l.id).sort()).toEqual(["ana", "leo", "sofia"]);
    expect(university).toMatchObject({ name: "Universidad Demo", learners: [{ id: "valentina", name: "Valentina", goal: expect.any(String) }] });
  });

  it("shows each learner their own institution's programs, and nothing of the other's", async () => {
    const valentina = await api("/me", { as: "valentina" });
    expect(valentina.body.tenant).toEqual({ id: "universidad-demo", name: "Universidad Demo" });
    expect(valentina.body.primary).toMatchObject({ slug: "programacion-1" });
    expect((await api(`/programs/${PROGRAM}`, { as: "valentina" })).status).toBe(404);
    expect((await api("/programs/programacion-1")).body).toMatchObject({ code: "not_enrolled", reason: "noMembership" });
    const link = await api("/tutor-link", { method: "POST", as: "valentina", body: {} });
    expect(link.body.prompt).toContain("Universidad Demo");
  });

  it("answers 409 ambiguousDelivery for a program the learner studies in two Deliveries, and still answers their home", async () => {
    core.store.upsertDelivery({ id: "programacion-1-2026-2-b", tenant_id: "universidad-demo", academy_id: "facultad-ingenieria", root_program: "programacion-1", name: "Programming I · 2026-2 (B)" });
    core.store.recordMembership({ delivery_id: "programacion-1-2026-2-b", user_id: "valentina", type: "learner", status: "active", source: "roster_sync" });
    try {
      const res = await api("/programs/programacion-1", { as: "valentina" });
      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({ code: "ambiguous_delivery", reason: "ambiguousDelivery" });
      expect((await api("/me", { as: "valentina" })).status).toBe(200);
    } finally {
      core.store.recordMembership({ delivery_id: "programacion-1-2026-2-b", user_id: "valentina", type: "learner", status: "ended", source: "roster_sync" });
    }
  });

  it("answers 'what's next' across programs: primary first, then in progress, not started, finished", async () => {
    const { body } = await api("/me");
    expect(body.primary).toMatchObject({ slug: PROGRAM, kind: "bootcamp", cohort: { name: "Cohort 12" }, next: { action: "retry_check", unit: { slug: "tipos-de-datos" } } });
    expect(body.primary.last_activity).toMatchObject({ surface: "tutor", unit: { slug: "tipos-de-datos" } });
    expect(body.in_progress.map((p: Body) => p.slug).sort()).toEqual(["ai-engineering", "ai-fluency", "git-primeros-pasos"]);
    expect(body.not_started.map((p: Body) => p.slug).sort()).toEqual(["javascript-arrays", "javascript-funciones", "javascript-principiantes", "python-funciones", "python-listas", "python-principiantes"]);
    expect(body.completed).toMatchObject([{ slug: "aprender-con-tutor-ia", certificate: { issued_at: expect.any(String) } }]);
    expect(body.achievements.length).toBeGreaterThan(0);
  });

  it("shows the route with recommendations, never locks", async () => {
    const { body } = await api(`/programs/${PROGRAM}`);
    const python = body.modules.find((m: Body) => m.slug === "funciones-python");
    expect(python).toMatchObject({ status: "not_started", recommended_before: [{ slug: "guardar-informacion", title: "Storing information" }], achievement: { icon: "🐍", earned: false } });
  });

  it("opens a unit with its content, the check to show and the learner's own work", async () => {
    const { body } = await api(`/programs/${PROGRAM}/units/tipos-de-datos/open`, { method: "POST" });
    expect(body.unit).toMatchObject({ slug: "tipos-de-datos", kind: "quiz", content_language: "en" });
    // Each heading of the lesson has an id a search result or a note can point to.
    expect(body.unit.sections.length).toBeGreaterThan(1);
    expect(body.unit.sections[0]).toMatchObject({ id: expect.stringMatching(/^[a-z0-9-]+$/), level: 2 });
    expect(body.check.questions).toHaveLength(5);
    expect(body.work.attempts).toMatchObject([{ surface: "tutor", passed: false, score: "3/5" }]);
    expect(body.work.attempts[0].questions.filter((q: Body) => !q.correct).map((q: Body) => q.n)).toEqual([1, 3]);
    expect(core.snapshot("ana", PROGRAM).evidence.at(-1)).toMatchObject({ kind: "opened", source: "web" });
  });

  it("grades a check on the server, from the web, and moves the same progress the chat sees", async () => {
    const { body: start } = await api(`/programs/${PROGRAM}/units/tipos-de-datos/check`, { method: "POST" });
    const { body } = await api(`/checks/${start.attempt_id}`, { method: "POST", body: { answers: { 1: 2, 2: 3, 3: 2, 4: 2, 5: 3 } } });
    expect(body).toMatchObject({ result: "passed", score: "5/5", module_progress: { before: 60, after: 80 } });
    expect(body.new_achievements.map((a: Body) => a.slug)).toContain("perseverancia");
    expect(core.store.attemptResult(start.attempt_id)).toMatchObject({ result: "passed" });
    expect(core.snapshot("ana", PROGRAM).progress.modules[1].percent).toBe(80);
  });

  it("corrects an open answer in seconds, with feedback, and shows it as the learner's last attempt", async () => {
    const { body: start } = await api("/programs/git-primeros-pasos/units/explica-un-commit/check", { method: "POST" });
    const { body } = await api(`/checks/${start.attempt_id}`, { method: "POST", body: { answers: { 1: "A commit is uploading the code to the internet so that the team sees it." } } });
    expect(body).toMatchObject({ result: "failed", feedback: [{ n: 1, passed: false, feedback: expect.stringContaining("photo") }] });
    expect(body.score).toBeUndefined();
    const { body: unit } = await api("/programs/git-primeros-pasos/units/explica-un-commit");
    expect(unit.check.prompts[0]).toMatchObject({ n: 1, min_words: 8 });
    expect(unit.work.explanations.at(-1)).toMatchObject({ passed: false, answers: [{ text: expect.stringContaining("internet"), passed: false, feedback: expect.any(String) }] });
  });

  it("refuses another learner's attempt", async () => {
    const { body: start } = await api(`/programs/${PROGRAM}/units/variables/check`, { method: "POST", as: "leo" });
    const { status } = await api(`/checks/${start.attempt_id}`, { method: "POST", body: { answers: { 1: 1 } } });
    expect(status).toBe(404);
  });

  it("opens a web check on the version it showed, and refuses one shown on an older version without opening an attempt", async () => {
    const attempts = () => (core.store.db.prepare("SELECT COUNT(*) AS n FROM check_attempts").get() as { n: number }).n;
    const { body: quiz } = await api(`/programs/${PROGRAM}/units/tipos-de-datos`, { as: "sofia" });
    expect(quiz.check.content_ref).toMatch(/@1\.0\.0\/.+@1\.0\.0$/);
    const { body: open } = await api("/programs/git-primeros-pasos/units/explica-un-commit", { as: "sofia" });
    expect(open.check.content_ref).toEqual(expect.any(String));

    const before = attempts();
    const lastEvent = core.store.events(1)[0]?.id;
    const stale = await api(`/programs/${PROGRAM}/units/tipos-de-datos/check`, { method: "POST", as: "sofia", body: { content_ref: "old@0.9.0/quiz@0.9.0" } });
    expect(stale).toMatchObject({ status: 409, body: { code: "content_changed" } });
    expect(attempts()).toBe(before);
    expect(core.store.events(1)[0]?.id).toBe(lastEvent);

    // On the version it showed, it opens and grades as before; without one (an older page), too.
    const { body: start } = await api(`/programs/${PROGRAM}/units/tipos-de-datos/check`, { method: "POST", as: "sofia", body: { content_ref: quiz.check.content_ref } });
    const graded = await api(`/checks/${start.attempt_id}`, { method: "POST", as: "sofia", body: { answers: { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 } } });
    expect(graded).toMatchObject({ status: 200, body: { result: "failed" } });
    expect((await api(`/programs/${PROGRAM}/units/tipos-de-datos/check`, { method: "POST", as: "sofia" })).status).toBe(200);

    // An attempt is sent once: a resend is a conflict with a code, not a generic error.
    const again = await api(`/checks/${start.attempt_id}`, { method: "POST", as: "sofia", body: { answers: { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 } } });
    expect(again).toMatchObject({ status: 409, body: { code: "attempt_closed" } });
  });

  it("creates a chat link whose code resolves to the program and the unit", async () => {
    const { body } = await api("/tutor-link", { method: "POST", body: { program: "git-primeros-pasos", unit: "comprueba-git" } });
    expect(body.url).toContain("https://claude.ai/new?q=");
    expect(body.prompt).toContain(body.token);
    expect(core.resolveSession(body.token)).toMatchObject({ learner: { id: "ana" }, program_slug: "git-primeros-pasos", focus_unit: "comprueba-git" });
  });

  it("grants the tutor embedded in a lesson a session for that learner, program and unit, and nothing about its kind", async () => {
    const { status, body } = await api("/agent-grants", { method: "POST", as: "valentina", body: { program: "programacion-1", unit: "funcion-que-retorna", tutorKind: "tenant_tutor" } });
    expect(status).toBe(201);
    expect(Object.keys(body)).toEqual(["session"]);
    expect(core.resolveSession(body.session)).toMatchObject({ learner: { id: "valentina" }, program_slug: "programacion-1", focus_unit: "funcion-que-retorna", tenant: { id: "universidad-demo" } });
    expect((await api("/agent-grants", { method: "POST", body: { program: PROGRAM, unit: "no-such-unit" } })).status).toBe(404);
  });

  it("words the chat message after what the learner asked for in the lesson", async () => {
    const at = { program: PROGRAM, unit: "tipos-de-datos" };
    const review = await api("/tutor-link", { method: "POST", body: { ...at, intent: "review" } });
    expect(review.body.prompt).toMatch(/^Ask me questions to review «Different kinds of information»/);
    const example = await api("/tutor-link", { method: "POST", body: { ...at, intent: "example" } });
    expect(example.body.prompt).toMatch(/^I want an example of «Different kinds of information» with something from my own work/);
    const section = await api("/tutor-link", { method: "POST", body: { ...at, ask: "Common Data Types Explained" } });
    expect(section.body.prompt).toMatch(/^I want to understand «Common Data Types Explained»/);
    expect(core.resolveSession(section.body.token)).toMatchObject({ focus_unit: "tipos-de-datos" });
  });

  it("returns 404 with a code for what doesn't exist", async () => {
    expect((await api("/programs/nope")).status).toBe(404);
    expect((await api(`/programs/${PROGRAM}`, { as: "nadie" })).status).toBe(404);
  });

  it("lets the learner write, edit and delete notes, with where each one lives", async () => {
    const created = await api("/notes", { method: "POST", body: { program: PROGRAM, unit: "variables", section: "what-is-a-variable", text: "Una caja con nombre." } });
    expect(created).toMatchObject({ status: 201, body: { status: "saved", source: "web", where: { unit: { slug: "variables" }, section: { id: "what-is-a-variable" } } } });
    const id = created.body.id as string;

    expect((await api(`/notes/${id}`, { method: "PATCH", body: { text: "Una caja con nombre y un valor." } })).body.text).toBe("Una caja con nombre y un valor.");
    // Another learner's note is as unknown as a missing one.
    expect((await api(`/notes/${id}`, { method: "PATCH", body: { text: "x" }, as: "leo" })).status).toBe(404);
    expect((await api(`/notes/${id}`, { method: "DELETE", as: "leo" })).status).toBe(404);

    const lesson = await api(`/programs/${PROGRAM}/units/variables`);
    expect(lesson.body.notes).toContainEqual(expect.objectContaining({ id, section: { id: "what-is-a-variable", title: expect.any(String) } }));

    expect((await api(`/notes/${id}`, { method: "DELETE" })).status).toBe(200);
    expect((await api("/notes")).body.saved.map((n: Body) => n.id)).not.toContain(id);
  });

  it("shows the tutor's proposals in 4Geeks too, where the learner keeps or discards them", async () => {
    const proposal = core.addNote("ana", PROGRAM, { unit: "tipos-de-datos", text: "Contar es entero; medir es decimal." }, "tutor");
    const page = await api("/notes");
    expect(page.body.proposed).toEqual([expect.objectContaining({ id: proposal.id, source: "tutor", where: expect.objectContaining({ unit: { slug: "tipos-de-datos", title: "Different kinds of information" } }) })]);
    expect((await api(`/programs/${PROGRAM}/units/tipos-de-datos`)).body.proposed.map((n: Body) => n.id)).toEqual([proposal.id]);

    expect((await api(`/notes/${proposal.id}/decision`, { method: "POST", body: { decision: "keep" } })).status).toBe(400);
    expect((await api(`/notes/${proposal.id}/decision`, { method: "POST", body: { decision: "save" } })).body.status).toBe("saved");
    expect((await api("/notes")).body.proposed).toEqual([]);
  });

  it("searches what the learner can study and their notes, and hands a question to the tutor", async () => {
    const { body } = await api("/search?q=boolean");
    expect(body.results[0]).toMatchObject({ kind: "content", program: { slug: PROGRAM }, unit: { slug: "tipos-de-datos" } });
    expect((await api("/search?q=fizzbuzz", { as: "leo" })).body.results).toEqual([]);
    expect((await api("/search?q=shipment&kind=notes")).body.results.every((r: Body) => r.kind === "note")).toBe(true);
    expect((await api("/search?q=")).body.results).toEqual([]);

    const link = await api("/tutor-link", { method: "POST", body: { ask: "bucles infinitos" } });
    expect(link.body.prompt).toMatch(/^I want to understand «bucles infinitos»/);
  });

  it("serves a package's images by version, and nothing else", async () => {
    core.store.upsertLearner({ id: "zoe", name: "Zoe", goal: "", locale: "es" });
    core.store.enroll("zoe", "ai-engineering");
    const { body } = await api("/programs/ai-engineering/units/welcome-to-rag/open", { method: "POST", as: "zoe" });
    const src = String(body.unit.content).match(/\]\((\/api\/assets\/[^)]+)\)/)?.[1];
    expect(src).toMatch(/^\/api\/assets\/retrieval-augmented-generation-rag\/1\.0\.0\/[a-z0-9]+\.png$/);
    const image = await fetch(`${base}${src}`);
    expect(image.status).toBe(200);
    expect(image.headers.get("content-type")).toBe("image/png");
    expect(image.headers.get("cache-control")).toContain("immutable");
    for (const bad of [src!.replace("1.0.0", "2.0.0"), src!.replace(/[^/]+$/, "..%2F..%2Fpackage.yaml"), "/api/assets/retrieval-augmented-generation-rag/1.0.0/missing.png"]) {
      expect((await fetch(`${base}${bad}`)).status, bad).toBe(404);
    }
  });

  it("delivers a project, reports a practice and keeps the learner's company", async () => {
    const project = "/programs/ai-engineering/units/ai-eng-milestone-rag-knowledge-base";
    const before = await api(`${project}/open`, { method: "POST", as: "zoe" });
    expect(before.body.unit).toMatchObject({ kind: "project", project: { delivered: null, criteria: expect.arrayContaining([expect.objectContaining({ id: "c1" })]) } });
    expect(before.body.unit.variants).toMatchObject({ set: "ai-engineering-companies", chosen: null, options: expect.arrayContaining([{ key: "brasaland", title: "Brasaland" }]) });

    expect((await api("/programs/ai-engineering/choices/ai-engineering-companies", { method: "PUT", body: { option: "acme" }, as: "zoe" })).status).toBe(404);
    const chosen = await api("/programs/ai-engineering/choices/ai-engineering-companies", { method: "PUT", body: { option: "healthcore" }, as: "zoe" });
    expect(chosen.body.choices).toEqual({ "ai-engineering-companies": "healthcore" });
    expect((await api(`${project}`, { as: "zoe" })).body.unit.content).toContain("healthcore_knowledge");

    expect((await api(`${project}/deliver`, { method: "POST", body: { url: "not a link" }, as: "zoe" })).status).toBe(400);
    const delivered = await api(`${project}/deliver`, { method: "POST", body: { url: "https://github.com/zoe/rag" }, as: "zoe" });
    expect(delivered.body.unit.project.delivered).toMatchObject({ url: "https://github.com/zoe/rag", review: "pending" });
    expect(delivered.body.status.status).toBe("completed");

    const practice = allUnits(core.program("ai-engineering")).find((u) => u.kind === "practice")!;
    const done = await api(`/programs/ai-engineering/units/${practice.slug}/done`, { method: "POST", as: "zoe" });
    expect(done.body.status.status).toBe("completed");
    expect(done.body.unit.reported_at).toEqual(expect.any(String));
  });

  it("says on each unit what an AI may do there, and answers a help request like the chat does", async () => {
    const exam = "/programs/programacion-1/units/funcion-que-retorna";
    const unit = await api(exam, { as: "valentina" });
    expect(unit.body.ai_policy).toMatchObject({
      allowed: ["explain_concept"],
      allowed_text: "explain concepts",
      origin: { point_label: "AI policy", decided_by: "Faculty of Engineering", locked: true, scope: { piece_kind: "Final exam" } },
    });
    expect((await api(`${exam}/open`, { method: "POST", as: "valentina" })).body.ai_policy.allowed).toEqual(["explain_concept"]);

    const denied = await api(`${exam}/help`, { method: "POST", as: "valentina", body: { kind: "write_code", question: "¿Me la escribes?", tutorKind: "tenant_tutor" } });
    expect(denied).toMatchObject({ status: 200, body: { decision: "denied", reason: "notAllowedByPolicy", allowed: ["explain_concept"], trace: { layer: "kind" } } });
    expect(core.store.helpRequests("valentina")[0]).toMatchObject({ channel: "api", tutor_kind: "learner_agent", question: "¿Me la escribes?" });

    const ana = await api(`/programs/${PROGRAM}/units/funcion-que-retorna/help`, { method: "POST", body: { kind: "write_code" } });
    expect(ana.body).toMatchObject({ decision: "authorized", kind_label: "write code", origin: { decided_by: "4Geeks" } });
    expect((await api(`${exam}/help`, { method: "POST", body: { kind: "write_code" } })).body).toMatchObject({ code: "not_enrolled" });
    expect((await api(`${exam}/help`, { method: "POST", as: "valentina", body: { kind: "everything" } })).status).toBe(400);

    // The core caps what a request carries, whatever the adapter: nothing is recorded past the limits.
    const before = core.store.helpRequests("valentina").length;
    const tooLong = await api(`${exam}/help`, { method: "POST", as: "valentina", body: { kind: "explain_concept", code: "x".repeat(HELP_CODE_MAX_CHARS + 1) } });
    expect(tooLong).toMatchObject({ status: 400, body: { code: "invalid_help_request" } });
    expect((await api(`${exam}/help`, { method: "POST", as: "valentina", body: { kind: "explain_concept", question: "?".repeat(HELP_QUESTION_MAX_CHARS + 1) } })).status).toBe(400);
    expect(core.store.helpRequests("valentina")).toHaveLength(before);
  });

  it("never sends an answer key", () => {
    expect(seen.length).toBeGreaterThan(5);
    expect(seen.flatMap((b) => answerKeys(b))).toEqual([]);
  });
});
