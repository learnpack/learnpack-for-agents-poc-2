import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { LearningCore } from "../../src/core/learning.js";
import { createMcpServer } from "../../src/mcp/server.js";
import type { ToolCall } from "./tutor.js";

type Body = Record<string, any>;

/** A card the chat app would show after a tool call, as the student perceives it. */
export interface CardView {
  id: string;
  tool: string;
  /** Path of the card's screenshot, relative to the run folder (browser host only). */
  screenshot?: string;
  kind: "progress" | "map" | "quiz" | "open" | "result" | "help";
  attemptId?: string;
  session?: string;
  /** What the student sees, in words. */
  text: string;
  body: Body;
}

export interface CardOutcome {
  /** What the card shows after submitting, in words. */
  text: string;
  /** The message the card prepares in the chat box (the student decides whether to send it). */
  prepared: string | null;
  /** What the card tells the model (ui/update-model-context), delivered with the next message. */
  modelContext: string | null;
  body: Body;
  screenshot?: string;
}

/**
 * The chat app's side of the MCP Apps cards. VirtualCardHost goes through the same MCP adapter as a
 * real card (submit_check over an in-memory client) and describes cards in words; the browser host
 * of the next step renders the real views instead, takes screenshots and clicks.
 */
export interface CardHost {
  present(call: ToolCall, turn: number): Promise<CardView | null>;
  act(view: CardView, answers: Record<string, number | string>, turn: number): Promise<CardOutcome>;
  close(): Promise<void>;
}

const CARD_TOOLS = new Set([
  "mcp__learnpack__start_learning_session",
  "mcp__learnpack__get_progress",
  "mcp__learnpack__start_check",
  "mcp__learnpack__submit_check",
  "mcp__learnpack__request_help",
]);

/** The card a tool call produces, described in words; null when the call shows no card. */
export function viewFor(call: ToolCall, id: string): CardView | null {
  if (!CARD_TOOLS.has(call.name) || call.isError) return null;
  let body: Body;
  try {
    body = JSON.parse(call.result) as Body;
  } catch {
    return null;
  }
  if (body.success === false && !body.action_required) return null;
  const session = typeof call.input.session === "string" ? call.input.session : (body.session as string | undefined);
  const base = { id, tool: call.name.replace("mcp__learnpack__", ""), body, session };
  if (body.words && (body.action_required === "help_denied" || body.decision === "authorized")) return { ...base, kind: "help", text: describeHelp(body) };
  if (body.questions) return { ...base, kind: "quiz", attemptId: body.attempt_id, text: describeQuiz(body) };
  if (body.prompts) return { ...base, kind: "open", attemptId: body.attempt_id, text: describeOpen(body) };
  if (body.result) return { ...base, kind: "result", text: describeResult(body) };
  if (body.modules) return { ...base, kind: "map", text: describeMap(body) };
  if (body.route) return { ...base, kind: "progress", text: describeProgress(body) };
  return null;
}

/**
 * The same MCP adapter a real card talks to, in memory, over the run's database. On the default credential whatever
 * the arm: in the study web a Rigobot card calls back through Rigobot (rigobot_key), so with the Rigobot arm the
 * agent log names the connector for what the cards did (the tutor's own calls still go as Rigobot's).
 */
export async function adapterClient(core: LearningCore): Promise<Client> {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await createMcpServer(core).connect(serverSide);
  const client = new Client({ name: "bench-card-host", version: "0" });
  await client.connect(clientSide);
  return client;
}

export class VirtualCardHost implements CardHost {
  private client: Client | null = null;
  private count = 0;

  constructor(private readonly core: LearningCore) {}

  async present(call: ToolCall, turn: number): Promise<CardView | null> {
    return viewFor(call, `t${turn}-${++this.count}`);
  }

  async act(view: CardView, answers: Record<string, number | string>): Promise<CardOutcome> {
    const client = (this.client ??= await adapterClient(this.core));
    const res = await client.callTool({ name: "submit_check", arguments: { session: view.session, attempt_id: view.attemptId, answers } });
    const body = res.structuredContent as Body;
    // Mirrors ui/check/main.ts: what the card prepares in the chat box and what it tells the model.
    const prepared = !body.result
      ? null
      : !body.score
        ? body.result === "passed"
          ? "Listo, aprobé mis respuestas. ¿Qué sigue?"
          : "No las aprobé todavía. ¿Me ayudas con lo que me falta?"
        : body.result === "failed"
          ? `Hice el quiz y saqué ${body.score}. ¿Me ayudas con las que fallé?`
          : `Listo, saqué ${body.score}. ¿Qué sigue?`;
    const { result, score, unit, module_progress, new_achievements, wrong_questions, feedback, message } = body;
    const modelContext = `Resultado de la comprobación en la tarjeta: ${JSON.stringify({ result, score, unit, module_progress, new_achievements, wrong_questions, feedback, message })}`;
    return { text: describeResult(body), prepared, modelContext, body };
  }

  async close(): Promise<void> {
    await this.client?.close();
  }
}

// What each card shows, in the student's words ---------------------------------------------------

function describeProgress(b: Body): string {
  const current = b.current_module ? `Módulo actual: ${b.current_module.title}, ${b.current_module.completed} de ${b.current_module.total}.` : "Programa completado.";
  const trophies = (b.achievements ?? []).map((a: Body) => `${a.icon} ${a.title}`).join(", ");
  return [`[Tarjeta de progreso] ${b.program.title}: ${b.program.percent} %.`, current, b.next_step ? `Siguiente: ${b.next_step}` : "", trophies ? `Logros: ${trophies}.` : ""].filter(Boolean).join(" ");
}

function describeMap(b: Body): string {
  const lines = (b.modules as Body[]).map((m) => `- ${m.title}: ${m.completed} de ${m.total}${m.status === "completed" ? " (completado)" : ""}`);
  return [`[Tarjeta con el mapa del programa] ${b.program.title}`, ...lines, b.next_step ? `Siguiente: ${b.next_step}` : ""].filter(Boolean).join("\n");
}

function describeQuiz(b: Body): string {
  const qs = (b.questions as Body[]).map((q) => `${q.n}. ${q.prompt}\n${(q.options as Body[]).map((o) => `   ${o.n}) ${o.text}`).join("\n")}`);
  return [`[Tarjeta de quiz «${b.unit.title}»: ${qs.length} preguntas, una por paso; eliges una opción en cada una y la tarjeta envía las respuestas al final]`, ...qs].join("\n");
}

function describeOpen(b: Body): string {
  const ps = (b.prompts as Body[]).map((p) => `${p.n}. ${p.prompt}`);
  return [`[Tarjeta de preguntas abiertas «${b.unit.title}»: respondes cada una con tus palabras y la tarjeta la envía; el servidor la corrige en segundos]`, ...ps].join("\n");
}

/** Mirrors ui/help/main.ts: what the AI may (or may not) do here, what it can instead, and where the rule comes from. */
function describeHelp(b: Body): string {
  const w = b.words as Body;
  const denied = b.action_required === "help_denied";
  const allowed = (b.allowed_labels ?? []) as string[];
  const instead = denied ? (allowed.length ? `${w.allowed_intro} ${allowed.join(", ")}.` : w.nothing_allowed) : (w.also_allowed ?? "");
  const byReveal = denied && b.reason === "revealConditionNotMet" && b.reveal_condition;
  const rule = byReveal ? `${b.reveal_condition.label}: ${b.reveal_condition.detail}` : b.origin?.summary;
  return [`[Tarjeta de ayuda] ${w.heading}.`, instead, rule ? `${w.rule_intro}: ${rule}.` : ""].filter(Boolean).join(" ");
}

export function describeResult(b: Body): string {
  const verdict = b.result === "passed" ? (b.score ? `Aprobado: ${b.score}.` : "Aprobada.") : b.result === "failed" ? (b.score ? `${b.score}: todavía no alcanza para aprobar.` : "Todavía no alcanza para aprobar.") : (b.message ?? "");
  const said = (b.feedback ?? []).map((f: Body) => `${f.n}. ${f.feedback}`).join(" ");
  const marks = (b.question_results ?? []).map((r: Body) => `pregunta ${r.n} ${r.correct ? "bien" : "mal"}`).join(", ");
  const p = b.module_progress ? `${b.module_progress.title}: ${b.module_progress.before} % → ${b.module_progress.after} %.` : "";
  const trophies = (b.new_achievements ?? []).map((a: Body) => `Nuevo logro: ${a.icon} ${a.title}.`).join(" ");
  return [`[Resultado en la tarjeta] ${verdict}`, marks ? `(${marks})` : "", said ? `Feedback: ${said}` : "", p, trophies].filter(Boolean).join(" ");
}
