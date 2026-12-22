import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, describe, expect, it } from "vitest";
import { LearningCore } from "../src/core/learning.js";
import { ALLOWED_ASSISTANCE } from "../src/domain/assistance.js";
import { allUnits, findUnit } from "../src/domain/content.js";
import { PolicyRegistry, pieceId } from "../src/domain/policy.js";
import { learnerHome } from "../src/http/dto.js";
import { createMcpServer } from "../src/mcp/server.js";
import { seed } from "../src/store/seed.js";
import { MIGRATIONS, Store } from "../src/store/store.js";
import { NOW, PROGRAM, testContent } from "./helpers.js";

const UNIVERSITY_PROGRAM = "programacion-1";

/** Both institutions over the same content: 4Geeks' bootcamp and the university's program that reuses its pieces. */
async function twoTenantCore(): Promise<LearningCore> {
  const core = new LearningCore(new Store(":memory:"), testContent(), () => NOW);
  await core.load([PROGRAM, UNIVERSITY_PROGRAM]);
  seed(core, [core.program(PROGRAM), core.program(UNIVERSITY_PROGRAM)], NOW);
  return core;
}

/** Valentina also in a second group of the same program: a request about it has to name which. */
function secondGroup(core: LearningCore): void {
  core.store.upsertDelivery({ id: "programacion-1-2026-2-b", tenant_id: "universidad-demo", academy_id: "facultad-ingenieria", root_program: UNIVERSITY_PROGRAM, name: "Programming I · 2026-2 (B)" });
  core.store.recordMembership({ delivery_id: "programacion-1-2026-2-b", user_id: "valentina", type: "learner", status: "active", source: "roster_sync" });
}

/** An MCP client over the core, as a tutor would see it. */
async function tutorClient(core: LearningCore): Promise<(name: string, args?: Record<string, unknown>) => Promise<Record<string, any>>> {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await createMcpServer(core).connect(serverSide);
  const client = new Client({ name: "test", version: "0" });
  await client.connect(clientSide);
  return async (name, args = {}) => (await client.callTool({ name, arguments: args })).structuredContent as Record<string, any>;
}

const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true, maxRetries: 5 })));

describe("two institutions over the same content", () => {
  it("seeds Universidad Demo with its academy, its PieceKind, its Delivery and Valentina", async () => {
    const core = await twoTenantCore();
    expect(core.tenants().map(({ tenant, learners }) => [tenant.name, learners.map((l) => l.id)])).toEqual([
      ["4Geeks", ["ana", "leo", "sofia"]],
      ["Universidad Demo", ["valentina"]],
    ]);
    expect(core.store.academies("universidad-demo")).toEqual([{ id: "facultad-ingenieria", tenant_id: "universidad-demo", name: "Faculty of Engineering" }]);
    expect(core.store.pieceKinds("universidad-demo")).toEqual([{ tenant_id: "universidad-demo", key: "final-exam", name_es: "Examen final", name_en: "Final exam" }]);
    const snap = core.snapshot("valentina", UNIVERSITY_PROGRAM);
    expect(snap.delivery).toMatchObject({ id: "programacion-1-2026-2", tenant_id: "universidad-demo", academy_id: "facultad-ingenieria", name: "Programming I · 2026-2" });
    expect(snap.progress.percent).toBeGreaterThan(0);
    expect(snap.progress.percent).toBeLessThan(100);
  });

  it("gives the university its own copy of 4Geeks' exercise, inside a module of kind final-exam", async () => {
    const core = await twoTenantCore();
    const exam = core.program(UNIVERSITY_PROGRAM).modules.find((m) => m.kind === "final-exam")!;
    expect(exam.title).toBe("Final exam");
    const copy = exam.units[0];
    const original = findUnit(core.program(PROGRAM), copy.slug)!;
    // The same exercise, as another piece: same activity and statement, the university's package.
    expect(copy.source).toMatchObject({ package: "universidad-demo-funciones", activity: original.source!.activity, activity_kind: "exercise" });
    expect(pieceId(copy)).not.toBe(pieceId(original));
    expect(copy.body).toBe(original.body);
    expect(core.program(PROGRAM).modules.every((m) => m.kind === undefined)).toBe(true);
  });

  it("shares no piece between the two institutions: content lives within one tenant", async () => {
    const core = await twoTenantCore();
    const pieces = (program: string) => new Set(allUnits(core.program(program)).map((u) => pieceId(u)));
    const university = pieces(UNIVERSITY_PROGRAM);
    expect([...pieces(PROGRAM)].filter((p) => university.has(p))).toEqual([]);
    expect([...university].every((p) => p.startsWith("universidad-demo-"))).toBe(true);
  });

  it("opens each learner only their own institution's programs", async () => {
    const core = await twoTenantCore();
    expect(core.programsOf("valentina")).toEqual([UNIVERSITY_PROGRAM]);
    expect(core.programsOf("ana")).toEqual([PROGRAM]);
    expect(() => core.snapshot("valentina", PROGRAM)).toThrowError(expect.objectContaining({ code: "not_enrolled", details: { reason: "noMembership" } }));
    expect(() => core.snapshot("ana", UNIVERSITY_PROGRAM)).toThrowError(expect.objectContaining({ code: "not_enrolled" }));
    expect(() => core.openUnit("ana", UNIVERSITY_PROGRAM, "bienvenida", "web")).toThrowError(expect.objectContaining({ code: "not_enrolled" }));
    expect(() => core.createSessionToken("valentina", PROGRAM)).toThrowError(expect.objectContaining({ code: "not_enrolled" }));
  });

  it("resolves the Delivery before any write: nothing is recorded in another institution's program", async () => {
    const core = await twoTenantCore();
    const rows = () => core.store.db.prepare("SELECT (SELECT COUNT(*) FROM evidence) + (SELECT COUNT(*) FROM check_attempts) AS n").get();
    const before = rows();
    const notEnrolled = expect.objectContaining({ code: "not_enrolled" });
    expect(() => core.revealSolution("valentina", PROGRAM, "tipos-de-datos")).toThrowError(notEnrolled);
    expect(() => core.startCheck("valentina", PROGRAM, "tipos-de-datos")).toThrowError(notEnrolled);
    expect(() => core.recordIdeResult("valentina", PROGRAM, "funcion-que-retorna", true)).toThrowError(notEnrolled);
    expect(() => core.revealSolution("ana", UNIVERSITY_PROGRAM, "funcion-que-retorna")).toThrowError(notEnrolled);
    expect(() => core.startCheck("ana", UNIVERSITY_PROGRAM, "bienvenida")).toThrowError(notEnrolled);
    expect(() => core.recordIdeResult("ana", UNIVERSITY_PROGRAM, "funcion-que-retorna", true)).toThrowError(notEnrolled);
    expect(rows()).toEqual(before);
  });

  it("never lets a membership in another tenant's Delivery open anything", async () => {
    const core = await twoTenantCore();
    core.store.recordMembership({ delivery_id: "4geeks:fundamentos-programacion", user_id: "valentina", type: "learner", status: "active", source: "integration" });
    expect(core.programsOf("valentina")).toEqual([UNIVERSITY_PROGRAM]);
    expect(() => core.snapshot("valentina", PROGRAM)).toThrowError(expect.objectContaining({ code: "not_enrolled" }));
  });
});

describe("access by membership", () => {
  it("denies an inactive or ended membership, and a Delivery past its end or closed, with the reason", async () => {
    const core = await twoTenantCore();
    const report = (status: "active" | "inactive" | "ended") =>
      core.store.recordMembership({ delivery_id: "programacion-1-2026-2", user_id: "valentina", type: "learner", status, source: "roster_sync" });
    const reason = () => {
      try {
        core.snapshot("valentina", UNIVERSITY_PROGRAM);
        return null;
      } catch (err) {
        return { code: (err as { code: string }).code, reason: (err as { details: { reason: string } }).details.reason };
      }
    };
    report("inactive");
    expect(reason()).toEqual({ code: "not_enrolled", reason: "membershipInactive" });
    expect(core.programsOf("valentina")).toEqual([]);
    report("ended");
    expect(reason()).toEqual({ code: "not_enrolled", reason: "membershipEnded" });
    report("active");
    expect(reason()).toBeNull();

    const delivery = core.store.getDelivery("programacion-1-2026-2")!;
    core.store.upsertDelivery({ ...delivery, ends_at: "2026-09-30T00:00:00.000Z" });
    expect(reason()).toEqual({ code: "not_enrolled", reason: "outsideDeliveryDates" });
    expect(core.programsOf("valentina")).toEqual([]);
    core.store.upsertDelivery({ ...delivery, ends_at: null, closed_at: "2026-09-30T00:00:00.000Z" });
    expect(reason()).toEqual({ code: "not_enrolled", reason: "membershipEnded" });
    expect(core.programsOf("valentina")).toEqual([]);
  });

  it("rejects a request as ambiguous when the learner is in two active Deliveries of the program, unless it names one", async () => {
    const core = await twoTenantCore();
    core.store.upsertDelivery({ id: "programacion-1-2026-2-b", tenant_id: "universidad-demo", academy_id: "facultad-ingenieria", root_program: UNIVERSITY_PROGRAM, name: "Programming I · 2026-2 (B)" });
    core.store.recordMembership({ delivery_id: "programacion-1-2026-2-b", user_id: "valentina", type: "learner", status: "active", source: "roster_sync" });
    expect(() => core.snapshot("valentina", UNIVERSITY_PROGRAM)).toThrowError(
      expect.objectContaining({ code: "ambiguous_delivery", details: expect.objectContaining({ reason: "ambiguousDelivery", deliveries: expect.arrayContaining([expect.objectContaining({ id: "programacion-1-2026-2-b" })]) }) }),
    );
    expect(core.resolveDelivery("valentina", UNIVERSITY_PROGRAM, "programacion-1-2026-2-b").name).toBe("Programming I · 2026-2 (B)");
    // A staff membership is not a way in as a learner, and doesn't make the request ambiguous.
    core.store.recordMembership({ delivery_id: "programacion-1-2026-2-b", user_id: "valentina", type: "staff", role: "Instructor", status: "active", source: "roster_sync" });
    expect(core.resolveDelivery("valentina", UNIVERSITY_PROGRAM).id).toBe("programacion-1-2026-2");
  });

  it("keeps every view over all the learner's programs answering when one of them is ambiguous", async () => {
    const core = await twoTenantCore();
    secondGroup(core);
    expect(() => core.snapshot("valentina", UNIVERSITY_PROGRAM)).toThrowError(expect.objectContaining({ code: "ambiguous_delivery" }));
    expect(core.snapshotIfUnambiguous("valentina", UNIVERSITY_PROGRAM)).toBeNull();
    expect(core.primaryProgram("valentina")).toBe(UNIVERSITY_PROGRAM);
    expect(learnerHome(core, "valentina")).toMatchObject({ tenant: { id: "universidad-demo" }, primary: null, in_progress: [] });
    expect(core.search("valentina", "program").length).toBeGreaterThan(0);
  });
});

describe("sessions", () => {
  it("carry the tenant and the Delivery, and resolveSession returns them", async () => {
    const core = await twoTenantCore();
    const token = core.createSessionToken("valentina", UNIVERSITY_PROGRAM, "funcion-que-retorna");
    expect(core.store.getToken(token)).toMatchObject({ tenant_id: "universidad-demo", delivery_id: "programacion-1-2026-2" });
    expect(core.resolveSession(token)).toMatchObject({
      learner: { id: "valentina", tenant_id: "universidad-demo" },
      tenant: { id: "universidad-demo", name: "Universidad Demo" },
      delivery: { id: "programacion-1-2026-2" },
      program_slug: UNIVERSITY_PROGRAM,
      focus_unit: "funcion-que-retorna",
      via: "token",
    });
  });

  it("lets a token for one of two Deliveries of the program open a unit in it, in the core and in the chat", async () => {
    const core = await twoTenantCore();
    secondGroup(core);
    expect(() => core.createSessionToken("valentina", UNIVERSITY_PROGRAM)).toThrowError(expect.objectContaining({ code: "ambiguous_delivery" }));
    const token = core.createSessionToken("valentina", UNIVERSITY_PROGRAM, null, "programacion-1-2026-2-b");
    const ctx = core.resolveSession(token);
    expect(ctx.delivery.id).toBe("programacion-1-2026-2-b");
    expect(core.openUnit("valentina", UNIVERSITY_PROGRAM, "bienvenida", "mcp", ctx.delivery.id).snapshot.delivery.id).toBe("programacion-1-2026-2-b");

    const call = await tutorClient(core);
    const start = await call("start_learning_session", { session_token: token });
    expect(start).toMatchObject({ success: true, institution: { id: "universidad-demo", name: "Universidad Demo" }, program: { slug: UNIVERSITY_PROGRAM } });
    expect(await call("get_unit", { session: token, unit: "que-es-programar" })).toMatchObject({ success: true, unit: { slug: "que-es-programar" } });
  });

  it("denies a token whose Delivery ended or closed, even if the learner is in another Delivery of the program", async () => {
    const core = await twoTenantCore();
    const token = core.createSessionToken("valentina", UNIVERSITY_PROGRAM);
    secondGroup(core);
    const delivery = core.store.getDelivery("programacion-1-2026-2")!;
    core.store.upsertDelivery({ ...delivery, closed_at: "2026-09-30T00:00:00.000Z" });
    expect(() => core.resolveSession(token)).toThrowError(expect.objectContaining({ code: "not_enrolled", details: { reason: "membershipEnded" } }));
    core.store.upsertDelivery({ ...delivery, ends_at: "2026-09-30T00:00:00.000Z" });
    expect(() => core.resolveSession(token)).toThrowError(expect.objectContaining({ code: "not_enrolled", details: { reason: "outsideDeliveryDates" } }));
  });

  it("without a token, falls back to Ana in 4Geeks", async () => {
    const core = await twoTenantCore();
    expect(core.resolveSession()).toMatchObject({ learner: { id: "ana" }, tenant: { id: "4geeks", name: "4Geeks" }, delivery: { id: "4geeks:fundamentos-programacion" }, via: "demo_default" });
    const start = await (await tutorClient(core))("start_learning_session");
    expect(start).toMatchObject({ success: true, learner: { name: "Ana" }, institution: { id: "4geeks", name: "4Geeks" } });
  });

  it("resolves the Delivery again for a token issued before tenants", async () => {
    const core = await twoTenantCore();
    const token = core.createSessionToken("leo", PROGRAM);
    core.store.db.prepare("UPDATE session_tokens SET tenant_id = NULL, delivery_id = NULL WHERE token = ?").run(token);
    expect(core.resolveSession(token)).toMatchObject({ tenant: { id: "4geeks" }, delivery: { id: "4geeks:fundamentos-programacion" } });
  });
});

describe("migration v6", () => {
  it("turns each enrollment into an active learner membership in one 4Geeks Delivery per program, and keeps the old table", () => {
    const dir = mkdtempSync(join(tmpdir(), "lp-migration-"));
    dirs.push(dir);
    const path = join(dir, "old.db");
    const db = new DatabaseSync(path);
    db.exec("CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)");
    for (const m of MIGRATIONS.filter((m) => m.version < 6)) {
      db.exec(m.sql);
      db.prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)").run(m.version, NOW.toISOString());
    }
    db.exec(`
      INSERT INTO learners (id, name, goal, locale) VALUES ('ana', 'Ana', '', 'es'), ('leo', 'Leo', '', 'es');
      INSERT INTO enrollments (learner_id, program_slug, enrolled_at) VALUES
        ('ana', 'fundamentos-programacion', '2026-09-01T00:00:00.000Z'),
        ('ana', 'git-primeros-pasos', '2026-09-02T00:00:00.000Z'),
        ('leo', 'fundamentos-programacion', '2026-09-03T00:00:00.000Z');
    `);
    db.close();

    const store = new Store(path);
    expect(store.getLearner("ana")).toMatchObject({ tenant_id: "4geeks" });
    expect(store.tenants()).toEqual([{ id: "4geeks", name: "4Geeks" }]);
    expect(store.memberships("ana").map((m) => [m.delivery_id, m.type, m.status, m.recorded_at])).toEqual([
      ["4geeks:fundamentos-programacion", "learner", "active", "2026-09-01T00:00:00.000Z"],
      ["4geeks:git-primeros-pasos", "learner", "active", "2026-09-02T00:00:00.000Z"],
    ]);
    expect(store.memberships("leo")[0].delivery).toMatchObject({ id: "4geeks:fundamentos-programacion", tenant_id: "4geeks", academy_id: "4geeks-academy", root_program: "fundamentos-programacion" });
    expect(store.db.prepare("SELECT COUNT(*) AS n FROM enrollments").get()).toEqual({ n: 3 });
    store.db.close();
  });
});

describe("migration v7", () => {
  it("adds help_requests to a v6 database: its existing learners and Deliveries can ask, and the policy is seeded once", async () => {
    const dir = mkdtempSync(join(tmpdir(), "lp-migration-"));
    dirs.push(dir);
    const path = join(dir, "v6.db");
    const db = new DatabaseSync(path);
    db.exec("CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)");
    for (const m of MIGRATIONS.filter((m) => m.version < 7)) {
      db.exec(m.sql);
      db.prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)").run(m.version, NOW.toISOString());
    }
    db.exec(`
      INSERT INTO learners (id, name, goal, locale, tenant_id) VALUES ('leo', 'Leo', '', 'es', '4geeks');
      INSERT INTO deliveries (id, tenant_id, academy_id, root_program, name) VALUES ('4geeks:${PROGRAM}', '4geeks', '4geeks-academy', '${PROGRAM}', '${PROGRAM}');
      INSERT INTO memberships (delivery_id, user_id, type, role, status, source, recorded_at)
        VALUES ('4geeks:${PROGRAM}', 'leo', 'learner', NULL, 'active', 'integration', '2026-09-01T00:00:00.000Z');
    `);
    db.close();

    const core = new LearningCore(new Store(path), testContent(), () => NOW);
    await core.load([PROGRAM]);
    seed(core, [core.program(PROGRAM)], NOW);
    seed(core, [core.program(PROGRAM)], NOW);
    expect(core.store.db.prepare("SELECT version FROM schema_migrations WHERE version = 7").get()).toEqual({ version: 7 });
    expect(core.store.policySettings(ALLOWED_ASSISTANCE.name)).toHaveLength(2);

    const help = core.requestHelp({ learner: "leo", program: PROGRAM, unit: "funcion-que-retorna", kind: "write_code", channel: "mcp", tutorKind: "learner_agent" });
    expect(help).toMatchObject({ decision: "authorized", trace: { layer: "tenant" } });
    expect(core.store.helpRequests("leo")).toEqual([expect.objectContaining({ id: help.help_request, delivery_id: `4geeks:${PROGRAM}`, decision: "authorized" })]);
    core.store.db.close();
  });
});

describe("migrations v9 and v10", () => {
  it("keeps a v8 database's learners listed, and an upsert that leaves `listed` out never lists a hidden User again", () => {
    const dir = mkdtempSync(join(tmpdir(), "lp-migration-"));
    dirs.push(dir);
    const path = join(dir, "v8.db");
    const db = new DatabaseSync(path);
    db.exec("CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)");
    for (const m of MIGRATIONS.filter((m) => m.version < 9)) {
      db.exec(m.sql);
      db.prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)").run(m.version, NOW.toISOString());
    }
    db.exec("INSERT INTO learners (id, name, goal, locale, tenant_id) VALUES ('leo', 'Leo', '', 'es', '4geeks')");
    db.close();

    const store = new Store(path);
    expect(store.db.prepare("SELECT version FROM schema_migrations WHERE version IN (9, 10) ORDER BY version").all()).toEqual([{ version: 9 }, { version: 10 }]);
    expect(store.listAllLearners("4geeks").map((l) => l.id)).toEqual(["leo"]);

    // A staff User is hidden; a later upsert that doesn't say `listed` changes the name, never the listing.
    store.upsertLearner({ id: "camila", name: "Camila", goal: "", locale: "es", tenant_id: "4geeks", listed: false });
    store.upsertLearner({ id: "camila", name: "Camila Rojas", goal: "", locale: "es", tenant_id: "4geeks" });
    expect(store.getLearner("camila")).toMatchObject({ name: "Camila Rojas" });
    expect(store.listAllLearners("4geeks").map((l) => l.id)).toEqual(["leo"]);
    store.upsertLearner({ id: "camila", name: "Camila Rojas", goal: "", locale: "es", tenant_id: "4geeks", listed: true });
    expect(store.listAllLearners("4geeks").map((l) => l.id).sort()).toEqual(["camila", "leo"]);

    // v10: an acceptance's ChangeNote is the acceptor's own text, so it may be missing.
    const note = (store.db.prepare("PRAGMA table_info(content_acceptances)").all() as { name: string; notnull: number }[]).find((c) => c.name === "change_note");
    expect(note).toMatchObject({ notnull: 0 });
    store.db.close();
  });
});

describe("effective policy for a learning request", () => {
  const points = new PolicyRegistry();
  const help = points.declare<string[]>({
    name: "testing.allowedHelp",
    meaning: "Which kinds of help a tutor may give.",
    default: ["explain"],
    layers: ["tenant", "academy", "kind", "piece"],
    lockable: true,
    deliveryAdjustable: true,
  });

  it("builds the chain from the Delivery down to the piece: root kind, module kind, activity kind; the activity's id", async () => {
    const core = await twoTenantCore();
    const unit = core.unit(UNIVERSITY_PROGRAM, "funcion-que-retorna");
    expect(core.policyChain({ learner: "valentina", program: UNIVERSITY_PROGRAM, unit: "funcion-que-retorna" })).toEqual({
      tenant: "universidad-demo",
      academy: "facultad-ingenieria",
      kinds: ["course", "final-exam", "exercise"],
      piece: `${unit.source!.package}/${unit.source!.activity}`,
      delivery: "programacion-1-2026-2",
    });
    const original = core.unit(PROGRAM, "funcion-que-retorna");
    expect(core.policyChain({ learner: "ana", program: PROGRAM, unit: "funcion-que-retorna" })).toMatchObject({ tenant: "4geeks", kinds: ["bootcamp", "exercise"], piece: `${original.source!.package}/${original.source!.activity}` });
  });

  it("gives the same piece a different value in each institution, with the trace of the lock that decided", async () => {
    const core = await twoTenantCore();
    core.setPolicy(help, { layer: "tenant", scope: { kind: "tenant", id: "4geeks" }, value: ["explain", "write_code"], set_by: "4geeks-admin" });
    core.setPolicy(help, { layer: "kind", scope: { kind: "academy", id: "facultad-ingenieria", pieceKind: "final-exam" }, value: ["explain"], locked: true, set_by: "decano" });
    // The professor's value for her group can't override the faculty's lock.
    core.setPolicy(help, { layer: "delivery", scope: { kind: "delivery", id: "programacion-1-2026-2" }, value: ["explain", "write_code"], set_by: "prof" });

    const fourGeeks = core.effectivePolicy(help, { learner: "ana", program: PROGRAM, unit: "funcion-que-retorna" });
    const university = core.effectivePolicy(help, { learner: "valentina", program: UNIVERSITY_PROGRAM, unit: "funcion-que-retorna" });
    expect(fourGeeks.trace).toMatchObject({ value: ["explain", "write_code"], layer: "tenant", set_by: "4geeks-admin", lock: null });
    expect(university.trace).toMatchObject({ value: ["explain"], layer: "kind", set_by: "decano", lock: { layer: "kind", scope: { pieceKind: "final-exam" } } });
    // Outside the final exam, the professor's value holds.
    expect(core.effectivePolicy(help, { learner: "valentina", program: UNIVERSITY_PROGRAM, unit: "bienvenida" }).trace).toMatchObject({ value: ["explain", "write_code"], layer: "delivery" });
    expect(core.store.events(5).map((e) => e.type)).toEqual(expect.arrayContaining(["policy_point_locked", "policy_value_set"]));
  });

  it("keeps a value one institution sets on a shared piece out of the other institution's requests", async () => {
    const core = await twoTenantCore();
    const piece = core.policyChain({ learner: "valentina", program: UNIVERSITY_PROGRAM, unit: "funcion-que-retorna" }).piece!;
    core.setPolicy(help, { layer: "piece", scope: { kind: "piece", id: piece, tenant: "universidad-demo" }, value: ["hint"], locked: true, set_by: "prof" });
    expect(core.effectivePolicy(help, { learner: "valentina", program: UNIVERSITY_PROGRAM, unit: "funcion-que-retorna" }).trace).toMatchObject({ value: ["hint"], layer: "piece", set_by: "prof" });
    expect(core.effectivePolicy(help, { learner: "ana", program: PROGRAM, unit: "funcion-que-retorna" }).trace).toMatchObject({ value: ["explain"], layer: "default", lock: null });
    expect(() => core.setPolicy(help, { layer: "piece", scope: { kind: "piece", id: piece }, value: ["hint"], set_by: "prof" })).toThrowError(expect.objectContaining({ code: "invalid_policy_setting" }));
  });

  it("refuses to set a value where the point can't have one, and an unknown point by name", async () => {
    const core = await twoTenantCore();
    expect(() => core.setPolicy({ ...help, lockable: false }, { layer: "tenant", scope: { kind: "tenant", id: "4geeks" }, value: [], locked: true, set_by: "x" })).toThrowError(
      expect.objectContaining({ code: "invalid_policy_setting" }),
    );
    expect(() => core.effectivePolicy("testing.nothing", { learner: "ana", program: PROGRAM })).toThrowError(expect.objectContaining({ code: "unknown_policy_point" }));
  });
});
