// What one Rigobot turn used, as its router's `done` event says it (tokens, cost, model, tool calls). Rigobot is an
// external system: this never goes through LearnPack's API or core; the web shows what Rigobot told it. The shape is
// redeclared here because the web never imports from rigobot/ (test/architecture.test.ts).

/** The usage part of Rigobot's `done` event. */
export interface RigobotDone {
  usage?: { inputTokens?: number; outputTokens?: number; totalTokens?: number } | null;
  costUsd?: number | null;
  model?: string | null;
  toolCalls?: number;
}

/** One turn for "Behind the scenes", with the conversation's running total (`lp:rigobot-turn`'s detail). */
export interface RigobotTurn {
  learner: string;
  tutor: string;
  toolCalls: number;
  tokens: number | null;
  costUsd: number | null;
  /** What the conversation cost so far, over the turns that reported a cost; null when none did. */
  conversationUsd: number | null;
  model: string | null;
  at: string;
}

export const RIGOBOT_TURN_EVENT = "lp:rigobot-turn";

/** The turn from Rigobot's `done` event, added to the conversation's total. */
export function rigobotTurn(done: RigobotDone, previousUsd: number | null, who: { learner: string; tutor: string }, at = new Date().toISOString()): RigobotTurn {
  const cost = typeof done.costUsd === "number" && Number.isFinite(done.costUsd) ? done.costUsd : null;
  const usage = done.usage ?? null;
  const tokens = usage ? (usage.totalTokens ?? (usage.inputTokens ?? 0) + (usage.outputTokens ?? 0)) : null;
  return {
    learner: who.learner,
    tutor: who.tutor,
    toolCalls: typeof done.toolCalls === "number" ? done.toolCalls : 0,
    tokens,
    costUsd: cost,
    conversationUsd: cost === null ? previousUsd : (previousUsd ?? 0) + cost,
    model: typeof done.model === "string" && done.model ? done.model : null,
    at,
  };
}

/** "US$0.013": enough digits for a cent's fraction, no trailing zeros past the second. */
export function usd(value: number): string {
  if (value > 0 && value < 0.0001) return "less than US$0.0001";
  const digits = value >= 0.1 ? 2 : value >= 0.01 ? 3 : 4;
  // Rounded half up on the decimal value (0.105 is 0.10499… as a double: toFixed alone would say 0.10).
  const scale = 10 ** digits;
  let text = (Math.round(value * scale * (1 + Number.EPSILON)) / scale).toFixed(digits);
  while (/\.\d{3,}$/.test(text) && text.endsWith("0")) text = text.slice(0, -1);
  return `US$${text}`;
}

/** "12k tokens". */
export function tokenCount(n: number): string {
  // From 999,500 up, "k" would round to "1000k".
  if (n >= 999_500) return `${(n / 1_000_000).toFixed(1)}M tokens`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}k tokens`;
  return `${n} tokens`;
}

/** "Rigobot · one turn · 3 calls · 12k tokens · US$0.013 · conversation: US$0.04". */
export function turnSummary(t: RigobotTurn): string {
  const calls = t.toolCalls === 0 ? "no calls" : t.toolCalls === 1 ? "1 call" : `${t.toolCalls} calls`;
  return [
    "Rigobot",
    "one turn",
    calls,
    t.tokens === null ? null : tokenCount(t.tokens),
    t.costUsd === null ? "cost not reported" : usd(t.costUsd),
    t.conversationUsd === null ? null : `conversation: ${usd(t.conversationUsd)}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * The turns this page has seen, per learner, newest first. The drawer's feed is rebuilt on every navigation and its
 * replay comes from LearnPack, which never has them (Rigobot said them): the page keeps them until it is reloaded.
 */
export class TurnLog {
  private readonly byLearner = new Map<string, RigobotTurn[]>();
  constructor(private readonly max = 20) {}

  add(turn: RigobotTurn): void {
    this.byLearner.set(turn.learner, [turn, ...this.of(turn.learner)].slice(0, this.max));
  }

  of(learner: string): RigobotTurn[] {
    return this.byLearner.get(learner) ?? [];
  }
}
