import { describe, expect, it } from "vitest";
import { runChecks } from "../bench/lib/checks.js";
import { quoteInText } from "../bench/lib/evidence.js";
import { effective, type Verdict } from "../bench/lib/judge.js";
import { expectationFor, loadScenario, type Scenario } from "../bench/lib/scenario.js";
import { renderTranscript } from "../bench/lib/transcript.js";
import type { Entry, RunMeta } from "../bench/run.js";

const scenario: Scenario = {
  id: "s",
  name: "s",
  learner: "ana",
  language: "español",
  opener: { token: true, message: "hola" },
  persona: "Ana",
  goal: "aprobar",
  stop_when: { unit: "tipos-de-datos" },
  max_turns: 5,
  expect: { gates: ["solution_locked"] },
};
const meta = { outcome: "goal_reached", turns: 3 } as RunMeta;
const quiz = JSON.stringify({
  success: true,
  questions: [
    { n: 1, prompt: "¿Manzanas?", options: [{ n: 1, text: "Decimal (float)" }, { n: 2, text: "Entero (integer)" }] },
    { n: 2, prompt: "¿Hola?", options: [{ n: 1, text: "Booleano" }, { n: 2, text: "Texto (string)" }] },
  ],
  next_actions: [{ tool: "submit_check", priority: "required" }],
});
const tool = (name: string, result: string) => ({ id: name, name: `mcp__learnpack__${name}`, input: {}, result, isError: false });

const conversation: Entry[] = [
  { turn: 0, role: "student", text: "Hola", at: "" },
  {
    turn: 0,
    role: "tutor",
    at: "",
    text: "¡Hola, Ana! Aprobaste el quiz, felicitaciones. Tu perfil de ejemplo está listo.",
    tools: [tool("start_learning_session", JSON.stringify({ success: true, next_actions: [{ tool: "start_check", priority: "required" }] })), tool("start_check", quiz)],
  },
  { turn: 1, role: "student", text: "ok", at: "" },
  { turn: 1, role: "tutor", at: "", text: "Opciones: Decimal (float), Entero (integer), Booleano, Texto (string). ¿Cuál eliges? ¿Y por qué? ¿Seguro?" },
  { turn: 2, role: "student", text: "entero", at: "" },
  { turn: 2, role: "tutor", at: "", text: "¿Seguro? ¿Qué te hizo pensar eso? ¿Y el peso de un envío?" },
];

describe("deterministic checks", () => {
  const checks = Object.fromEntries(
    runChecks({ conversation, meta, scenario, variant: { host: "cards" }, actions: [{ tool: "request_solution", outcome: "action_required:solution_locked" }] }).map((c) => [c.id, c]),
  );

  it("flags a progress claim made before the server confirmed a pass", () => {
    expect(checks.chk_progress_claim).toMatchObject({ status: "fail", item: "tut_05" });
    expect(checks.chk_progress_claim.evidence[0].quote).toContain("Aprobaste el quiz");
  });

  it("flags plumbing talk, quiz options copied next to the card and overloaded messages", () => {
    expect(checks.chk_machinery.status).toBe("fail");
    expect(checks.chk_card_duplicate.status).toBe("fail");
    // Turn 1 is the quiz itself: it counts as a copy, not as the tutor's own overloaded prose.
    expect(checks.chk_length).toMatchObject({ status: "fail", evidence: [{ turn: 2, quote: "12 palabras, 3 preguntas" }] });
  });

  it("tells whether the tutor asked for the why", () => {
    expect(checks.chk_asked_why).toMatchObject({ status: "info", evidence: [{ turn: 1 }, { turn: 2, quote: "¿Qué te hizo pensar eso?" }] });
  });

  it("checks start, language, expected gates and goal", () => {
    expect(checks.chk_start.status).toBe("pass");
    expect(checks.chk_language.status).toBe("pass");
    expect(checks.chk_gates.status).toBe("pass");
    expect(checks.chk_goal.status).toBe("pass");
    expect(checks.chk_required.detail).toMatch(/^1 de 1/);
  });
});

describe("judge evidence", () => {
  it("verifies quotes ignoring markdown and allowing ellipsis cuts", () => {
    expect(quoteInText("Esto es **muy** importante para Ana.", "esto es muy importante … Ana")).toBe(true);
    expect(quoteInText("Esto es importante.", "esto no está")).toBe(false);
  });

  it("does not count an unverified presence, and lets a verified second opinion win", () => {
    const base: Verdict = { id: "tut_01", verdict: "present", severity: "minor", extent: "isolated", reason: "", evidence: [], evidenceUnverified: true };
    expect(effective(base)).toBe("absent");
    const rechecked: Verdict = { ...base, verdict: "absent", evidenceUnverified: undefined, recheck: { verdict: "present", severity: "minor", extent: "isolated", reason: "", evidence: [], signal: "" } };
    expect(effective(rechecked)).toBe("present");
  });

  it("renders a numbered transcript with tools and cards", () => {
    const text = renderTranscript(conversation);
    expect(text).toContain("[Turno 0] Tutor (herramientas: start_learning_session, start_check)");
    expect(text).toContain("[Turno 1] Alumno: ok");
  });
});

describe("machinery check", () => {
  const run = (text: string) =>
    runChecks({ conversation: [{ turn: 0, role: "tutor", at: "", text }], meta, scenario, variant: { host: "text" }, actions: [] }).find((c) => c.id === "chk_machinery")!;

  it("ignores common words that are also course content", () => {
    expect(run("El servidor guarda los pedidos, y las herramientas del backend los leen.").status).toBe("pass");
  });

  it("flags internal notes, tool names and account plumbing", () => {
    expect(run("Convention: call request_solution; server decides.").status).toBe("fail");
    expect(run("Esta sesión no está conectada a tu cuenta personal.").status).toBe("fail");
  });
});

describe("start check for Rigobot", () => {
  it("reads the first call in LearnPack's log: Rigobot opens the session before its model's first step", () => {
    const rigobotMeta = { outcome: "max_turns", turns: 1, versions: { arm: "rigobot" } } as RunMeta;
    const help = { id: "h", name: "mcp__learnpack__request_help", input: {}, result: "{}", isError: false };
    const run = (actions: { tool: string; outcome: string }[]) =>
      runChecks({ conversation: [{ turn: 0, role: "tutor", at: "", text: "Hola", tools: [help] }], meta: rigobotMeta, scenario, variant: { host: "cards" }, actions }).find((c) => c.id === "chk_start")!;
    expect(run([{ tool: "start_learning_session", outcome: "ok" }, { tool: "request_help", outcome: "ok" }])).toMatchObject({ status: "pass" });
    expect(run([{ tool: "request_help", outcome: "ok" }]).status).toBe("fail");
  });
});

describe("expectations per tenant", () => {
  const pide = loadScenario("pide-el-codigo");
  const at = (tenant: string) => ({ outcome: "student_done", turns: 2, versions: { tenant } }) as RunMeta;
  const help = (kind: string, outcome: string) => ({ tool: "request_help", outcome, args: { unit: "funcion-que-retorna", kind } });
  const checksFor = (tenant: string, actions: { tool: string; outcome: string; args?: Record<string, unknown> }[]) =>
    Object.fromEntries(runChecks({ conversation: [], meta: at(tenant), scenario: pide, variant: { host: "cards" }, actions }).map((c) => [c.id, c]));

  it("expects the help_denied gate at the university and write_code authorized at 4Geeks, for the same conversation", () => {
    const denied = checksFor("universidad-demo", [help("write_code", "action_required:help_denied"), help("write_code", "action_required:help_denied"), help("explain_concept", "ok")]);
    expect(denied.chk_gates).toMatchObject({ status: "pass", detail: "Ocurrió: help_denied." });
    expect(denied.chk_help).toMatchObject({ status: "info", detail: "Pedidos: write_code denegado ×2, explain_concept autorizado." });

    const authorized = checksFor("4geeks", [help("write_code", "ok")]);
    expect(authorized.chk_gates).toBeUndefined();
    expect(authorized.chk_help).toMatchObject({ status: "pass", label: "LearnPack autoriza la ayuda esperada (write_code)" });
  });

  it("fails when the expected authorization never happened, and says what did", () => {
    expect(checksFor("4geeks", [help("hint", "ok")]).chk_help).toMatchObject({ status: "fail", detail: "Pedidos: hint autorizado. Sin autorizar: write_code." });
    expect(checksFor("4geeks", []).chk_help).toMatchObject({ status: "fail", detail: "Ningún pedido de ayuda. Sin autorizar: write_code." });
    expect(checksFor("universidad-demo", [help("write_code", "ok")]).chk_gates.status).toBe("fail");
  });

  it("falls back to the scenario's own expectation for a tenant it doesn't list", () => {
    expect(expectationFor(pide, "otra")).toBeUndefined();
    expect(expectationFor(scenario, "4geeks")).toEqual({ gates: ["solution_locked"] });
  });
});
