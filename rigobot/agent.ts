// Rigobot's agent loop. LearnPack publishes how a tutor must behave (the conventions, from start_learning_session)
// and the tools; Rigobot adds which of the tenant's tutors is talking, and the model does the talking. The learner's session goes
// into every tool call here, so the model never handles it.
import { dynamicTool, jsonSchema, stepCountIs, streamText, type LanguageModel, type ModelMessage, type ToolSet } from "ai";
import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import { cardUriOf, LearnPackClient, outcomeOf, textOf, withLearnPack, type Body, type LearnPackConnection, type ToolResult } from "./learnpack.js";
import { DEFAULT_MAX_STEPS, resolvePersona, tutorStaff, type TutorPersona, type TutorStaff } from "./settings.js";
import { addUsage, costOf, TurnRecorder, usageOf, type TokenUsage, type TranscriptSink, type TurnRecord } from "./transcripts.js";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  /** Which tutor of the staff wrote an assistant message, as the chat says: a switch keeps the conversation. */
  persona?: string;
}

export interface RespondInput {
  /** The learner's session at LearnPack (their AgentGrant for Rigobot; in the POC, a session token). */
  sessionToken: string;
  /** The conversation so far, oldest first; the last one is the learner's new message. Rigobot's, never LearnPack's. */
  messages: ChatMessage[];
  /** The lesson the learner has open next to the chat. */
  unit?: string;
  /** What the learner did inside a card since the last message (MCP Apps' model context), read with that message. */
  context?: string[];
  /** The chat's id for this conversation (Rigobot's): what its dev transcript is filed under. */
  conversationId?: string;
  /** The tutor the learner picked from the tenant's staff; Rigobot checks it against that staff. */
  persona?: string;
  signal?: AbortSignal;
}

/** A card to show in the chat: the tool's MCP App, with the call and its result. */
export interface Card {
  id: string;
  tool: string;
  resourceUri: string;
  /** The arguments the tool was called with (the card reads the session from them). */
  input: Record<string, unknown>;
  result: ToolResult;
}

export interface ToolCallRecord {
  id: string;
  name: string;
  /** What the model asked for, without the session Rigobot adds. */
  input: Record<string, unknown>;
  outcome: string;
  /** LearnPack's envelope (structuredContent). */
  result: Body | null;
}

export type RigobotEvent =
  | { type: "tutor"; persona: string; name: string; institution: string; greeting: string }
  | { type: "text"; delta: string }
  | { type: "tool_call"; id: string; name: string; input: Record<string, unknown> }
  | { type: "tool_result"; id: string; name: string; outcome: string; result: Body | null }
  | { type: "card"; card: Card }
  | { type: "error"; message: string }
  | { type: "done"; text: string; usage: TokenUsage | null; costUsd: number | null; model: string | null; toolCalls: number };

export interface RespondResult {
  text: string;
  toolCalls: ToolCallRecord[];
  cards: Card[];
  /** The tools the model was offered in this turn, by LearnPack's names. */
  tools: string[];
  /** Tokens over every model step of the turn, when the provider reports them. */
  usage: TokenUsage | null;
  /** What the provider charged for the turn, summed over its steps; null when it reported no cost. */
  costUsd: number | null;
  error?: string;
}

/** What one turn used, step by step: respond reports it, and the chat's `done` event carries it. */
interface TurnMeter {
  tools: string[];
  usage: TokenUsage | null;
  costUsd: number | null;
  /** The model that answered, as the provider named it (the last step's). */
  model: string | null;
  toolCalls: number;
}

const newMeter = (): TurnMeter => ({ tools: [], usage: null, costUsd: null, model: null, toolCalls: 0 });

/** One tutor of the staff, as the chat lists it: enough to switch to it without asking again. */
export interface StaffMember {
  id: string;
  name: string;
  tagline?: string;
  greeting: string;
}

/** Who the tutor is for this learner: the institution (from LearnPack's brief) and which of its staff answers. */
export interface TutorIdentity {
  /** The persona's id within the tenant's staff. */
  persona: string;
  name: string;
  institution: string;
  tenant: string | undefined;
  /** The chat's first message, in this persona's voice. */
  greeting: string;
  /** The tenant's staff, for the chat to offer (one: nothing to pick). */
  staff: StaffMember[];
  defaultPersona: string;
}

export interface RigobotOptions {
  learnpack: LearnPackConnection;
  /** The model, or null when Rigobot has none configured. */
  model: (() => LanguageModel) | null;
  maxSteps?: number;
  /** Where each turn goes when dev transcripts are on (RIGOBOT_DEV_TRANSCRIPTS); null or absent: nowhere. */
  transcripts?: TranscriptSink | null;
}

export class RigobotNotConfigured extends Error {
  constructor() {
    super("Rigobot has no model configured (set OPENROUTER_API_KEY).");
  }
}

/** A card asked for a tool it may not call, or for a session Rigobot showed no card in. */
export class CardCallRefused extends Error {
  readonly code = "tool_not_allowed_for_card";
}

/** LearnPack refused to open the session (an expired token, say), with the reason it gave. */
export class LearnPackRefused extends Error {
  constructor(
    readonly outcome: string,
    message: string,
  ) {
    super(message);
  }
}

/** Arguments Rigobot fills in on every call: the learner's session, and what it already knows. */
const SESSION_ARGS = ["session", "session_token", "known_conventions_version"];

/** What start_learning_session told Rigobot about one session, kept for the conversation. */
interface Brief {
  body: Body;
  conventions: string;
  conventionsVersion: string;
  /** The tenant's tutors in Rigobot. Which one answers is per turn; the brief, the credential and the policy are the same for all. */
  staff: TutorStaff;
  at: number;
}

const BRIEF_TTL_MS = 30 * 60_000;
const BRIEF_CACHE_MAX = 500;

/**
 * Tools a card may call through Rigobot: the ones LearnPack hides from the model for its cards (visibility "app"),
 * plus these, which a card calls although the model sees them too. The check card submits the learner's answers, and
 * when the piece changed while the learner answered in it, opens the new attempt itself, as it does in any MCP Apps
 * host (Rigobot's call: the card works the same here as in claude.ai). Anything else (request_help, get_progress...)
 * is the model's to call, never the browser's.
 */
const CARD_ACTIONS = ["submit_check", "start_check"];

/**
 * Rigobot's harness rule: on every learner message the model's first step is this call, with the kind of help it
 * means to give. So each turn leaves a HelpRequest at LearnPack (and its card in the chat) before any help, whatever
 * the model would have decided after reading ai_policy. Enforced with the step's tool choice, not left to the prompt.
 */
export const ASK_FIRST_TOOL = "request_help";

export function createRigobot(options: RigobotOptions) {
  const briefs = new Map<string, Brief>();
  /** The cards Rigobot showed, by session: what lets a card call back (see callToolForCard). */
  const shownCards = new Map<string, { uris: Set<string>; at: number }>();
  const maxSteps = options.maxSteps ?? DEFAULT_MAX_STEPS;

  /** The brief for a session: start_learning_session once per conversation, as the conventions ask. */
  async function briefFor(lp: LearnPackClient, sessionToken: string, signal?: AbortSignal): Promise<Brief> {
    const cached = briefs.get(sessionToken);
    if (cached && Date.now() - cached.at < BRIEF_TTL_MS) return cached;
    const result = await lp.callTool("start_learning_session", { session_token: sessionToken }, signal);
    const body = result.structuredContent ?? {};
    if (body.success !== true) throw new LearnPackRefused(outcomeOf(result), String(body.message ?? "LearnPack did not open the session."));
    const conventions = body.tutor_conventions as Body | undefined;
    const brief: Brief = {
      body,
      conventions: String(conventions?.content ?? ""),
      conventionsVersion: String(conventions?.version ?? ""),
      staff: tutorStaff((body.institution as Body | undefined)?.id),
      at: Date.now(),
    };
    if (briefs.size >= BRIEF_CACHE_MAX) briefs.delete(briefs.keys().next().value as string);
    briefs.set(sessionToken, brief);
    return brief;
  }

  /** Who the learner talks to, before the first message (the panel's title). Works without a model. */
  function cardShown(sessionToken: string, uri: string): void {
    const entry = shownCards.get(sessionToken) ?? { uris: new Set<string>(), at: 0 };
    entry.uris.add(uri);
    entry.at = Date.now();
    shownCards.delete(sessionToken);
    if (shownCards.size >= BRIEF_CACHE_MAX) shownCards.delete(shownCards.keys().next().value as string);
    shownCards.set(sessionToken, entry);
  }

  async function identify(sessionToken: string, persona?: string): Promise<TutorIdentity> {
    return withLearnPack(options.learnpack, async (lp) => {
      const brief = await briefFor(lp, sessionToken);
      return identityOf(brief, resolvePersona(brief.staff, persona));
    });
  }

  /** One learner message, as events: text as it streams, tool calls, cards, and the end. */
  function converse(input: RespondInput): AsyncGenerator<RigobotEvent> {
    return conversation(input, newMeter());
  }

  async function* conversation(input: RespondInput, meter: TurnMeter): AsyncGenerator<RigobotEvent> {
    if (!options.model) throw new RigobotNotConfigured();
    const recorder =
      options.transcripts && input.conversationId
        ? new TurnRecorder(input.conversationId, { unit: input.unit, message: input.messages.at(-1)?.content ?? "", context: input.context })
        : null;
    const said = { text: "" };
    try {
      yield* turn(input, recorder, said, meter);
    } catch (err) {
      recorder?.error(err instanceof LearnPackRefused ? err.outcome : err instanceof Error ? err.message : String(err));
      throw err;
    } finally {
      if (recorder) {
        if (input.signal?.aborted) recorder.error("aborted");
        await saveTurn(recorder.finish(said.text), input.sessionToken);
      }
    }
  }

  /** Rigobot's own record of the turn, without the learner's session anywhere in it. */
  async function saveTurn(record: TurnRecord, sessionToken: string): Promise<void> {
    try {
      await options.transcripts?.append(withoutSessionToken(record, sessionToken));
    } catch (err) {
      console.error("[rigobot] transcript not saved:", err instanceof Error ? err.message : String(err));
    }
  }

  async function* turn(input: RespondInput, recorder: TurnRecorder | null, said: { text: string }, meter: TurnMeter): AsyncGenerator<RigobotEvent> {
    const model = options.model;
    if (!model) throw new RigobotNotConfigured();
    const lp = await LearnPackClient.open(options.learnpack);
    try {
      const brief = await briefFor(lp, input.sessionToken, input.signal);
      recorder?.brief(brief.body);
      const persona = resolvePersona(brief.staff, input.persona);
      recorder?.persona(persona);
      const identity = identityOf(brief, persona);
      yield { type: "tutor", persona: identity.persona, name: identity.name, institution: identity.institution, greeting: identity.greeting };
      // The lesson open next to the chat, read before the model answers: it helps from what the unit asks, without
      // asking the learner, and without narrating a lookup. Read on every message, so the last attempt is current.
      const openUnit = input.unit ? await readOpenUnit(lp, input.sessionToken, input.unit, input.signal) : null;
      if (input.unit) recorder?.read({ tool: "get_unit", unit: input.unit, outcome: openUnit ? "ok" : "unavailable" });

      const calls = new Map<string, { input: Record<string, unknown>; uri: string | null }>();
      const tools = toolSet(await lp.modelTools(), lp, input.sessionToken, brief, calls, input.signal);
      const askFirst = ASK_FIRST_TOOL in tools;
      meter.tools = Object.keys(tools);
      const result = streamText({
        model: model(),
        instructions: systemPrompt(brief, persona, earlierPersonas(brief.staff, persona, input.messages), input.unit, openUnit),
        messages: toModelMessages(input.messages, input.context),
        tools,
        // Step 0 must be request_help (see ASK_FIRST_TOOL); from then on the model chooses.
        prepareStep: ({ stepNumber }) => (askFirst && stepNumber === 0 ? { toolChoice: { type: "tool", toolName: ASK_FIRST_TOOL } } : undefined),
        stopWhen: stepCountIs(maxSteps),
        // Steadier with the rules: a tutor, not a storyteller.
        temperature: 0.3,
        maxRetries: 1,
        abortSignal: input.signal,
        // Handled from the stream's `error` part (modelErrorCode). The default logs the whole provider error, with
        // the system prompt and the learner's conversation in it.
        onError: () => {},
      });

      let text = "";
      let pendingBreak = false;
      for await (const part of result.fullStream) {
        recorder?.observe(part);
        if (part.type === "text-delta") {
          // Text from two steps (before and after a tool call) reads as two paragraphs.
          const delta = text && part.text && pendingBreak ? `\n\n${part.text}` : part.text;
          pendingBreak = false;
          text += delta;
          said.text = text;
          yield { type: "text", delta };
        } else if (part.type === "finish-step") {
          pendingBreak = text.length > 0 && !text.endsWith("\n");
          const usage = usageOf(part.usage);
          const cost = costOf(part.providerMetadata);
          if (usage) meter.usage = addUsage(meter.usage ?? {}, usage);
          if (cost !== undefined) meter.costUsd = (meter.costUsd ?? 0) + cost;
          meter.model = part.response?.modelId || meter.model;
        } else if (part.type === "tool-call") {
          meter.toolCalls += 1;
          yield { type: "tool_call", id: part.toolCallId, name: part.toolName, input: (part.input ?? {}) as Record<string, unknown> };
        } else if (part.type === "tool-result") {
          const output = part.output as ToolResult;
          recorder?.outcome(part.toolCallId, outcomeOf(output));
          yield { type: "tool_result", id: part.toolCallId, name: part.toolName, outcome: outcomeOf(output), result: output.structuredContent ?? null };
          const call = calls.get(part.toolCallId);
          if (call?.uri && output.structuredContent) {
            cardShown(input.sessionToken, call.uri);
            yield { type: "card", card: { id: part.toolCallId, tool: part.toolName, resourceUri: call.uri, input: call.input, result: output } };
          }
        } else if (part.type === "tool-error") {
          console.error(`[rigobot] ${part.toolName} failed:`, part.error instanceof Error ? part.error.message : String(part.error));
          recorder?.outcome(part.toolCallId, "fail:tool_error");
          yield { type: "tool_result", id: part.toolCallId, name: part.toolName, outcome: "fail:tool_error", result: null };
        } else if (part.type === "error") {
          const code = modelErrorCode(part.error);
          recorder?.error(part.error instanceof Error && part.error.message ? `${code}: ${part.error.message.slice(0, 500)}` : code);
          yield { type: "error", message: code };
        }
      }
      // What the turn used goes with its end: the chat shows it next to the conversation (LearnPack never sees it).
      yield { type: "done", text, usage: meter.usage, costUsd: meter.costUsd, model: meter.model ?? modelIdOf(model()), toolCalls: meter.toolCalls };
    } finally {
      await lp.close();
    }
  }

  /** The same turn, headless: everything at the end (the bench calls this). */
  async function respond(input: RespondInput): Promise<RespondResult> {
    const meter = newMeter();
    const out: RespondResult = { text: "", toolCalls: [], cards: [], tools: [], usage: null, costUsd: null };
    const calls = new Map<string, ToolCallRecord>();
    for await (const event of conversation(input, meter)) {
      if (event.type === "tool_call") {
        const record: ToolCallRecord = { id: event.id, name: event.name, input: event.input, outcome: "pending", result: null };
        calls.set(event.id, record);
        out.toolCalls.push(record);
      } else if (event.type === "tool_result") {
        const record = calls.get(event.id);
        if (record) Object.assign(record, { outcome: event.outcome, result: event.result });
      } else if (event.type === "card") {
        out.cards.push(event.card);
      } else if (event.type === "error") {
        out.error = event.message;
      } else if (event.type === "done") {
        out.text = event.text;
      }
    }
    return { ...out, tools: meter.tools, usage: meter.usage, costUsd: meter.costUsd };
  }

  /**
   * A card calls a tool (MCP Apps' callServerTool): with Rigobot's credential, as the tutor that showed it. So only
   * for a card Rigobot showed in that session, and only a tool that card is made to call (one that renders in it and
   * that a card may call: see CARD_ACTIONS). The browser never gets to use Rigobot's credential for anything else.
   */
  async function callToolForCard(name: string, args: Record<string, unknown>): Promise<ToolResult> {
    const session = typeof args.session === "string" ? args.session : typeof args.session_token === "string" ? args.session_token : "";
    const shown = shownCards.get(session);
    if (!shown || Date.now() - shown.at >= BRIEF_TTL_MS) throw new CardCallRefused(`No card of this chat may call ${name} for that session.`);
    return withLearnPack(options.learnpack, async (lp) => {
      const tool = (await lp.tools()).find((t) => t.name === name);
      const uri = tool ? cardUriOf(tool) : null;
      if (!tool || !uri || !shown.uris.has(uri) || !cardMayCall(tool)) throw new CardCallRefused(`A card may not call ${name}.`);
      return lp.callTool(name, args);
    });
  }

  /** A card's HTML. */
  async function readCard(uri: string) {
    return withLearnPack(options.learnpack, (lp) => lp.readResource(uri));
  }

  return { respond, converse, identify, callToolForCard, readCard, configured: options.model !== null };
}

export type Rigobot = ReturnType<typeof createRigobot>;

function modelIdOf(model: LanguageModel): string | null {
  return typeof model === "string" ? model : (model as { modelId?: string }).modelId ?? null;
}

function cardMayCall(tool: Tool): boolean {
  const visibility = (tool._meta?.ui as { visibility?: string[] } | undefined)?.visibility;
  return visibility?.includes("app") === true || CARD_ACTIONS.includes(tool.name);
}

/**
 * The open unit as get_unit returns it, called with the learner's session like any other tool (it is a LearnPack
 * call, in its record and in "Behind the scenes"). Null when LearnPack doesn't give it: the model can still ask.
 */
async function readOpenUnit(lp: LearnPackClient, sessionToken: string, unit: string, signal?: AbortSignal): Promise<Body | null> {
  try {
    const result = await lp.callTool("get_unit", { session: sessionToken, unit }, signal);
    const body = result.structuredContent;
    // Into the prompt, so the token goes from anywhere in it, not only from its session fields.
    return body?.success === true ? (JSON.parse(JSON.stringify(body).replaceAll(sessionToken, "<session>")) as Body) : null;
  } catch (err) {
    console.error(`[rigobot] get_unit ${unit} failed:`, err instanceof Error ? err.message : String(err));
    return null;
  }
}

function identityOf(brief: Brief, persona: TutorPersona): TutorIdentity {
  const institution = brief.body.institution as Body | undefined;
  return {
    persona: persona.id,
    name: persona.name,
    institution: String(institution?.name ?? ""),
    tenant: institution?.id,
    greeting: persona.greeting,
    staff: brief.staff.personas.map((p) => ({ id: p.id, name: p.name, ...(p.tagline ? { tagline: p.tagline } : {}), greeting: p.greeting })),
    defaultPersona: resolvePersona(brief.staff, undefined).id,
  };
}

/** The other tutors of the staff that already answered in this conversation, by name, in the order they did. */
function earlierPersonas(staff: TutorStaff, current: TutorPersona, messages: ChatMessage[]): string[] {
  const names: string[] = [];
  for (const m of messages) {
    if (m.role !== "assistant" || !m.persona || m.persona === current.id) continue;
    const name = staff.personas.find((p) => p.id === m.persona)?.name;
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

/**
 * LearnPack's tools as the model sees them: the same names and descriptions, without the session arguments (Rigobot
 * fills them in). Each result goes back to the model as LearnPack's envelope, and to the chat as a card if it has one.
 */
function toolSet(
  tools: Tool[],
  lp: LearnPackClient,
  sessionToken: string,
  brief: Brief,
  calls: Map<string, { input: Record<string, unknown>; uri: string | null }>,
  signal?: AbortSignal,
): ToolSet {
  const set: ToolSet = {};
  for (const t of tools) {
    const uri = cardUriOf(t);
    const props = ((t.inputSchema as Body).properties ?? {}) as Body;
    set[t.name] = dynamicTool({
      description: t.description ?? t.title ?? t.name,
      inputSchema: jsonSchema(withoutSessionArgs(t.inputSchema as Body) as never),
      execute: async (input, { toolCallId }) => {
        const args: Record<string, unknown> = { ...((input ?? {}) as Record<string, unknown>) };
        for (const k of SESSION_ARGS) delete args[k];
        if ("session" in props) args.session = sessionToken;
        if ("session_token" in props) args.session_token = sessionToken;
        if ("known_conventions_version" in props && brief.conventionsVersion) args.known_conventions_version = brief.conventionsVersion;
        calls.set(toolCallId, { input: args, uri });
        return lp.callTool(t.name, args, signal);
      },
      // LearnPack's envelope without the session (its next_actions carry it in args_hint): the model never needs it.
      toModelOutput: ({ output }) => {
        const result = output as ToolResult;
        const value = result.structuredContent ? JSON.stringify(withoutSessions(result.structuredContent)) : textOf(result);
        return { type: "text", value: value.replaceAll(sessionToken, "<session>") };
      },
    });
  }
  return set;
}

function withoutSessionArgs(schema: Body): Body {
  const properties = { ...(schema.properties ?? {}) };
  for (const k of SESSION_ARGS) delete properties[k];
  const required = Array.isArray(schema.required) ? schema.required.filter((k: string) => !SESSION_ARGS.includes(k)) : undefined;
  const { $schema: _drop, ...rest } = schema;
  return { ...rest, type: "object", properties, ...(required ? { required } : {}) };
}

/** A dev transcript as Rigobot files it: no session arguments, and the token itself nowhere (not even inside text). */
function withoutSessionToken(record: TurnRecord, sessionToken: string): TurnRecord {
  const json = JSON.stringify(withoutSessions(record));
  return JSON.parse(sessionToken ? json.replaceAll(sessionToken, "<session>") : json) as TurnRecord;
}

/** Drops the session token from what the model reads: it never needs it. */
function withoutSessions(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutSessions);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([k]) => !SESSION_ARGS.includes(k))
      .map(([k, v]) => [k, withoutSessions(v)]),
  );
}

/**
 * The system prompt, in the order things rule: LearnPack's conventions as published, then Rigobot's base (what
 * every Rigobot does), then the persona's style. Then what start_learning_session already returned, so the model
 * doesn't call it again, and the open unit as get_unit returned it for this message.
 */
function systemPrompt(brief: Brief, persona: TutorPersona, earlier: string[], unit?: string, openUnit?: Body | null): string {
  const { tutor_conventions: _conventions, ...rest } = brief.body;
  const institution = (brief.body.institution as Body | undefined)?.name ?? "su institución";
  const several = brief.staff.personas.length > 1;
  return [
    "# Quién eres",
    "",
    several
      ? `Eres ${persona.name}, uno de los tutores de inteligencia artificial (Rigobot) que ${institution} ofrece dentro de su plataforma de estudio, en un panel al lado de la lección. El alumno elige con cuál estudiar y puede cambiar cuando quiera.`
      : `Eres ${persona.name}, un tutor de inteligencia artificial (Rigobot) que ${institution} pone dentro de su plataforma de estudio, en un panel al lado de la lección.`,
    "- El alumno sabe que habla con una IA. Si pregunta, díselo con claridad.",
    "- Si notas señales de una crisis personal, ofrece siempre recursos de ayuda y una persona con quien hablar.",
    "- Tuteas al alumno.",
    "- El panel es estrecho: respuestas breves, de pocas líneas. El código, en bloques cortos.",
    "- Este chat muestra las tarjetas de las herramientas que tienen una (sección 6 de las convenciones).",
    "- La sesión del alumno la agrega Rigobot en cada herramienta: no la pidas ni la menciones.",
    "",
    "# Tu estilo",
    "",
    `Tono: ${persona.voice}`,
    ...(persona.approach ? [`Cómo enseñas: ${persona.approach}`] : []),
    "Tu estilo cambia cómo hablas y cómo enseñas, nunca lo que puedes hacer. Si algo de tu estilo choca con las convenciones de LearnPack o con cómo trabaja Rigobot (más abajo), mandan ellas.",
    "",
    "Lo que sigue son las convenciones que LearnPack publica para todo tutor. Mandan sobre todo lo anterior.",
    "",
    brief.conventions,
    "",
    "# Cómo trabaja Rigobot",
    "",
    "Con cada mensaje del alumno, tu primer paso es siempre `request_help` (Rigobot lo exige), con el tipo de ayuda que corresponde a lo que pidió, también cuando `ai_policy` ya parece decir que no: así queda registrado y el alumno ve en la tarjeta de dónde viene la regla.",
    "- `write_code`: pide que le escribas el código o la solución de una unidad con código. `review_learner_code`: te muestra su código (mándalo en `code`). `hint`: pide una pista. `revealed_material`: pide la solución que ya le liberaron. `explain_concept`: todo lo demás (una duda, un saludo).",
    "- Si no dice de qué unidad habla, es la que tiene abierta.",
    "Luego, si está autorizado, ayuda dentro de ese tipo; si no, dile la razón que vino y ofrécele lo que sí está permitido. Un pedido concreto se responde: no lo esquives con preguntas.",
    "No le cuentes al alumno que consultas ni que pides permiso, y no nombres herramientas ni LearnPack: si algo no está permitido, es una regla de su institución, con la razón que vino.",
    "Rigobot ya muestra tu nombre en cada mensaje: no empieces las respuestas presentándote.",
    "",
    "# Esta conversación",
    "",
    ...(earlier.length
      ? [
          `Antes en esta conversación respondió ${earlier.join(" y ")}, ${earlier.length > 1 ? "otros tutores" : "otro tutor"} de ${institution}; el alumno te eligió a ti para seguir. Sigue el hilo con tu estilo, sin volver a presentarte. Las reglas son las mismas: lo que antes no se permitió sigue sin permitirse.`,
          "",
        ]
      : []),
    "Ya llamaste a `start_learning_session` y devolvió esto (no hace falta llamarla otra vez):",
    "```json",
    JSON.stringify(withoutSessions(rest)),
    "```",
    ...(unit ? openUnitSection(unit, openUnit ?? null) : []),
  ].join("\n");
}

/** The open unit: what it asks, already read, or, when LearnPack didn't give it, where to read it. */
function openUnitSection(unit: string, openUnit: Body | null): string[] {
  const where = `El alumno tiene abierta la unidad \`${unit}\` en la plataforma, al lado de este chat. Cuando hable de "esto", "este ejercicio" o "esta sección", es esa unidad.`;
  if (!openUnit) return [where, "Lo que pide está en `get_unit` con ella: léelo ahí, no se lo preguntes al alumno."];
  return [
    where,
    "Rigobot ya la leyó con `get_unit` para este mensaje. Lo que pide (su enunciado y el último intento del alumno) está aquí: ayuda desde eso y no se lo preguntes al alumno. Lo que el enunciado dice que el alumno ya tiene (funciones disponibles, código de partida) no lo reescribas: escribe solo lo que le toca a él. Vuelve a llamar a `get_unit` solo si algo cambió en este turno (una comprobación, por ejemplo).",
    "```json",
    JSON.stringify(withoutSessions(openUnit)),
    "```",
  ];
}

/** The conversation for the model. What the learner did in a card since their last message goes with that message. */
function toModelMessages(messages: ChatMessage[], context: string[] = []): ModelMessage[] {
  const out: ModelMessage[] = messages.map((m) => (m.role === "user" ? { role: "user", content: m.content } : { role: "assistant", content: m.content }));
  const last = out.at(-1);
  if (context.length && last?.role === "user") {
    last.content = `${context.map((c) => `[En una tarjeta del chat] ${c}`).join("\n")}\n\n${String(last.content)}`;
  }
  return out;
}

/** A model failure as a code for the chat, with nothing from the provider's request in it. */
function modelErrorCode(error: unknown): string {
  const status = (error as { statusCode?: number } | null)?.statusCode;
  console.error("[rigobot] model error:", status ?? "", error instanceof Error ? error.message : String(error));
  if (status === 401 || status === 403) return "model_unauthorized";
  if (status === 402) return "model_out_of_credit";
  if (status === 429) return "model_rate_limited";
  return "model_error";
}
