import { describe, expect, it } from "vitest";
import { allUnits, displayOpen, FileContentSource } from "../src/domain/content.js";
import { checkExplanations, simulatedGrader } from "../src/domain/grading.js";
import type { OpenPrompt, Unit } from "../src/domain/types.js";
import { testContent } from "./helpers.js";

const content = testContent();
/** The demo's authored programs. Open questions imported from 4Geeks have no key ideas yet: they pass on a real attempt. */
const units = async (): Promise<Unit[]> => {
  const programs = await Promise.all((await new FileContentSource().listPrograms()).map((s) => content.loadProgram(s)));
  return programs.flatMap((p) => allUnits(p)).filter((u) => u.open.length > 0);
};

describe("simulated grader (the stand-in for Rigobot)", () => {
  it("passes every authored sample answer, and every open question in the demo programs has one", async () => {
    for (const u of await units()) {
      const answers = Object.fromEntries(u.open.map((o) => [o.n, o.grading?.sample ?? ""]));
      expect(u.open.every((o) => o.grading), `${u.slug} has no grading`).toBe(true);
      expect(checkExplanations(u.open, answers).attempted, `${u.slug}: sample too short`).toBe(true);
      expect(simulatedGrader.grade(u.open, answers), u.slug).toMatchObject({ passed: true });
    }
  });

  it("doesn't pass an answer that only talks around the question, and gives one hint, not the answer", async () => {
    const vagueAnswers = [
      "I am not sure how to respond here, to be honest it is still a bit blurry to me.",
      "No sé bien qué responder a esta pregunta, la verdad es que no lo tengo claro todavía.",
    ];
    for (const vague of vagueAnswers) for (const u of await units()) {
      const graded = simulatedGrader.grade(u.open, Object.fromEntries(u.open.map((o) => [o.n, vague])));
      const checked = u.open.filter((o) => (o.grading?.ideas.length ?? 0) > 0).map((o) => o.n);
      for (const n of checked) expect(graded.prompts.find((p) => p.n === n), `${u.slug} #${n}`).toMatchObject({ passed: false });
    }
  });

  it("says what went well and what's missing, ignoring case and accents", async () => {
    const commit = (await units()).find((u) => u.slug === "explica-un-commit")!;
    const half = simulatedGrader.grade(commit.open, { 1: "UN COMMIT GUARDA UNA FOTO DEL PROYECTO EN UN MOMENTO DADO." });
    expect(half.prompts[0]).toMatchObject({ passed: false, feedback: expect.stringMatching(/^On the right track: .+ Still missing: what is the message for/) });
    const full = simulatedGrader.grade(commit.open, { 1: "un commit guarda el estado del proyecto y el mensaje explica por que cambio algo" });
    expect(full.prompts[0]).toMatchObject({ passed: true, feedback: expect.stringMatching(/^Good: .+ To round it off: /) });
  });

  it("reads the same idea in English and in Spanish", async () => {
    const types = (await units()).find((u) => u.slug === "clasificar-por-tipo")!;
    const grade = (text: string) => simulatedGrader.grade(types.open, { 1: text }).passed;
    expect(grade("Because the computer can do math with numbers but not with text.")).toBe(true);
    expect(grade("Porque la computadora hace cuentas con números, pero con texto no.")).toBe(true);
    expect(grade("It matters because everything ends up tidier and nicer in the program.")).toBe(false);
  });

  it("passes a question without grading on a real attempt, as before", () => {
    const prompt: OpenPrompt = { n: 1, prompt: "¿Qué aprendiste?", rubric: "", examples: [] };
    expect(simulatedGrader.grade([prompt], { 1: "Aprendí a ordenar los pasos de una tarea antes de escribirla." })).toMatchObject({ passed: true });
  });

  it("lets a question ask for fewer words, and tells the screen how many", async () => {
    const vague = (await units()).find((u) => u.slug === "primera-instruccion")!;
    expect(checkExplanations(vague.open.slice(0, 1), { 1: "Prepara un sándwich." }).attempted).toBe(true);
    expect(displayOpen(vague, "es").prompts.map((p) => p.min_words)).toEqual([2, 4]);
  });
});
