import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { afterEach, describe, expect, it } from "vitest";
import { readFileSync as readRaw, writeFileSync } from "node:fs";
import { ContentWriteError, type QuizEdit } from "../src/domain/content.js";
import type { ChangeClass } from "../src/domain/proposals.js";
import { RegistryPublisher } from "../src/registry/publish.js";
import { RegistryRepo } from "../src/registry/repo.js";
import { cleanFixtures, fixture } from "./registry-fixture.js";

const DATE = "2026-10-11T10:00:00Z";
const INES = { name: "Inés", email: "ines@universidad-demo.staff.learnpack.local" };
const JULIAN = { name: "Julián", email: "julian@universidad-demo.staff.learnpack.local" };
const QUIZ = "packages/demo/activities/quiz";

/** The fixture registry as a git repository with one commit, like the importer leaves it. */
function registry(): { root: string; repo: RegistryRepo; publisher: RegistryPublisher } {
  const root = fixture();
  const repo = new RegistryRepo(root);
  repo.init();
  repo.commitAll("[Import] fixture", { name: "LearnPack importer", email: "importer@learnpack.invalid" }, "2026-10-03T00:00:00Z");
  return { root, repo, publisher: new RegistryPublisher(root) };
}

const edit = (over: Partial<QuizEdit> = {}): QuizEdit => ({
  package: "demo",
  activity: "quiz",
  language: "es",
  questions: [{ id: "q1", prompt: "Elige la opción A (la primera)", options: ["A", "B"] }],
  keys: [],
  ...over,
});

const stage = (publisher: RegistryPublisher, id: string, e = edit()) => publisher.stage({ proposal: id, edit: e, author: INES, message: `[Proposal] ${id}`, date: DATE });
const publish = (publisher: RegistryPublisher, id: string, base: string, changeClass: ChangeClass = "clarification") =>
  publisher.publish({
    proposal: id,
    branch: `proposal/${id}`,
    base_rev: base,
    package: "demo",
    activity: "quiz",
    provenance: { origin: "generated", generated_by: "agent:creator for user:ines", reviewed_by: "user:julian" },
    change_class: changeClass,
    author: JULIAN,
    message: `[Accept] ${id}`,
    date: DATE,
  });
const read = (root: string, rel: string) => readFileSync(join(root, ...rel.split("/")), "utf-8");
/** A commit straight to main, by a person (not through a proposal). */
const commitToMain = (root: string, repo: RegistryRepo, rel: string, change: (text: string) => string) => {
  const file = join(root, ...rel.split("/"));
  writeFileSync(file, change(readRaw(file, "utf-8")));
  return repo.commitAll(`edit ${rel}`, { name: "Dev", email: "dev@example.com" }, DATE);
};

afterEach(cleanFixtures);

describe("RegistryPublisher", () => {
  it("keeps core.longpaths on in the registry's own git config", () => {
    const { repo } = registry();
    expect(repo.config("core.longpaths")).toBe("true");
  });

  it("stages a proposal on its own branch, signed by the proposer, without touching the published tree", () => {
    const { root, repo, publisher } = registry();
    const head = repo.rev();
    const before = read(root, `${QUIZ}/check.es.yaml`);
    const staged = stage(publisher, "p1");
    expect(staged).toMatchObject({ branch: "proposal/p1", base_rev: head });
    expect(repo.rev()).toBe(head);
    expect(read(root, `${QUIZ}/check.es.yaml`)).toBe(before);
    expect(repo.branches()).toContain("proposal/p1");
    expect(repo.show("proposal/p1", `${QUIZ}/check.es.yaml`)).toContain("Elige la opción A (la primera)");
    expect(repo.log("proposal/p1")[0]).toEqual({ email: INES.email, subject: "[Proposal] p1" });
  });

  it("publishes the next minor with its provenance, merged into main and tagged, by a non-importer author", async () => {
    const { root, repo, publisher } = registry();
    const staged = stage(publisher, "p1", edit({ keys: [{ id: "q1", accepted: [1, 2] }] }));
    const published = publish(publisher, "p1", staged.base_rev);
    expect(published).toMatchObject({ version: "1.1.0", content_ref: "demo@1.0.0/quiz@1.1.0", tag: "v/demo/quiz/1.1" });
    expect(repo.rev()).toBe(published.rev);
    expect(repo.tags()).toContain("v/demo/quiz/1.1");
    expect(repo.log()[0]).toEqual({ email: JULIAN.email, subject: "[Accept] p1" });
    expect(repo.authorEmails().some((e) => !e.endsWith("@learnpack.invalid"))).toBe(true);

    const activity = parse(read(root, `${QUIZ}/activity.yaml`));
    expect(activity).toMatchObject({ version: "1.1.0", provenance: { origin: "generated", generated_by: "agent:creator for user:ines", reviewed_by: "user:julian" } });
    expect(parse(read(root, `${QUIZ}/check.key.yaml`)).quiz.q1).toEqual({ correct: [1], also_accept: [2] });
    expect(read(root, `${QUIZ}/check.es.yaml`)).toContain("Elige la opción A (la primera)");
    // The package version (what programs pin) doesn't move.
    expect(parse(read(root, "packages/demo/package.yaml")).version).toBe("1.0.0");

    const program = await publisher.source().loadProgram("demo-program");
    const unit = program.modules[0].units.find((u) => u.slug === "quiz")!;
    expect(unit.source).toMatchObject({ activity_version: "1.1.0", registry_rev: published.rev });
    expect(unit.translations.es.quiz?.[0].prompt).toBe("Elige la opción A (la primera)");
  });

  it("refuses a proposal whose piece changed after it was made (stale_proposal), leaving main as it was", () => {
    const { root, repo, publisher } = registry();
    const first = stage(publisher, "p1");
    const second = stage(publisher, "p2", edit({ questions: [{ id: "q1", prompt: "Otra redacción", options: ["A", "B"] }] }));
    publish(publisher, "p1", first.base_rev);
    const head = repo.rev();
    const tree = read(root, `${QUIZ}/check.es.yaml`);
    expect(() => publish(publisher, "p2", second.base_rev)).toThrow(expect.objectContaining({ code: "stale_proposal" }));
    expect(repo.rev()).toBe(head);
    expect(read(root, `${QUIZ}/check.es.yaml`)).toBe(tree);
  });

  it("refuses a change that doesn't validate and keeps no branch for it", () => {
    const { repo, publisher } = registry();
    let error: unknown;
    try {
      stage(publisher, "bad", edit({ questions: [{ id: "q1", prompt: "Elige", options: ["A", "B", "C"] }] }));
    } catch (err) {
      error = err;
    }
    expect(error).toBeInstanceOf(ContentWriteError);
    expect(error).toMatchObject({ code: "invalid_change", details: { issues: [expect.stringContaining("translation_shape_mismatch")] } });
    expect(() => stage(publisher, "missing", edit({ questions: [{ id: "q9", prompt: "x", options: ["A", "B"] }] }))).toThrow(expect.objectContaining({ code: "invalid_change" }));
    expect(repo.branches()).toEqual(["main"]);
  });

  it("tags the version it replaces at the commit main was on, so evidence judged on it keeps an address", () => {
    const { repo, publisher } = registry();
    const head = repo.rev();
    const published = publish(publisher, "p1", stage(publisher, "p1").base_rev);
    expect(published).toMatchObject({ previous_rev: head, base_tag: "v/demo/quiz/1.0" });
    expect(repo.tags()).toEqual(["v/demo/quiz/1.0", "v/demo/quiz/1.1"]);
    expect(repo.show("v/demo/quiz/1.0", `${QUIZ}/activity.yaml`)).toContain("version: 1.0.0");
  });

  it("publishes when main moved on another piece since the proposal was made", () => {
    const { root, repo, publisher } = registry();
    const staged = stage(publisher, "p1");
    commitToMain(root, repo, "packages/demo/activities/intro/content.es.md", (t) => t.replace("Hola.", "Hola a todos."));
    const published = publish(publisher, "p1", staged.base_rev);
    expect(published.version).toBe("1.1.0");
    expect(read(root, "packages/demo/activities/intro/content.es.md")).toContain("Hola a todos.");
    expect(read(root, `${QUIZ}/check.es.yaml`)).toContain("Elige la opción A (la primera)");
    expect(repo.status()).toBe("");
  });

  it("puts main, the index and the working tree back when the accepted change doesn't validate", () => {
    const { root, repo, publisher } = registry();
    const staged = stage(publisher, "p1");
    // Main moves on another piece, in a way that breaks validation: the merged result doesn't validate.
    const head = commitToMain(root, repo, "packages/demo/activities/intro/activity.yaml", (t) => t.replace(/^minutes: .*$/m, "minutes: many"));
    const activity = read(root, `${QUIZ}/activity.yaml`);
    expect(() => publish(publisher, "p1", staged.base_rev)).toThrow(expect.objectContaining({ code: "invalid_change" }));
    expect(repo.rev()).toBe(head);
    expect(repo.status()).toBe("");
    expect(read(root, `${QUIZ}/activity.yaml`)).toBe(activity);
    expect(repo.tags()).toEqual([]);
  });

  it("refuses a requirement_change (a major) and a version already tagged, before main moves", () => {
    const { repo, publisher } = registry();
    const head = repo.rev();
    const staged = stage(publisher, "p1");
    expect(() => publish(publisher, "p1", staged.base_rev, "requirement_change")).toThrow(expect.objectContaining({ code: "major_not_supported" }));
    repo.tag("v/demo/quiz/1.1");
    expect(() => publish(publisher, "p1", staged.base_rev)).toThrow(expect.objectContaining({ code: "stale_proposal" }));
    expect(repo.rev()).toBe(head);
    expect(repo.status()).toBe("");
  });

  it("refuses a proposal whose base or branch is gone (stale_proposal), not with a raw git error", () => {
    const { repo, publisher } = registry();
    const staged = stage(publisher, "p1");
    expect(() => publish(publisher, "p1", "0".repeat(40))).toThrow(expect.objectContaining({ code: "stale_proposal" }));
    repo.deleteBranch(staged.branch);
    expect(() => publish(publisher, "p1", staged.base_rev)).toThrow(expect.objectContaining({ code: "stale_proposal" }));
    expect(repo.status()).toBe("");
  });

  it("unpublishes a version just published: main and the tags as they were", () => {
    const { repo, publisher } = registry();
    const head = repo.rev();
    const published = publish(publisher, "p1", stage(publisher, "p1").base_rev);
    publisher.unpublish(published);
    expect(repo.rev()).toBe(head);
    expect(repo.tags()).toEqual([]);
    expect(repo.status()).toBe("");
  });

  it("never deletes a branch it didn't make when staging fails", () => {
    const { repo, publisher } = registry();
    const first = stage(publisher, "p1");
    expect(() => stage(publisher, "p1")).toThrow();
    expect(repo.branches()).toContain("proposal/p1");
    expect(repo.show("proposal/p1", `${QUIZ}/check.es.yaml`)).toContain("Elige la opción A (la primera)");
    expect(first.branch).toBe("proposal/p1");
  });

  it("edits the package's own language in check.yaml, and the translation is then stale (a warning)", () => {
    const { publisher } = registry();
    const staged = stage(publisher, "en", edit({ language: "en", questions: [{ id: "q1", prompt: "Pick option A", options: ["A", "B"] }] }));
    expect(staged.warnings).toContain("translation_stale");
  });
});
