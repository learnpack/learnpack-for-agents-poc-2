import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { afterAll, describe, expect, it } from "vitest";
import { LearningCore, type CoreError } from "../src/core/learning.js";
import { contentStamp } from "../src/domain/content.js";
import { RegistryPublisher } from "../src/registry/publish.js";
import { RegistryContentSource } from "../src/registry/source.js";
import { CLARIFICATIONS_DELEGATION, REVIEWER_AGENT, SEED_STAFF, seed, seedContentDemo } from "../src/store/seed.js";
import { cleanGovernanceCores, governanceCore, UNIVERSITY } from "./governance-helpers.js";
import { NOW, PROGRAM } from "./helpers.js";

afterAll(cleanGovernanceCores);

const QUIZ = "tipos-de-datos";
const ACTIVITY = "packages/introduction-to-programming-mastering-the-art-of-k/activities/different-kinds-of-information";
const COPY = "packages/universidad-demo-tipos-de-datos/activities/different-kinds-of-information";
const CLARIFIED = "A light can only be on or off: two states, yes or no. Which data type stores that state?";
const SLOW = { timeout: 180_000 };

/** Every learner of a tenant's Delivery of a program, with the units they have completed. */
function completions(core: LearningCore, delivery: string, program: string): Record<string, string[]> {
  return Object.fromEntries(
    core.store.learnersIn(delivery).map((l) => [
      l,
      core
        .snapshot(l, program)
        .progress.modules.flatMap((m) => m.units)
        .filter((u) => u.status === "completed")
        .map((u) => `${u.slug}@${u.completed_at}`),
    ]),
  );
}

const denial = (fn: () => unknown) => {
  try {
    fn();
  } catch (err) {
    return err as CoreError;
  }
  throw new Error("expected a CoreError");
};
const asyncDenial = async (fn: () => Promise<unknown>) => {
  try {
    await fn();
  } catch (err) {
    return err as CoreError;
  }
  throw new Error("expected a CoreError");
};

describe("moment 2 in 4Geeks: a clarification accepted by the reviewer agent under the delegation", () => {
  it("signals 41 learners and 68 % on question 3, proposes, sends, accepts under the delegation and publishes 1.1.0; no completion is withdrawn", SLOW, async () => {
    const { core, root, repo } = await governanceCore();
    const camila = core.createStaffSession(SEED_STAFF.fourGeeksAuthor, "Author");

    // The signal: Assessment raised it over 4Geeks' evidence only.
    const signals = core.contentSignals(camila);
    expect(signals).toHaveLength(1);
    expect(signals[0]).toMatchObject({
      piece: "introduction-to-programming-mastering-the-art-of-k/different-kinds-of-information",
      unit: { slug: QUIZ },
      current: true,
      question: { id: "q3", n: 3, language: "en", options: ["String", "Boolean", "Float"] },
      learners: 41,
      failed: 28,
      percent: 68,
    });
    expect(signals[0].wrong_options?.[0]).toMatchObject({ n: 1, text: "String" });
    expect(core.store.signals("4geeks")[0].policy_trace).toMatchObject({ point: "content.signalDataUse", layer: "default" });
    expect(JSON.stringify(signals)).not.toMatch(/c4g-|"ana"/);

    const before = completions(core, "4geeks:fundamentos-programacion", PROGRAM);
    expect(Object.keys(before)).toHaveLength(42); // the 39 of the cohort, Ana, Leo and Sofía
    const head = repo.rev();
    const tree = readFileSync(join(root, ACTIVITY, "check.yaml"), "utf-8");
    // Ana opens the quiz before the change is accepted: her attempt is on 1.0.0.
    const open = core.startCheck("ana", PROGRAM, QUIZ);
    // The web painted the same questions on 1.0.0 and hasn't opened its attempt yet.
    const shownOn = contentStamp(core.unit(PROGRAM, QUIZ)).content_ref;

    // The creator's agent proposes; it is a draft on its own branch, and nothing published changes.
    const draft = core.submitProposal({
      session: camila,
      program: PROGRAM,
      unit: QUIZ,
      language: "en",
      cause: "improvement",
      suggested_class: "clarification",
      rationale: "68% store the state as a string: the question doesn't say that the light has only two states.",
      questions: [{ id: "q3", prompt: CLARIFIED }],
      agent: "creator-agent",
    });
    expect(draft).toMatchObject({ status: "draft", computed_minimum_class: "editorial", suggested_class: "clarification", proposer: { user: "camila", actor_kind: "agent", agent: "creator-agent" } });
    expect(draft.diff.after).toEqual([{ id: "q3", prompt: CLARIFIED, options: ["String", "Boolean", "Float"], accepted: [2] }]);
    expect(repo.rev()).toBe(head);
    expect(readFileSync(join(root, ACTIVITY, "check.yaml"), "utf-8")).toBe(tree);
    expect(repo.branches()).toContain(draft.branch);

    // Sent for acceptance: the reviewer agent accepts it under "Clarifications".
    const sent = await core.submitForAcceptance(camila, draft.id);
    expect(sent.route).toBe("accepted");
    const delegation = core.store.delegations("4geeks").find((d) => d.name === CLARIFICATIONS_DELEGATION)!;
    expect(sent.proposal).toMatchObject({
      status: "accepted",
      confirmed_class: "clarification",
      impact: { learners_with_evidence: 41, completions_lost: 0, deliveries: [{ delivery: "4geeks:fundamentos-programacion", passes_that_would_fail: 0, fails_that_would_pass: 0 }] },
      acceptance: { accepted_by: REVIEWER_AGENT("4geeks"), actor_kind: "agent", delegation: delegation.id, confirmed_class: "clarification", tag: "v/introduction-to-programming-mastering-the-art-of-k/different-kinds-of-information/1.1" },
    });
    const acceptance = core.store.acceptanceOf(draft.id)!;
    expect(acceptance.trace).toMatchObject({ delegation: { id: delegation.id, mode: "active" }, agent_acceptance_blocked: { point: "content.agentAcceptanceBlocked", layer: "default" } });
    // The agent writes no ChangeNote (it is the acceptor's text for learners), and the rationale never becomes one.
    expect(acceptance.change_note).toBeNull();
    expect(sent.proposal.impact_trace).toMatchObject({ point: "assessment.impactMeasurement", value: true, layer: "default" });

    // A new commit and tag, with its provenance, by the agent (never an importer's address).
    expect(repo.rev()).not.toBe(head);
    expect(repo.tags()).toContain("v/introduction-to-programming-mastering-the-art-of-k/different-kinds-of-information/1.1");
    expect(repo.log()[0].email).toBe("content-reviewer@4geeks.agents.learnpack.local");
    const activity = parse(readFileSync(join(root, ACTIVITY, "activity.yaml"), "utf-8"));
    expect(activity).toMatchObject({
      version: "1.1.0",
      provenance: { origin: "generated", generated_by: "agent:creator-agent for user:camila", reviewed_by: `${REVIEWER_AGENT("4geeks")} under ${delegation.id}` },
    });

    // The version it replaced keeps its own tag.
    expect(repo.tags()).toContain("v/introduction-to-programming-mastering-the-art-of-k/different-kinds-of-information/1.0");

    // The core reads the new version; Universidad Demo's copy didn't move.
    const unit = core.unit(PROGRAM, QUIZ);
    expect(unit.source).toMatchObject({ activity_version: "1.1.0", registry_rev: repo.rev() });
    expect(unit.quiz[2].prompt).toBe(CLARIFIED);
    expect(core.unit(UNIVERSITY, QUIZ).quiz[2].prompt).not.toBe(CLARIFIED);
    expect(readFileSync(join(root, COPY, "check.yaml"), "utf-8")).not.toContain(CLARIFIED);

    // No completion is withdrawn (neutral default of assessment.completionWithdrawal: keep).
    expect(completions(core, "4geeks:fundamentos-programacion", PROGRAM)).toEqual(before);

    // The events, each with its tenant; the one for acceptors carries no diff, impact or key.
    const events = core.store.events(30).filter((e) => e.payload.tenant_id === "4geeks").map((e) => e.type);
    expect(events).toEqual(expect.arrayContaining(["proposal_drafted", "proposal_ready_for_acceptance", "proposal_accepted", "version_published"]));
    const ready = core.store.events(30).find((e) => e.type === "proposal_ready_for_acceptance")!;
    expect(ready.payload).toMatchObject({ tenant_id: "4geeks", proposal: draft.id, suggested_class: "clarification", computed_minimum_class: "editorial" });
    // Who must accept: never camila, who proposed it, while four eyes hold.
    expect(ready.payload.acceptors).toEqual(["4geeks-admin"]);
    const published = core.store.events(30).find((e) => e.type === "version_published")!;
    expect(published.payload.change).toEqual({ cause: "improvement", class: "clarification" });
    expect(Object.keys(ready.payload)).not.toEqual(expect.arrayContaining(["diff"]));
    expect(JSON.stringify(ready.payload)).not.toMatch(/"(diff|impact|accepted|before|after)"/);

    // Reloading replaced the content without adding a second place for each step.
    const hits = core.search("ana", "booleano", { program: PROGRAM }).filter((r) => r.unit?.slug === QUIZ);
    expect(new Set(hits.map((h) => `${h.unit?.slug}#${h.section?.id}`)).size).toBe(hits.length);

    // The attempt opened on 1.0.0 is never graded with 1.1.0: a new one is needed.
    expect(denial(() => core.submitCheck(open.attempt_id, { 1: 2, 2: 3, 3: 2, 4: 2, 5: 3 }, "mcp"))).toMatchObject({
      code: "content_changed",
      details: { opened_on: "introduction-to-programming-mastering-the-art-of-k@1.0.0/different-kinds-of-information@1.0.0" },
    });
    // Refused, the attempt is closed: a resend says so instead of grading.
    expect(denial(() => core.submitCheck(open.attempt_id, { 1: 2, 2: 3, 3: 2, 4: 2, 5: 3 }, "web"))).toMatchObject({ code: "attempt_closed" });
    // The web's questions were shown on 1.0.0: no attempt opens for them.
    const opened = (core.store.db.prepare("SELECT COUNT(*) AS n FROM check_attempts").get() as { n: number }).n;
    expect(denial(() => core.startCheck("ana", PROGRAM, QUIZ, undefined, shownOn))).toMatchObject({
      code: "content_changed",
      details: { shown: shownOn, current: "introduction-to-programming-mastering-the-art-of-k@1.0.0/different-kinds-of-information@1.1.0" },
    });
    expect((core.store.db.prepare("SELECT COUNT(*) AS n FROM check_attempts").get() as { n: number }).n).toBe(opened);

    // The old version's signal is still there, no longer current, and its text isn't the new one.
    expect(core.contentSignals(camila)).toEqual([expect.objectContaining({ current: false, question: expect.objectContaining({ id: "q3", prompt: null }) })]);

    // A new attempt is judged on the new version.
    const attempt = core.startCheck("ana", PROGRAM, QUIZ);
    const graded = core.submitCheck(attempt.attempt_id, { 1: 2, 2: 3, 3: 2, 4: 2, 5: 3 }, "mcp");
    expect(graded.snapshot.evidence.at(-1)).toMatchObject({ content_ref: "introduction-to-programming-mastering-the-art-of-k@1.0.0/different-kinds-of-information@1.1.0" });
  });

  it("with the delegation in shadow, only records that it would have accepted; a person decides", SLOW, async () => {
    const { core, repo } = await governanceCore();
    const admin = core.createStaffSession(SEED_STAFF.fourGeeksAdmin, "TenantAdmin");
    const delegation = core.store.delegations("4geeks")[0];
    core.setDelegationMode(admin, delegation.id, "shadow");
    const camila = core.createStaffSession(SEED_STAFF.fourGeeksAuthor, "Author");
    const head = repo.rev();
    const draft = core.submitProposal({ session: camila, program: PROGRAM, unit: QUIZ, language: "en", cause: "improvement", suggested_class: "clarification", rationale: "Clarify.", questions: [{ id: "q3", prompt: CLARIFIED }] });
    const sent = await core.submitForAcceptance(camila, draft.id);
    expect(sent.route).toBe("shadow");
    expect(sent.proposal).toMatchObject({ status: "submitted", proposer: { actor_kind: "user", agent: null }, shadow: { delegation: delegation.id, would_accept: true } });
    expect(repo.rev()).toBe(head);
    // A person decides: the admin (acceptProposal) rejects it, and nothing is published.
    expect(core.rejectProposal(admin, draft.id, "We prefer to rewrite the whole question.")).toMatchObject({ status: "rejected" });
    expect(core.store.events(1)[0]).toMatchObject({ type: "proposal_rejected", payload: { tenant_id: "4geeks", rejected_by: "4geeks-admin" } });
    expect(repo.rev()).toBe(head);

    // Another number of options changes what is required (a major): the POC refuses it as it is proposed.
    expect(
      denial(() =>
        core.submitProposal({ session: camila, program: PROGRAM, unit: QUIZ, language: "en", cause: "improvement", rationale: "x", questions: [{ id: "q3", options: ["String", "Boolean", "Float", "Integer"] }] }),
      ),
    ).toMatchObject({ code: "major_not_supported", details: { computed_minimum_class: "requirement_change" } });
    expect(
      denial(() =>
        core.submitProposal({ session: camila, program: PROGRAM, unit: QUIZ, language: "en", cause: "improvement", suggested_class: "requirement_change", rationale: "x", questions: [{ id: "q3", prompt: CLARIFIED }] }),
      ),
    ).toMatchObject({ code: "major_not_supported" });

    // A key that accepts less is never a clarification: the agent can't, a person (not the proposer) can.
    const stricter = core.submitProposal({ session: camila, program: PROGRAM, unit: QUIZ, language: "en", cause: "error", rationale: "'@' is a character.", questions: [{ id: "q5", accepted: [3] }] });
    expect(stricter.computed_minimum_class).toBe("unfavorable_correction");
    expect(stricter.diff.after[0].accepted).toEqual([3]);
    // While it is Camila's draft, the admin doesn't see it; once sent, without the keys: no viewReservedMaterial.
    expect(() => core.proposal(admin, stricter.id)).toThrow("Unknown proposal.");
    expect((await core.submitForAcceptance(camila, stricter.id)).route).toBe("person");
    expect(core.proposal(admin, stricter.id)).toMatchObject({ reserved_material: "withheld", diff: { after: [{ id: "q5", accepted: [] }] } });
    // Nobody confirms it as a requirement_change: that would be a major, published as a minor.
    expect(await asyncDenial(() => core.acceptProposal({ session: admin }, stricter.id, { confirmed_class: "requirement_change" }))).toMatchObject({ code: "major_not_supported" });
    expect(repo.rev()).toBe(head);
  });
});

describe("moment 2 in Universidad Demo: four eyes, no delegation", () => {
  it("the proposer can't accept, the reviewer agent can't, the other Author can; 4Geeks' piece doesn't move", SLOW, async () => {
    const { core, root, repo } = await governanceCore();
    const ines = core.createStaffSession(SEED_STAFF.universityAuthor, "Author");
    const julian = core.createStaffSession(SEED_STAFF.universityOtherAuthor, "Author");

    const signals = core.contentSignals(ines);
    expect(signals).toHaveLength(1);
    expect(signals[0]).toMatchObject({ piece: "universidad-demo-tipos-de-datos/different-kinds-of-information", learners: 23, failed: 14, percent: 61 });

    const before = completions(core, "programacion-1-2026-2", UNIVERSITY);
    const draft = core.submitProposal({
      session: ines,
      program: UNIVERSITY,
      unit: QUIZ,
      language: "en",
      cause: "improvement",
      suggested_class: "clarification",
      rationale: "Say that the light has two states.",
      questions: [{ id: "q3", prompt: CLARIFIED }],
      agent: "creator-agent",
    });
    const sent = await core.submitForAcceptance(ines, draft.id);
    expect(sent).toMatchObject({ route: "person", proposal: { status: "submitted", impact: { learners_with_evidence: 23, completions_lost: 0 } } });

    // The person behind the agent that proposed it can't accept it (content.distinctAcceptor, neutral: on).
    const self = await asyncDenial(() => core.acceptProposal({ session: ines }, draft.id));
    expect(self).toMatchObject({ code: "acceptance_denied", details: { reason: "sameAsProposer", trace: { distinct_acceptor: { point: "content.distinctAcceptor", value: true, layer: "default" } } } });
    // No delegation: the reviewer agent can't either.
    const grant = core.store.serviceGrants("universidad-demo").find((g) => g.holder === REVIEWER_AGENT("universidad-demo"))!;
    const agent = await asyncDenial(() => core.acceptProposal({ service_grant: grant.id, holder: grant.holder }, draft.id));
    expect(agent).toMatchObject({ code: "acceptance_denied", details: { reason: "noDelegation" } });
    // A ServiceGrant counts only from its holder.
    expect(await asyncDenial(() => core.acceptProposal({ service_grant: grant.id, holder: "agent:someone-else" }, draft.id))).toMatchObject({ code: "invalid_service_grant" });
    // Both refusals are decisions, kept with their trace.
    expect(core.store.acceptanceDenials(draft.id)).toEqual([
      expect.objectContaining({ actor: "ines", actor_kind: "user", reason: "sameAsProposer", trace: expect.objectContaining({ distinct_acceptor: expect.objectContaining({ value: true }) }) }),
      expect.objectContaining({ actor: REVIEWER_AGENT("universidad-demo"), actor_kind: "agent", reason: "noDelegation", service_grant_id: grant.id }),
    ]);
    expect(core.store.events(10).filter((e) => e.type === "acceptance_denied").map((e) => e.payload.reason)).toEqual(["noDelegation", "sameAsProposer"]);

    const accepted = await core.acceptProposal({ session: julian }, draft.id, { change_note: "We now say that the light has two states." });
    expect(accepted).toMatchObject({ status: "accepted", acceptance: { accepted_by: "julian", actor_kind: "user", delegation: null, change_note: "We now say that the light has two states." } });
    expect(repo.log()[0].email).toBe("julian@universidad-demo.staff.learnpack.local");
    expect(parse(readFileSync(join(root, COPY, "activity.yaml"), "utf-8"))).toMatchObject({
      version: "1.1.0",
      provenance: { origin: "generated", generated_by: "agent:creator-agent for user:ines", reviewed_by: "user:julian", derived_from: { package: "introduction-to-programming-mastering-the-art-of-k" } },
    });
    expect(core.unit(UNIVERSITY, QUIZ).quiz[2].prompt).toBe(CLARIFIED);
    expect(core.unit(PROGRAM, QUIZ).source?.activity_version).toBe("1.0.0");
    expect(core.unit(PROGRAM, QUIZ).quiz[2].prompt).not.toBe(CLARIFIED);
    expect(completions(core, "programacion-1-2026-2", UNIVERSITY)).toEqual(before);

    // Decided once.
    expect(await asyncDenial(() => core.acceptProposal({ session: julian }, draft.id))).toMatchObject({ code: "acceptance_denied", details: { reason: "notSubmitted" } });
  });
});

describe("governance boundaries", () => {
  it("keeps each scope's sessions, each tenant's pieces and each permission apart", SLOW, async () => {
    const { core } = await governanceCore();
    const camila = core.createStaffSession(SEED_STAFF.fourGeeksAuthor, "Author");
    const admin = core.createStaffSession(SEED_STAFF.fourGeeksAdmin, "TenantAdmin");
    const learner = core.createSessionToken("ana", PROGRAM);

    // A learner's token never opens the studio, and a staff one never opens a tutor (roleMismatch).
    expect(denial(() => core.resolveStaffSession(learner))).toMatchObject({ code: "role_mismatch", details: { reason: "roleMismatch" } });
    expect(denial(() => core.resolveSession(camila))).toMatchObject({ code: "role_mismatch", details: { reason: "roleMismatch" } });
    // A role the person doesn't have isn't a session.
    expect(denial(() => core.createStaffSession(SEED_STAFF.fourGeeksAuthor, "TenantAdmin"))).toMatchObject({ code: "role_mismatch" });
    expect(denial(() => core.createStaffSession("ana", "Author"))).toMatchObject({ code: "role_mismatch" });

    // Keys only for a role with viewReservedMaterial.
    expect(core.stagedPiece(camila, PROGRAM, QUIZ)).toMatchObject({
      reserved_material: "included",
      learner_language: "en",
      languages: ["en"],
      keys: expect.arrayContaining([{ id: "q3", n: 3, accepted: [2], fix_note: null }]),
      signals: [{ question: { id: "q3" }, percent: 68 }],
    });
    const forAdmin = core.stagedPiece(admin, PROGRAM, QUIZ);
    expect(forAdmin).toMatchObject({ reserved_material: "withheld", keys: null });
    expect(JSON.stringify(forAdmin)).not.toMatch(/"accepted"/);
    // Which options those who failed chose can give the key away: only with viewReservedMaterial too.
    expect(core.contentSignals(admin)).toEqual([expect.objectContaining({ learners: 41, failed: 28, wrong_options: null, reserved_material: "withheld" })]);
    expect(forAdmin.signals[0]).toMatchObject({ wrong_options: null, reserved_material: "withheld" });
    expect(core.contentSignals(camila)[0]).toMatchObject({ reserved_material: "included" });

    // Only the tenant's own programs, and never a piece another tenant also gives (copy it first). The seed
    // shares none; a Delivery of 4Geeks' program in the university, on a core of its own, stands for content that
    // entered with no copy.
    expect(denial(() => core.stagedPiece(camila, UNIVERSITY, QUIZ))).toMatchObject({ code: "unknown_program" });
    expect(denial(() => core.submitProposal({ session: camila, program: PROGRAM, unit: "bienvenida", language: "en", cause: "improvement", rationale: "x", questions: [] }))).not.toMatchObject({
      code: "piece_shared_across_tenants",
    });
    const mixed = (await governanceCore()).core;
    mixed.store.upsertDelivery({ id: "unidemo-fundamentos", tenant_id: "universidad-demo", academy_id: "facultad-ingenieria", root_program: PROGRAM, name: "Fundamentos (sin copiar)" });
    const shared = denial(() =>
      mixed.submitProposal({ session: mixed.createStaffSession(SEED_STAFF.fourGeeksAuthor, "Author"), program: PROGRAM, unit: "bienvenida", language: "en", cause: "improvement", rationale: "x", questions: [] }),
    );
    expect(shared).toMatchObject({ code: "piece_shared_across_tenants", details: { tenants: ["Universidad Demo"] } });
    expect(denial(() => core.submitProposal({ session: camila, program: PROGRAM, unit: QUIZ, language: "en", cause: "improvement", rationale: "x", questions: [{ id: "q3" }] }))).toMatchObject({
      code: "empty_change",
    });
    expect(denial(() => core.submitProposal({ session: camila, program: PROGRAM, unit: QUIZ, language: "fr", cause: "improvement", rationale: "x", questions: [{ id: "q3", prompt: "?" }] }))).toMatchObject({
      code: "unknown_language",
    });

    // Delegations: only a person with manageAcceptanceDelegations; a new one starts in shadow.
    expect(denial(() => core.createAcceptanceDelegation(camila, { name: "Todo", scope: { kind: "academy", id: "4geeks-academy" }, classes: ["requirement_change"] }))).toMatchObject({
      code: "permission_denied",
      details: { permission: "manageAcceptanceDelegations" },
    });
    const created = core.createAcceptanceDelegation(admin, { name: "Editorial", scope: { kind: "academy", id: "4geeks-academy" }, classes: ["editorial"] });
    expect(created).toMatchObject({ mode: "shadow", mode_trace: { point: "content.newDelegationMode", value: "shadow", layer: "default" } });
    expect(core.store.getDelegation(created.id)?.mode_trace).toMatchObject({ point: "content.newDelegationMode" });

    // Only the proposer sends or withdraws; another tenant's proposal doesn't exist for you.
    const draft = core.submitProposal({ session: camila, program: PROGRAM, unit: QUIZ, language: "en", cause: "improvement", rationale: "Clarify.", questions: [{ id: "q3", prompt: CLARIFIED }] });
    expect(await asyncDenial(() => core.submitForAcceptance(admin, draft.id))).toMatchObject({ code: "not_the_proposer" });
    const ines = core.createStaffSession(SEED_STAFF.universityAuthor, "Author");
    expect(denial(() => core.proposal(ines, draft.id))).toMatchObject({ code: "unknown_proposal" });
    expect(core.withdrawProposal(camila, draft.id).status).toBe("withdrawn");
    expect(core.store.events(1)[0]).toMatchObject({ type: "proposal_withdrawn", learner_id: null, payload: { tenant_id: "4geeks" } });

    // Neither cohort learners nor staff are in the web's picker.
    const listed = core.tenants().flatMap(({ learners }) => learners.map((l) => l.id));
    expect(listed.sort()).toEqual(["ana", "leo", "sofia", "valentina"]);
  });
});

describe("governance across academies, reboots and stale proposals", () => {
  it("an academy's role acts only on that academy's pieces and delegations (roleMismatch outside it)", SLOW, async () => {
    const { core } = await governanceCore();
    core.store.upsertAcademy({ id: "4geeks-online", tenant_id: "4geeks", name: "4Geeks Online" });
    core.store.upsertLearner({ id: "otra-author", name: "Otra Autora", goal: "", locale: "es", tenant_id: "4geeks", listed: false });
    core.store.assignRole({ user_id: "otra-author", tenant_id: "4geeks", academy_id: "4geeks-online", role: "Author" });
    core.store.upsertLearner({ id: "otro-admin", name: "Otro Admin", goal: "", locale: "es", tenant_id: "4geeks", listed: false });
    core.store.assignRole({ user_id: "otro-admin", tenant_id: "4geeks", academy_id: "4geeks-online", role: "AcademyAdmin" });
    const other = core.createStaffSession("otra-author", "Author");
    const otherAdmin = core.createStaffSession("otro-admin", "AcademyAdmin");
    const camila = core.createStaffSession(SEED_STAFF.fourGeeksAuthor, "Author");

    // The piece is 4geeks-academy's: reading it, proposing on it or accepting it is out of the other academy's scope.
    expect(denial(() => core.stagedPiece(other, PROGRAM, QUIZ))).toMatchObject({ code: "role_mismatch", details: { reason: "roleMismatch", academy: "4geeks-academy" } });
    expect(
      denial(() => core.submitProposal({ session: other, program: PROGRAM, unit: QUIZ, language: "en", cause: "improvement", rationale: "x", questions: [{ id: "q3", prompt: CLARIFIED }] })),
    ).toMatchObject({ code: "role_mismatch" });
    const draft = core.submitProposal({ session: camila, program: PROGRAM, unit: QUIZ, language: "en", cause: "error", rationale: "'@' is a character.", questions: [{ id: "q5", accepted: [3] }] });
    expect((await core.submitForAcceptance(camila, draft.id)).route).toBe("person");
    expect(await asyncDenial(() => core.acceptProposal({ session: other }, draft.id))).toMatchObject({ code: "role_mismatch" });
    expect(denial(() => core.rejectProposal(otherAdmin, draft.id, "No."))).toMatchObject({ code: "role_mismatch" });
    // Delegations too: only in the academy of the role.
    expect(denial(() => core.createAcceptanceDelegation(otherAdmin, { name: "Ajena", scope: { kind: "academy", id: "4geeks-academy" }, classes: ["editorial"] }))).toMatchObject({ code: "role_mismatch" });
    const own = core.createAcceptanceDelegation(otherAdmin, { name: "Propia", scope: { kind: "academy", id: "4geeks-online" }, classes: ["editorial"] });
    expect(own.mode).toBe("shadow");
    const fourGeeksDelegation = core.store.delegations("4geeks").find((d) => d.name === CLARIFICATIONS_DELEGATION)!;
    expect(denial(() => core.setDelegationMode(otherAdmin, fourGeeksDelegation.id, "paused"))).toMatchObject({ code: "role_mismatch" });
  });

  it("a second proposal on the same piece goes stale once the first is accepted, and the registry stays clean", SLOW, async () => {
    const { core, repo } = await governanceCore();
    const camila = core.createStaffSession(SEED_STAFF.fourGeeksAuthor, "Author");
    const first = core.submitProposal({ session: camila, program: PROGRAM, unit: QUIZ, language: "en", cause: "improvement", suggested_class: "clarification", rationale: "Clarify.", questions: [{ id: "q3", prompt: CLARIFIED }] });
    const second = core.submitProposal({ session: camila, program: PROGRAM, unit: QUIZ, language: "en", cause: "improvement", suggested_class: "clarification", rationale: "Another wording.", questions: [{ id: "q3", prompt: "On or off? Which data type?" }] });
    expect((await core.submitForAcceptance(camila, first.id)).route).toBe("accepted");
    const head = repo.rev();
    const sent = await core.submitForAcceptance(camila, second.id);
    expect(sent).toMatchObject({ route: "person", error: "stale_proposal", proposal: { status: "submitted" } });
    expect(repo.rev()).toBe(head);
    expect(repo.status()).toBe("");
    expect(core.unit(PROGRAM, QUIZ).quiz[2].prompt).toBe(CLARIFIED);
  });

  it("booting again over the same database and registry keeps the seed and the old version's signal, and announces nothing new", SLOW, async () => {
    const { core, root } = await governanceCore();
    const camila = core.createStaffSession(SEED_STAFF.fourGeeksAuthor, "Author");
    const raised = () => core.store.events(1000).filter((e) => e.type === "usage_signal_raised").length;
    const counts = (c: LearningCore) => ({
      grants: c.store.serviceGrants("4geeks").length + c.store.serviceGrants("universidad-demo").length,
      delegations: c.store.delegations("4geeks").length + c.store.delegations("universidad-demo").length,
      signals: c.store.signals("4geeks").map((s) => `${s.content_ref}:${s.question_id}:${s.learners}`),
      university: c.store.signals("universidad-demo").length,
    });

    // A boot before any acceptance changes nothing.
    const before = counts(core);
    const events = raised();
    const again = await rebootedCore(core, root);
    expect(counts(again)).toEqual(before);
    expect(raised()).toBe(events);

    // After an acceptance, a boot no longer knows 1.0.0's questions: its signal is unknown, not gone.
    const draft = core.submitProposal({ session: camila, program: PROGRAM, unit: QUIZ, language: "en", cause: "improvement", suggested_class: "clarification", rationale: "Clarify.", questions: [{ id: "q3", prompt: CLARIFIED }] });
    expect((await core.submitForAcceptance(camila, draft.id)).route).toBe("accepted");
    const accepted = counts(core);
    expect(accepted.signals).toEqual(["introduction-to-programming-mastering-the-art-of-k@1.0.0/different-kinds-of-information@1.0.0:q3:41"]);
    const afterAcceptance = raised();
    const rebooted = await rebootedCore(core, root);
    expect(counts(rebooted)).toEqual(accepted);
    expect(raised()).toBe(afterAcceptance);
  });
});

/** Another process over the same database and registry: what a restart does, with moment 2 seeded again. */
async function rebootedCore(core: LearningCore, root: string): Promise<LearningCore> {
  const fresh = new LearningCore(core.store, new RegistryContentSource(root), () => NOW);
  fresh.attachPublisher(new RegistryPublisher(root));
  await fresh.load([PROGRAM, UNIVERSITY]);
  const programs = [fresh.program(PROGRAM), fresh.program(UNIVERSITY)];
  seed(fresh, programs, NOW);
  seedContentDemo(fresh, programs, NOW);
  return fresh;
}

