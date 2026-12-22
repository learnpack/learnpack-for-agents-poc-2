// Rigobot's dev transcripts: each turn of each conversation, appended to Rigobot's own store (one JSONL file per
// conversation), so whoever runs Rigobot can review what happened in a chat. Off unless RIGOBOT_DEV_TRANSCRIPTS=1.
// The conversation and its transcript are Rigobot's: this store is Rigobot's, never LearnPack's, and it
// never holds the learner's session token.
import { randomUUID } from "node:crypto";
import { appendFile, mkdir, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ToolSet, TextStreamPart } from "ai";

/** Where Rigobot keeps them by default (data/ is git-ignored). */
export const DEFAULT_TRANSCRIPTS_DIR = fileURLToPath(new URL("../data/rigobot/transcripts/", import.meta.url));

export function devTranscriptsOn(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.RIGOBOT_DEV_TRANSCRIPTS === "1";
}

const CONVERSATION_ID = /^[A-Za-z0-9_-]{8,64}$/;

export function isConversationId(value: unknown): value is string {
  return typeof value === "string" && CONVERSATION_ID.test(value);
}

/** The conversation id the chat sent, or a new one when it sent none (or one that can't name a file). */
export function conversationIdOf(value: unknown): string {
  return isConversationId(value) ? value : randomUUID();
}

export interface TokenUsage {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
}

export interface TranscriptToolCall {
  id: string;
  name: string;
  /** What the model asked for (Rigobot adds the session afterwards; it is never here). */
  input: unknown;
  outcome?: string;
  /** LearnPack's envelope (structuredContent), without session tokens. */
  result?: unknown;
  error?: string;
}

export interface TranscriptStep {
  step: number;
  text: string;
  toolCalls: TranscriptToolCall[];
  finishReason?: string;
  model?: string;
  usage?: TokenUsage;
  /** What the provider charged for this step, when it reports it (OpenRouter does, in its usage). */
  cost?: number;
}

/** One learner message and everything Rigobot did to answer it: one line of the conversation's JSONL file. */
export interface TurnRecord {
  at: string;
  conversation: string;
  /** Who the learner and the tenant are, as the brief says (Rigobot gets no more than that). */
  learner: { id?: string; name?: string } | null;
  tenant: { id?: string; name?: string } | null;
  /** Which of the tenant's tutors answered the turn; absent in turns kept before the staff existed. */
  persona?: { id: string; name: string };
  unit: string | null;
  message: string;
  /** What the learner did in a card since their last message, read with it. */
  context?: string[];
  /** What Rigobot read at LearnPack before the model answered (the open unit). */
  read?: { tool: string; unit: string; outcome: string }[];
  steps: TranscriptStep[];
  text: string;
  model: string | null;
  usage: TokenUsage | null;
  cost: number | null;
  durationMs: number;
  errors: string[];
}

/** Where the agent hands each finished turn. */
export interface TranscriptSink {
  append(turn: TurnRecord): Promise<void>;
}

/** Builds one turn's record from the model's stream, as the agent reads it. */
export class TurnRecorder {
  readonly record: TurnRecord;
  private readonly started = Date.now();
  private current: TranscriptStep | null = null;

  constructor(conversation: string, input: { unit?: string; message: string; context?: string[] }) {
    this.record = {
      at: new Date(this.started).toISOString(),
      conversation,
      learner: null,
      tenant: null,
      unit: input.unit ?? null,
      message: input.message,
      ...(input.context?.length ? { context: input.context } : {}),
      steps: [],
      text: "",
      model: null,
      usage: null,
      cost: null,
      durationMs: 0,
      errors: [],
    };
  }

  /** A LearnPack call Rigobot made itself before the model answered. */
  read(entry: { tool: string; unit: string; outcome: string }): void {
    (this.record.read ??= []).push(entry);
  }

  /** Which tutor of the tenant's staff answers this turn. */
  persona(persona: { id: string; name: string }): void {
    this.record.persona = { id: persona.id, name: persona.name };
  }

  /** Who the brief says the learner and the tenant are. */
  brief(body: Record<string, any>): void {
    const learner = body.learner;
    const institution = body.institution;
    this.record.learner = learner && typeof learner === "object" ? pick(learner, ["id", "name"]) : null;
    this.record.tenant = institution && typeof institution === "object" ? pick(institution, ["id", "name"]) : null;
  }

  observe(part: TextStreamPart<ToolSet>): void {
    switch (part.type) {
      case "start-step":
        this.current = { step: this.record.steps.length + 1, text: "", toolCalls: [] };
        this.record.steps.push(this.current);
        break;
      case "text-delta":
        this.step().text += part.text;
        break;
      case "tool-call":
        this.step().toolCalls.push({ id: part.toolCallId, name: part.toolName, input: part.input ?? {} });
        break;
      case "tool-result": {
        const call = this.call(part.toolCallId, part.toolName);
        const output = part.output as { structuredContent?: unknown; content?: unknown } | undefined;
        call.result = output?.structuredContent ?? output?.content ?? null;
        break;
      }
      case "tool-error": {
        const call = this.call(part.toolCallId, part.toolName);
        call.error = part.error instanceof Error ? part.error.message : String(part.error);
        break;
      }
      case "finish-step": {
        const step = this.step();
        step.finishReason = part.finishReason;
        step.model = part.response?.modelId;
        step.usage = usageOf(part.usage);
        const cost = costOf(part.providerMetadata);
        if (cost !== undefined) step.cost = cost;
        if (step.model) this.record.model = step.model;
        this.current = null;
        break;
      }
      case "finish":
        this.record.usage = usageOf(part.totalUsage) ?? null;
        break;
    }
  }

  /** The outcome LearnPack gave a tool call (ok, a gate, a failure), as the agent read it. */
  outcome(toolCallId: string, outcome: string): void {
    const call = this.record.steps.flatMap((s) => s.toolCalls).find((c) => c.id === toolCallId);
    if (call) call.outcome = outcome;
  }

  error(message: string): void {
    this.record.errors.push(message);
  }

  finish(text: string): TurnRecord {
    this.record.text = text;
    this.record.durationMs = Date.now() - this.started;
    const costs = this.record.steps.map((s) => s.cost).filter((c): c is number => typeof c === "number");
    this.record.cost = costs.length ? costs.reduce((a, b) => a + b, 0) : null;
    if (!this.record.usage && this.record.steps.some((s) => s.usage)) {
      this.record.usage = this.record.steps.reduce<TokenUsage>((sum, s) => addUsage(sum, s.usage), {});
    }
    return this.record;
  }

  private step(): TranscriptStep {
    if (!this.current) {
      this.current = { step: this.record.steps.length + 1, text: "", toolCalls: [] };
      this.record.steps.push(this.current);
    }
    return this.current;
  }

  private call(id: string, name: string): TranscriptToolCall {
    const found = this.record.steps.flatMap((s) => s.toolCalls).find((c) => c.id === id);
    if (found) return found;
    const call: TranscriptToolCall = { id, name, input: {} };
    this.step().toolCalls.push(call);
    return call;
  }
}

/** A conversation in the list: who, where, how long and how much. */
export interface ConversationSummary {
  id: string;
  learner: TurnRecord["learner"];
  tenant: TurnRecord["tenant"];
  unit: string | null;
  turns: number;
  startedAt: string;
  lastAt: string;
  lastMessage: string;
  totalTokens: number | null;
  cost: number | null;
  errors: number;
}

/** Rigobot's transcript files: data/rigobot/transcripts/<conversation>.jsonl, one turn per line. */
export class TranscriptStore implements TranscriptSink {
  constructor(readonly dir: string = DEFAULT_TRANSCRIPTS_DIR) {}

  async append(turn: TurnRecord): Promise<void> {
    if (!isConversationId(turn.conversation)) throw new Error("invalid conversation id");
    await mkdir(this.dir, { recursive: true });
    await appendFile(this.file(turn.conversation), `${JSON.stringify(turn)}\n`, "utf-8");
  }

  /** One conversation's turns, oldest first; null if there is none by that id. */
  async read(id: string): Promise<TurnRecord[] | null> {
    if (!isConversationId(id)) return null;
    try {
      return parseLines(await readFile(this.file(id), "utf-8"));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw err;
    }
  }

  /** Every conversation, the most recent first. */
  async list(): Promise<ConversationSummary[]> {
    let names: string[];
    try {
      names = await readdir(this.dir);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw err;
    }
    const out: ConversationSummary[] = [];
    for (const name of names) {
      const id = name.endsWith(".jsonl") ? name.slice(0, -".jsonl".length) : "";
      const turns = isConversationId(id) ? await this.read(id) : null;
      if (turns?.length) out.push(summaryOf(id, turns));
    }
    return out.sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  }

  private file(id: string): string {
    return join(this.dir, `${id}.jsonl`);
  }
}

export function summaryOf(id: string, turns: TurnRecord[]): ConversationSummary {
  const first = turns[0];
  const last = turns.at(-1)!;
  const tokens = turns.map((t) => t.usage?.totalTokens).filter((n): n is number => typeof n === "number");
  const costs = turns.map((t) => t.cost).filter((c): c is number => typeof c === "number");
  return {
    id,
    learner: last.learner ?? first.learner,
    tenant: last.tenant ?? first.tenant,
    unit: last.unit ?? first.unit,
    turns: turns.length,
    startedAt: first.at,
    lastAt: last.at,
    lastMessage: last.message,
    totalTokens: tokens.length ? tokens.reduce((a, b) => a + b, 0) : null,
    cost: costs.length ? costs.reduce((a, b) => a + b, 0) : null,
    errors: turns.reduce((n, t) => n + (t.errors?.length ?? 0), 0),
  };
}

function parseLines(text: string): TurnRecord[] {
  const out: TurnRecord[] = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line) as TurnRecord);
    } catch {
      // A line cut short (the process stopped mid-write): skip it.
    }
  }
  return out;
}

function pick(value: Record<string, any>, keys: string[]): Record<string, string> {
  return Object.fromEntries(keys.filter((k) => value[k] !== undefined && value[k] !== null).map((k) => [k, String(value[k])]));
}

export function usageOf(usage: { inputTokens?: number; outputTokens?: number; totalTokens?: number } | undefined): TokenUsage | undefined {
  if (!usage) return undefined;
  const out: TokenUsage = {};
  if (typeof usage.inputTokens === "number") out.inputTokens = usage.inputTokens;
  if (typeof usage.outputTokens === "number") out.outputTokens = usage.outputTokens;
  if (typeof usage.totalTokens === "number") out.totalTokens = usage.totalTokens;
  else if (out.inputTokens !== undefined && out.outputTokens !== undefined) out.totalTokens = out.inputTokens + out.outputTokens;
  return Object.keys(out).length ? out : undefined;
}

export function addUsage(sum: TokenUsage, usage: TokenUsage | undefined): TokenUsage {
  if (!usage) return sum;
  const add = (a?: number, b?: number) => (a === undefined && b === undefined ? undefined : (a ?? 0) + (b ?? 0));
  return { inputTokens: add(sum.inputTokens, usage.inputTokens), outputTokens: add(sum.outputTokens, usage.outputTokens), totalTokens: add(sum.totalTokens, usage.totalTokens) };
}

/** The cost a provider reported in its metadata (see openAICompatibleModel: OpenRouter's usage.cost), if any. */
export function costOf(metadata: Record<string, Record<string, unknown>> | undefined): number | undefined {
  for (const value of Object.values(metadata ?? {})) {
    const cost = value?.cost;
    if (typeof cost === "number" && Number.isFinite(cost)) return cost;
  }
  return undefined;
}
