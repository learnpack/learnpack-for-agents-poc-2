// The Rigobot arm: the tenant's embedded tutor, headless, in this process, against the run's own core. It reaches
// LearnPack as in production, through the public MCP server with its own credential (tenant_tutor), only over an
// in-memory transport instead of HTTP: no port, no key file. Rigobot keeps no conversation, so the arm keeps it.
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { LanguageModel } from "ai";
import { LearnPackRefused, type ChatMessage, type RespondResult } from "../../rigobot/agent.js";
import { createHeadlessRigobot, type HeadlessRigobot } from "../../rigobot/headless.js";
import type { LearnPackConnection } from "../../rigobot/learnpack.js";
import { modelSettingsFromEnv } from "../../rigobot/settings.js";
import type { LearningCore } from "../../src/core/learning.js";
import { createMcpServer } from "../../src/mcp/server.js";
import type { Variant } from "./scenario.js";
import type { ToolCall } from "./tutor.js";
import { TOOL_PREFIX, type ArmTurn, type TutorArm } from "./tutor-arm.js";

/** Why the arm can't talk to a model, or null: checked before a run (or a batch) spends anything. */
export function rigobotKeyIssue(env: NodeJS.ProcessEnv = process.env): string | null {
  return modelSettingsFromEnv(env) ? null : "The rigobot arm needs a model key: set OPENROUTER_API_KEY (or RIGOBOT_MODEL_API_KEY) in the environment.";
}

/**
 * What LearnPack's MCP server reads from the environment, where a stdio server gets the variant's values (tutor.ts).
 * The in-process one shares the bench's: set in the shell, any of them would change what Rigobot is served while the
 * run records the variant's.
 */
const SERVER_OVERRIDES = ["TUTOR_CONVENTIONS", "DISCOVERY_PATH", "CLIENT_UI"];

/** Why a Rigobot run can't start in this environment (a server override set, no model key), or null. */
export function rigobotEnvIssue(env: NodeJS.ProcessEnv = process.env): string | null {
  const set = SERVER_OVERRIDES.filter((k) => env[k]);
  if (set.length) return `The rigobot arm shares this process's MCP server, which would read ${set.join(", ")} from the environment: unset ${set.length === 1 ? "it" : "them"} (the variant decides).`;
  return rigobotKeyIssue(env);
}

/** LearnPack's MCP server over this run's core, as Rigobot's credential sees it; one server per connection. */
export function inProcessLearnPack(core: LearningCore): LearnPackConnection {
  return {
    mcpUrl: "in-process",
    tutorKey: "",
    transport: () => {
      const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
      // Messages the client sends before the server is connected wait in the transport's queue.
      void createMcpServer(core, { tutorKind: "tenant_tutor", credential: "rigobot_key" }).connect(serverSide);
      return clientSide;
    },
  };
}

/**
 * Rigobot's codes for a provider that stops answering for a while (rate limit, credit run out): like Claude's usage
 * limit, the run is retried rather than kept as an error.
 */
const PROVIDER_LIMITS = ["model_rate_limited", "model_out_of_credit"];

export class RigobotArm implements TutorArm {
  private readonly history: ChatMessage[] = [];
  private offered: string[] | undefined;

  private constructor(
    private readonly rigobot: HeadlessRigobot,
    private readonly opts: { sessionToken: string; unit?: string; turnTimeoutMs: number },
  ) {}

  /**
   * The model is the variant's (RIGOBOT_MODEL); the key, the environment's. Without a key it fails here, with the
   * reason, rather than on the first message.
   */
  static create(opts: {
    core: LearningCore;
    variant: Variant;
    sessionToken: string;
    unit?: string;
    turnTimeoutMs: number;
    env?: NodeJS.ProcessEnv;
    /** Another model (tests): no key needed. */
    model?: () => LanguageModel;
  }): RigobotArm {
    const env = { ...(opts.env ?? process.env), RIGOBOT_MODEL: opts.variant.tutor.model };
    if (!opts.model) {
      const issue = rigobotKeyIssue(env);
      if (issue) throw new Error(issue);
    }
    const rigobot = createHeadlessRigobot({ learnpack: inProcessLearnPack(opts.core), env, model: opts.model });
    return new RigobotArm(rigobot, { sessionToken: opts.sessionToken, unit: opts.unit, turnTimeoutMs: opts.turnTimeoutMs });
  }

  async turn(input: { message: string; context: string | null; turn: number }): Promise<ArmTurn> {
    this.history.push({ role: "user", content: input.message });
    const started = Date.now();
    const signal = AbortSignal.timeout(this.opts.turnTimeoutMs);
    const timedOut = `turn timed out after ${this.opts.turnTimeoutMs} ms`;
    let out: RespondResult;
    try {
      out = await this.rigobot.respond({
        sessionToken: this.opts.sessionToken,
        messages: [...this.history],
        // The lesson open next to the chat, as the study web sends it.
        unit: this.opts.unit,
        context: input.context ? [input.context] : undefined,
        signal,
      });
    } catch (err) {
      // LearnPack refusing the session, or the timeout firing outside the model's stream (in a tool call, say).
      const error = signal.aborted ? timedOut : err instanceof LearnPackRefused ? `LearnPack refused the session: ${err.outcome}` : null;
      if (!error) throw err;
      return { text: "", tools: [], costUsd: 0, durationMs: Date.now() - started, error };
    }
    this.offered = out.tools.map((t) => `${TOOL_PREFIX}${t}`);
    this.history.push({ role: "assistant", content: out.text || "…" });
    const tools = toolCallsOf(out);
    // The model's stream ends quietly when its signal fires: without this, a cut turn would read as a whole one.
    const error = out.error ?? (signal.aborted ? timedOut : undefined);
    return {
      text: out.text,
      tools,
      recorded: withoutSessionToken(tools, this.opts.sessionToken),
      costUsd: out.costUsd ?? 0,
      durationMs: Date.now() - started,
      error,
      usageLimit: error !== undefined && PROVIDER_LIMITS.includes(error),
    };
  }

  tools(): string[] | undefined {
    return this.offered;
  }

  async close(): Promise<void> {}
}

/**
 * Rigobot's tool calls in the shape the card host and the evaluation read (Claude's): our names, the envelope as
 * JSON text. A call that showed a card takes the card's arguments, which carry the session Rigobot added (the card
 * reads it there); the model's own arguments never had it.
 */
export function toolCallsOf(out: Pick<RespondResult, "toolCalls" | "cards">): ToolCall[] {
  const cards = new Map(out.cards.map((c) => [c.id, c]));
  return out.toolCalls.map((c) => ({
    id: c.id,
    name: `${TOOL_PREFIX}${c.name}`,
    input: cards.get(c.id)?.input ?? c.input,
    result: c.result ? JSON.stringify(c.result, null, 2) : "",
    isError: c.outcome.startsWith("fail:"),
  }));
}

/**
 * The calls as the run records them: the learner's session nowhere, as in Rigobot's own transcripts. The card's
 * arguments carry it, and so do LearnPack's results (next_actions' args_hint); only the card host needs it.
 */
export function withoutSessionToken(calls: ToolCall[], sessionToken: string): ToolCall[] {
  if (!sessionToken) return calls;
  return JSON.parse(JSON.stringify(calls).replaceAll(sessionToken, "<session>")) as ToolCall[];
}
