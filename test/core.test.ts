import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, onTestFinished } from "vitest";
import { CoreError, LearningCore } from "../src/core/learning.js";
import { seed } from "../src/store/seed.js";
import { Store } from "../src/store/store.js";
import { NOW, PROGRAM, seededCore, testContent } from "./helpers.js";

describe("seeded demo learner", () => {
  it("starts where the demo script needs her: M2 at 60%, a failed quiz to retry and a review due", async () => {
    const core = await seededCore();
    const snap = core.snapshot("ana", PROGRAM);
    const m2 = snap.progress.modules[1];
    expect(m2).toMatchObject({ slug: "guardar-informacion", status: "in_progress", completed: 3, total: 5, percent: 60 });
    expect(snap.next[0]).toMatchObject({ action: "retry_check", priority: "required", unit: "tipos-de-datos" });
    expect(snap.next[0].reason).toContain("3/5");
    expect(snap.next[1]).toMatchObject({ action: "review", priority: "recommended" });
    expect(snap.achievements.map((a) => a.slug).sort()).toEqual(["con-tus-palabras", "pensamiento-algoritmico", "quiz-perfecto"]);
  });
});

describe("submitCheck", () => {
  it("grades on the server, moves the module bar and awards achievements from evidence", async () => {
    const core = await seededCore();

    const failed = core.submitCheck(core.startCheck("ana", PROGRAM, "tipos-de-datos").attempt_id, { 1: 1, 2: 3, 3: 2, 4: 1, 5: 3 }, "mcp");
    expect(failed.quiz).toMatchObject({ passed: false, wrong: [1, 4] });
    expect(failed.wrong_questions[0].prompt).toMatch(/apples/);
    expect(failed.module_after.percent).toBe(60);

    const passed = core.submitCheck(core.startCheck("ana", PROGRAM, "tipos-de-datos").attempt_id, { 1: 2, 2: 3, 3: 2, 4: 2, 5: 3 }, "mcp");
    expect(passed.quiz?.passed).toBe(true);
    expect(passed.module_after.percent).toBe(80);
    expect(passed.new_achievements.map((a) => a.slug)).toEqual(["perseverancia"]);
    const events = core.store.events(10).map((e) => e.type);
    expect(events).toEqual(expect.arrayContaining(["check_started", "check_graded", "achievement_earned"]));
  });

  it("rejects reusing a submitted attempt", async () => {
    const core = await seededCore();
    const { attempt_id } = core.startCheck("ana", PROGRAM, "variables");
    core.submitCheck(attempt_id, { 1: 2, 2: 1, 3: 3 }, "mcp");
    expect(() => core.submitCheck(attempt_id, { 1: 2, 2: 1, 3: 3 }, "mcp")).toThrowError(expect.objectContaining({ code: "attempt_closed" }));
  });

  it("corrects explanations on the server: one that misses the idea stays pending with a hint, one that has it completes", async () => {
    const core = await seededCore();
    const first = core.startCheck("ana", PROGRAM, "clasificar-por-tipo");
    expect(() => core.submitCheck(first.attempt_id, { 1: "no sé" }, "mcp")).toThrow(CoreError);
    const weak = core.submitCheck(first.attempt_id, { 1: "Es importante porque así todo queda más ordenado y prolijo en el programa." }, "mcp");
    expect(weak.explanation).toMatchObject({ passed: false, prompts: [{ n: 1, passed: false, feedback: expect.stringMatching(/number.*text/) }] });
    expect(weak.unit_after).toMatchObject({ status: "in_progress", failed_attempts: 1 });
    expect(core.store.evidence("ana", PROGRAM).at(-1)).toMatchObject({ kind: "explanation", passed: false, detail: { grader: "simulated" } });

    const second = core.startCheck("ana", PROGRAM, "clasificar-por-tipo");
    const good = core.submitCheck(second.attempt_id, { 1: "Porque así la computadora sabe qué puede hacer con cada dato: con números hace cuentas, con texto no, y evita errores." }, "mcp");
    expect(good.explanation?.passed).toBe(true);
    expect(good.unit_after.status).toBe("completed");
    expect(core.store.events(5).map((e) => e.type)).toContain("check_graded");
  });
});

describe("gates and sessions", () => {
  it("asks for a mentor to count a check as done without showing it, and records the request", async () => {
    const core = await seededCore();
    const decision = core.requestSkip("ana", PROGRAM, "tipos-de-datos", "Ya lo sé");
    expect(decision).toMatchObject({ allowed: false, code: "mentor_approval_required" });
    expect(core.store.events(1)[0].type).toBe("mentor_attention_requested");
  });

  it("lets a lesson be set aside, anywhere in the program", async () => {
    const core = await seededCore();
    expect(core.requestSkip("ana", PROGRAM, "bucles", "La veo después")).toMatchObject({ allowed: true });
  });

  it("opens any unit: missing prerequisites are a recommendation, not a lock", async () => {
    const core = await seededCore();
    const { snapshot } = core.openUnit("ana", PROGRAM, "hola-mundo", "web");
    const python = snapshot.progress.modules.find((m) => m.slug === "funciones-python");
    expect(python).toMatchObject({ status: "in_progress", recommended_before: ["guardar-informacion"] });
    expect(core.store.events(1)[0]).toMatchObject({ type: "unit_opened", payload: { unit: "hola-mundo", source: "web" } });
  });

  it("resolves the 4Geeks button token to the learner and the focus unit", async () => {
    const core = await seededCore();
    const token = core.createSessionToken("leo", PROGRAM, "variables");
    expect(core.resolveSession(token)).toMatchObject({ learner: { id: "leo" }, focus_unit: "variables", via: "token" });
    expect(core.resolveSession()).toMatchObject({ learner: { id: "ana" }, via: "demo_default" });
    expect(() => core.resolveSession("lp_nope")).toThrowError(expect.objectContaining({ code: "invalid_session_token" }));
  });

  it("survives a restart: a new process over the same database file sees the same progress", async () => {
    const dir = mkdtempSync(join(tmpdir(), "lp-"));
    onTestFinished(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
    const file = join(dir, "db.sqlite");
    const boot = async () => {
      const core = new LearningCore(new Store(file), testContent(), () => NOW);
      await core.load([PROGRAM]);
      seed(core, [core.program(PROGRAM)], NOW);
      return core;
    };
    const first = await boot();
    first.submitCheck(first.startCheck("ana", PROGRAM, "tipos-de-datos").attempt_id, { 1: 2, 2: 3, 3: 2, 4: 2, 5: 3 }, "mcp");
    first.store.db.close();

    const second = await boot();
    expect(second.snapshot("ana", PROGRAM).progress.modules[1].percent).toBe(80);
    second.store.db.close();
  });
});
