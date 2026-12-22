import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, onTestFinished } from "vitest";
import { LearningCore } from "../src/core/learning.js";
import { displayQuiz, FileContentSource } from "../src/domain/content.js";
import { parseStep } from "../src/domain/markdown.js";
import { seed } from "../src/store/seed.js";
import { Store } from "../src/store/store.js";
import { NOW, PROGRAM, testContent } from "./helpers.js";

/** A core with every program in content/programs, as the server boots. */
async function fullCore(): Promise<LearningCore> {
  const content = testContent();
  const core = new LearningCore(new Store(":memory:"), content, () => NOW);
  const slugs = await content.listPrograms();
  await core.load(slugs);
  seed(core, slugs.map((s) => core.program(s)), NOW);
  return core;
}

describe("several programs per learner", () => {
  it("loads every program file and enrolls each learner only where the seed says", async () => {
    const core = await fullCore();
    expect(core.programsOf("ana").sort()).toEqual([
      "ai-engineering",
      "ai-fluency",
      "aprender-con-tutor-ia",
      "fundamentos-programacion",
      "git-primeros-pasos",
      "javascript-arrays",
      "javascript-funciones",
      "javascript-principiantes",
      "python-funciones",
      "python-listas",
      "python-principiantes",
    ]);
    expect(core.programsOf("leo")).toEqual([PROGRAM]);
    expect(core.program(PROGRAM)).toMatchObject({ kind: "bootcamp", cohort: { name: "Cohort 12" } });
  });

  it("gives Ana a finished course, one in progress and one not started", async () => {
    const core = await fullCore();
    const pct = (slug: string) => core.snapshot("ana", slug).progress.percent;
    expect(pct("aprender-con-tutor-ia")).toBe(100);
    expect(pct("git-primeros-pasos")).toBeGreaterThan(0);
    expect(pct("git-primeros-pasos")).toBeLessThan(100);
    expect(pct("python-funciones")).toBe(0);
  });

  it("starts from the unfinished program with a cohort, else the one touched last", async () => {
    const core = await fullCore();
    expect(core.primaryProgram("ana")).toBe(PROGRAM);
    expect(core.primaryProgram("leo")).toBe(PROGRAM);
    expect(core.resolveSession()).toMatchObject({ learner: { id: "ana" }, program_slug: PROGRAM, via: "demo_default" });
  });

  it("is idempotent per program: booting again seeds nothing new", async () => {
    const core = await fullCore();
    const again = seed(core, (await testContent().listPrograms()).map((s) => core.program(s)), NOW);
    expect(again).toEqual([]);
  });
});

describe("learning-behaviour achievements", () => {
  it("rewards coming back to a finished unit a day later", async () => {
    const core = await fullCore();
    const earned = core.snapshot("sofia", PROGRAM).achievements.map((a) => a.slug);
    expect(earned).toContain("volviste-a-repasar");
    expect(core.snapshot("ana", PROGRAM).achievements.map((a) => a.slug)).not.toContain("volviste-a-repasar");
  });

  it("announces a review achievement when it happens", async () => {
    const core = await fullCore();
    core.openUnit("ana", PROGRAM, "variables", "web");
    expect(core.store.events(1)[0]).toMatchObject({ type: "achievement_earned", payload: { achievement: "volviste-a-repasar" } });
  });

  it("rewards an explanation that passed, not one that didn't", async () => {
    const core = await fullCore();
    expect(core.snapshot("ana", PROGRAM).achievements.map((a) => a.slug)).toContain("con-tus-palabras");
    const git = () => core.snapshot("ana", "git-primeros-pasos").achievements.map((a) => a.slug);
    const weak = core.startCheck("ana", "git-primeros-pasos", "explica-un-commit");
    core.submitCheck(weak.attempt_id, { 1: "Un commit es subir el código a internet para que lo vea el resto del equipo." }, "web");
    expect(git()).not.toContain("con-tus-palabras");
    const good = core.startCheck("ana", "git-primeros-pasos", "explica-un-commit");
    const result = core.submitCheck(good.attempt_id, { 1: "Un commit guarda una foto del proyecto en un momento, y el mensaje sirve para entender después qué cambió." }, "web");
    expect(result.new_achievements.map((a) => a.slug)).toContain("con-tus-palabras");
  });

  it("seeds completed explanations with a passing answer, corrected like any other", async () => {
    const core = await fullCore();
    const explanations = core.store.evidence("ana", PROGRAM).filter((e) => e.kind === "explanation");
    expect(explanations.length).toBeGreaterThan(0);
    expect(explanations.every((e) => e.passed === true && e.detail.grader === "simulated")).toBe(true);
  });
});

describe("learner notes", () => {
  it("keeps a tutor's proposal out of the notes until the learner accepts it", async () => {
    const core = await fullCore();
    const before = core.notesOnUnit("ana", PROGRAM, "tipos-de-datos").length;
    const proposed = core.addNote("ana", PROGRAM, { unit: "tipos-de-datos", section: "why-does-this-matter", text: "Azúcar y sal: mismo frasco, distinto tipo." }, "tutor");
    expect(proposed).toMatchObject({ status: "proposed", source: "tutor", step: "04.0-different-kinds-of-information" });
    expect(core.notesOnUnit("ana", PROGRAM, "tipos-de-datos")).toHaveLength(before);

    const kept = core.decideNote("ana", proposed.id, "save", "Azúcar y sal: parecen iguales, pero no son el mismo tipo.");
    expect(kept).toMatchObject({ status: "saved", text: "Azúcar y sal: parecen iguales, pero no son el mismo tipo." });
    expect(core.notesOnUnit("ana", PROGRAM, "tipos-de-datos")).toHaveLength(before + 1);
    expect(() => core.decideNote("ana", proposed.id, "discard")).toThrow(/already saved/);

    const dropped = core.addNote("ana", PROGRAM, { unit: "tipos-de-datos", text: "Otra propuesta" }, "tutor");
    core.decideNote("ana", dropped.id, "discard");
    expect(core.notesOnUnit("ana", PROGRAM, "tipos-de-datos")).toHaveLength(before + 1);
    // Notes are not evidence: the unit is still to retry.
    expect(core.snapshot("ana", PROGRAM).progress.modules[1].units.find((u) => u.slug === "tipos-de-datos")?.status).toBe("in_progress");
  });

  it("saves a note written in 4Geeks right away, and only its owner edits or deletes it", async () => {
    const core = await fullCore();
    const mine = core.addNote("ana", PROGRAM, { unit: "variables", text: "  Una variable es una caja con nombre.  " }, "web");
    expect(mine).toMatchObject({ status: "saved", text: "Una variable es una caja con nombre." });
    expect(() => core.editNote("leo", mine.id, "otro")).toThrow(/Unknown note/);
    expect(() => core.deleteNote("leo", mine.id)).toThrow(/Unknown note/);
    expect(core.editNote("ana", mine.id, "Una caja con nombre y un valor adentro.").text).toBe("Una caja con nombre y un valor adentro.");
    core.deleteNote("ana", mine.id);
    expect(() => core.note("ana", mine.id)).toThrow(/Unknown note/);
  });

  it("rejects a section the unit doesn't have, and empty or oversized text", async () => {
    const core = await fullCore();
    expect(() => core.addNote("ana", PROGRAM, { unit: "tipos-de-datos", section: "no-existe", text: "x" }, "web")).toThrow(/Section "no-existe"/);
    expect(() => core.addNote("ana", PROGRAM, { unit: "tipos-de-datos", text: "   " }, "web")).toThrow(/needs some text/);
    expect(() => core.addNote("ana", PROGRAM, { text: "x".repeat(1001) }, "web")).toThrow(/at most 1000/);
  });

  it("follows the content: a note on a step shows wherever that step is, in any program", async () => {
    const core = await fullCore();
    core.addNote("ana", PROGRAM, { unit: "hola-mundo", text: "print() escribe en la consola." }, "web");
    expect(core.notesOnUnit("ana", "python-funciones", "hola-mundo").map((n) => n.text)).toEqual(["print() escribe en la consola."]);
    // A note without a unit is about the whole program.
    expect(core.addNote("ana", PROGRAM, { text: "Repasar antes de la clase del jueves." }, "web")).toMatchObject({ step: null, unit_slug: null });
  });

  it("seeds Ana with two notes on the quiz she has to retry", async () => {
    const core = await fullCore();
    expect(core.notesOnUnit("ana", PROGRAM, "tipos-de-datos").map((n) => [n.source, n.section])).toEqual([
      ["web", null],
      ["tutor", "common-data-types-explained"],
    ]);
  });
});

describe("content in the program's language", () => {
  const INTRO = "content/packages/introduction-to-programming-mastering-the-art-of-k/exercises";

  it("shows the package's Spanish README in a program in Spanish, but grades with the original's key", async () => {
    // The demo's programs are in English: the same bootcamp, taught in Spanish.
    const root = mkdtempSync(join(tmpdir(), "content-es-"));
    onTestFinished(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }));
    cpSync("content", root, { recursive: true });
    const file = join(root, "programs", `${PROGRAM}.yaml`);
    writeFileSync(file, readFileSync(file, "utf-8").replace("conversation_language: en", "conversation_language: es"));
    const program = await new FileContentSource(root + "/").loadProgram(PROGRAM);
    const units = program.modules.flatMap((m) => m.units);
    const types = units.find((u) => u.slug === "tipos-de-datos")!;
    expect(types).toMatchObject({ source_language: "en", body_language: "es" });
    expect(types.body).not.toContain("Common Data Types");
    const original = parseStep(readFileSync(`${INTRO}/04.0-different-kinds-of-information/README.md`, "utf-8"));
    // The key is the original's (a content fix may accept one more option on top of it).
    original.quiz.forEach((q, i) => expect(types.quiz[i].correct).toEqual(expect.arrayContaining(q.correct)));
    expect(displayQuiz(types, "es").language).toBe("es");
    // Every unit of the bootcamp reads in Spanish, the Python exercises included.
    expect(units.filter((u) => u.body_language !== "es").map((u) => u.slug)).toEqual([]);
  });

  it("reads every unit of every demo program in English", async () => {
    const content = testContent();
    const programs = await Promise.all((await content.listPrograms()).map((slug) => content.loadProgram(slug)));
    const units = programs.flatMap((p) => p.modules.flatMap((m) => m.units));
    expect(units.length).toBeGreaterThan(180);
    expect(units.filter((u) => u.body_language !== "en").map((u) => u.slug)).toEqual([]);
  });

  it("refuses to start when a translation marks other right answers, and falls back when there is none", async () => {
    const root = mkdtempSync(join(tmpdir(), "content-"));
    onTestFinished(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }));
    const dir = (step: string) => join(root, "packages", "pkg", "exercises", step);
    mkdirSync(join(root, "programs"), { recursive: true });
    writeFileSync(join(root, "strategies.yaml"), readFileSync("content/strategies.yaml"));
    writeFileSync(join(root, "packages", "..", "programs", "p.yaml"), [
      "slug: p",
      "title: P",
      "summary: P",
      "conversation_language: es",
      "pass_ratio: 0.8",
      "modules:",
      "  - slug: m",
      "    title: M",
      "    summary: M",
      "    units:",
      "      - { slug: quiz, title: Quiz, ref: { package: pkg, step: quiz }, minutes: 1, objectives: [] }",
      "      - { slug: plain, title: Plain, ref: { package: pkg, step: plain }, minutes: 1, objectives: [] }",
    ].join("\n"));
    mkdirSync(dir("quiz"), { recursive: true });
    mkdirSync(dir("plain"), { recursive: true });
    writeFileSync(join(root, "packages", "pkg", "learn.json"), JSON.stringify({ title: { en: "Pkg" } }));
    writeFileSync(join(dir("quiz"), "README.md"), `# Q

## Check

1. Pick one

    - [x] A
    - [ ] B
`);
    writeFileSync(join(dir("plain"), "README.md"), `# Plain

Only English here.
`);

    writeFileSync(join(dir("quiz"), "README.es.md"), `# Q

## Comprueba

1. Elige una

    - [x] A
    - [ ] B
`);
    const ok = await new FileContentSource(root + "/").loadProgram("p");
    const [quiz, plain] = ok.modules[0].units;
    expect(quiz).toMatchObject({ body_language: "es", sections: [{ id: "comprueba", title: "Comprueba", level: 2 }] });
    expect(displayQuiz(quiz, "es").questions[0].prompt).toBe("Elige una");
    expect(plain).toMatchObject({ body_language: "en", body: "Only English here." });

    writeFileSync(join(dir("quiz"), "README.es.md"), `# Q

1. Elige una

    - [ ] A
    - [x] B
`);
    await expect(new FileContentSource(root + "/").loadProgram("p")).rejects.toThrow(/different right answers/);
  });
});
