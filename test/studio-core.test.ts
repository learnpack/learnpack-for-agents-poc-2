import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterAll, describe, expect, it } from "vitest";
import type { LearningCore } from "../src/core/learning.js";
import type { SearchDoc } from "../src/domain/search.js";
import { allUnits, contentStamp } from "../src/domain/content.js";
import { RegistryContentSource } from "../src/registry/source.js";
import { SqliteSearchIndex } from "../src/store/search-index.js";
import { MIGRATIONS, Store } from "../src/store/store.js";
import { CLARIFICATIONS_DELEGATION, REVIEWER_AGENT, SEED_STAFF } from "../src/store/seed.js";
import { cleanGovernanceCores, governanceCore, UNIVERSITY } from "./governance-helpers.js";
import { PROGRAM } from "./helpers.js";

afterAll(cleanGovernanceCores);

const QUIZ = "tipos-de-datos";
const SLOW = { timeout: 180_000 };

function propose(core: LearningCore, session: string, program: string, prompt: string) {
  return core.submitProposal({
    session,
    program,
    unit: QUIZ,
    language: "en",
    cause: "improvement",
    suggested_class: "clarification",
    rationale: "The question doesn't say that the light has only two states.",
    questions: [{ id: "q3", prompt }],
    agent: "creator-agent",
  });
}

/** A search index that remembers every document it was given. */
class RecordingIndex extends SqliteSearchIndex {
  puts: SearchDoc[][] = [];
  override put(docs: SearchDoc[]): void {
    this.puts.push(docs);
    super.put(docs);
  }
}

describe("the studio's queue: who accepts, as sending it says", () => {
  it("in Universidad Demo another person accepts: the queue's acceptors are the event's, and the proposer can't accept", SLOW, async () => {
    const { core } = await governanceCore();
    const ines = core.createStaffSession(SEED_STAFF.universityAuthor, "Author");
    const julian = core.createStaffSession(SEED_STAFF.universityOtherAuthor, "Author");
    const draft = propose(core, ines, UNIVERSITY, "A light can only be on or off. Which data type stores that state?");

    const queued = core.proposalQueue(ines);
    expect(queued.map((p) => p.id)).toEqual([draft.id]);
    expect(queued[0]).toMatchObject({ status: "draft", submitted_at: null, acceptance_route: { kind: "person", class: "clarification", shadow: null } });
    expect(queued[0].viewer).toMatchObject({ can_submit: true, can_withdraw: true, can_accept: false, reason: "notSubmitted" });
    // A draft is Inés's work: Julián sees it neither in the queue nor by its id.
    expect(core.proposalQueue(julian).map((p) => p.id)).not.toContain(draft.id);
    expect(() => core.proposalDetail(julian, draft.id)).toThrow("Unknown proposal.");

    await core.submitForAcceptance(ines, draft.id);
    // Sent, he sees it; he didn't propose it, so he doesn't withdraw it.
    expect(core.proposalQueue(julian).map((p) => p.id)).toContain(draft.id);
    expect(core.proposalDetail(julian, draft.id).viewer).toMatchObject({ can_withdraw: false, reasons: { withdraw: { code: "not_the_proposer" } } });
    const ready = core.store.events(30).find((e) => e.type === "proposal_ready_for_acceptance" && e.payload.proposal === draft.id)!;
    const route = core.proposalDetail(ines, draft.id).acceptance_route!;
    expect(route.kind).toBe("person");
    expect(route.acceptors.map((a) => a.user)).toEqual(ready.payload.acceptors);
    expect(route.acceptors.map((a) => a.name)).toContain("Julián Ortega");
    expect(route.acceptors.map((a) => a.user)).not.toContain(SEED_STAFF.universityAuthor);
    expect(route.distinct_acceptor).toMatchObject({ value: true, trace: { point: "content.distinctAcceptor", layer: "default" }, origin: { point_label: "Someone else accepts (four eyes)" } });

    // Inés can't accept her own, nor reject it (four eyes on deciding; she withdraws it instead); Julián can. The
    // reason is the decision's, and nothing was stored for asking.
    expect(core.proposalDetail(ines, draft.id).viewer).toMatchObject({ can_accept: false, can_reject: false, can_withdraw: true, reason: "sameAsProposer", reasons: { accept: { code: "sameAsProposer" }, reject: { code: "sameAsProposer" } } });
    expect(() => core.rejectProposal(ines, draft.id, "Mejor no.")).toThrow(expect.objectContaining({ code: "permission_denied", details: { reason: "sameAsProposer" } }));
    expect(core.proposalDetail(julian, draft.id).viewer).toMatchObject({ can_accept: true, can_reject: true, reason: null });
    expect(core.store.acceptanceDenials(draft.id)).toEqual([]);

    // 4Geeks never sees Universidad Demo's proposals.
    expect(core.proposalQueue(core.createStaffSession(SEED_STAFF.fourGeeksAuthor, "Author"))).toEqual([]);

    const rules = core.acceptanceRules(ines);
    expect(rules).toMatchObject({ tenant: { name: "Universidad Demo" }, distinct_acceptor: { value: true }, delegations: [], agent_accepts: [] });
  });

  it("in 4Geeks the reviewer agent accepts under 'Clarifications', and the content reloads only where the piece is shown", SLOW, async () => {
    const index = new RecordingIndex();
    const { core, repo, root } = await governanceCore({ searchIndex: index });
    const camila = core.createStaffSession(SEED_STAFF.fourGeeksAuthor, "Author");
    const admin = core.createStaffSession(SEED_STAFF.fourGeeksAdmin, "TenantAdmin");
    const draft = propose(core, camila, PROGRAM, "A light can only be on or off: two states. Which data type stores that state?");
    const delegation = core.store.delegations("4geeks").find((d) => d.name === CLARIFICATIONS_DELEGATION)!;

    const route = core.proposalDetail(camila, draft.id).acceptance_route!;
    expect(route).toMatchObject({ kind: "delegation", delegation: { id: delegation.id, name: CLARIFICATIONS_DELEGATION, mode: "active" }, agent: REVIEWER_AGENT("4geeks") });
    expect(core.acceptanceRules(camila)).toMatchObject({
      reviewer_agent: REVIEWER_AGENT("4geeks"),
      delegations: [{ name: CLARIFICATIONS_DELEGATION, mode: "active", classes: ["editorial", "clarification"] }],
      agent_accepts: [{ delegation: { id: delegation.id, name: CLARIFICATIONS_DELEGATION }, classes: ["editorial", "clarification"] }],
    });

    const university = core.program(UNIVERSITY);
    const universityQuiz = core.unit(UNIVERSITY, QUIZ);
    index.puts = [];
    const sent = await core.submitForAcceptance(camila, draft.id);
    expect(sent.route).toBe("accepted");
    const ready = core.store.events(30).find((e) => e.type === "proposal_ready_for_acceptance" && e.payload.proposal === draft.id)!;
    expect(ready.payload.acceptors).toEqual(route.acceptors.map((a) => a.user));

    const accepted = core.proposalDetail(admin, draft.id);
    expect(accepted).toMatchObject({
      status: "accepted",
      acceptance_route: null,
      proposer: { user: "camila", actor_kind: "agent" },
      decided_by: { id: REVIEWER_AGENT("4geeks"), actor_kind: "agent", agent_role: "reviewer" },
      provenance: { version: "1.1.0", tag: expect.stringMatching(/\/1\.1$/), accepted_by: { id: REVIEWER_AGENT("4geeks"), actor_kind: "agent", agent_role: "reviewer" }, delegation: { id: delegation.id, name: CLARIFICATIONS_DELEGATION }, confirmed_class: "clarification" },
      impact: { learners_with_evidence: 41, completions_lost: 0 },
      viewer: { can_accept: false, can_submit: false, can_withdraw: false, reasons: { withdraw: { code: "not_the_proposer" } } },
    });
    expect(accepted.reserved_material).toBe("withheld");

    // Partial reload: the piece's program reads 1.1.0 at the new commit; the other program wasn't read again.
    expect(core.unit(PROGRAM, QUIZ).source).toMatchObject({ activity_version: "1.1.0", registry_rev: repo.rev() });
    expect(core.program(UNIVERSITY)).toBe(university);
    expect(core.unit(UNIVERSITY, QUIZ)).toBe(universityQuiz);
    // It keeps the commit it was read at (assumption), where its content is the same as at the new one:
    // evidence produced on it resolves to the same content_ref at either commit.
    expect(universityQuiz.source?.registry_rev).not.toBe(repo.rev());
    const fresh = await new RegistryContentSource(root).loadProgram(UNIVERSITY);
    expect(allUnits(fresh).map((u) => contentStamp(u).content_ref)).toEqual(allUnits(university).map((u) => contentStamp(u).content_ref));
    // Only the piece's documents were indexed again, and search finds each section once.
    const quiz = core.unit(PROGRAM, QUIZ);
    const reindexed = index.puts.flat();
    expect(reindexed.length).toBeGreaterThan(0);
    expect(reindexed.every((d) => d.package === quiz.ref.package && d.step === quiz.ref.step)).toBe(true);
    const results = core.search("ana", "tipos de datos", { limit: 50 });
    const keys = results.map((r) => `${r.program.slug}/${r.unit?.slug}#${r.section?.id ?? ""}#${r.note?.id ?? ""}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("migration v11", () => {
  it("adds the tenant to the agent action log; calls logged before keep none", () => {
    const dir = mkdtempSync(join(tmpdir(), "lp-migration-"));
    try {
      const path = join(dir, "v10.db");
      const db = new DatabaseSync(path);
      db.exec("CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)");
      for (const m of MIGRATIONS.filter((m) => m.version <= 10)) {
        db.exec(m.sql);
        db.prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)").run(m.version, "2026-10-01T00:00:00.000Z");
      }
      db.exec("INSERT INTO agent_actions (tool, learner_id, args, outcome, next_actions, duration_ms, created_at) VALUES ('get_progress', 'ana', '{}', 'ok', '[]', 3, '2026-10-01T00:00:00.000Z')");
      db.close();

      const store = new Store(path);
      expect(store.agentActions(1)[0]).toMatchObject({ tool: "get_progress", tenant_id: null });
      store.addAgentAction({ tool: "propose_change", learner_id: null, args: {}, outcome: "ok", next_actions: [], duration_ms: 5, tutor_kind: null, tutor: "creator_key", tenant_id: "4geeks" });
      expect(store.staffAgentActions("4geeks").map((a) => a.tool)).toEqual(["propose_change"]);
      expect(store.staffAgentActions("universidad-demo")).toEqual([]);
      store.db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    }
  });
});
