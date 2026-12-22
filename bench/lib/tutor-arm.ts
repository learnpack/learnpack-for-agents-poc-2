// The tutor under test, as the run loop drives it. Two arms: Claude Code headless with our MCP server over stdio
// (tutor.ts), and Rigobot in this process (tutor-rigobot.ts). Whatever the arm, its tool calls reach the card host
// in the same shape, so the student sees the same cards.
import type { RunConfig } from "./config.js";
import type { Variant } from "./scenario.js";
import type { StreamEvent } from "./stream.js";
import { runTutorTurn, type ToolCall } from "./tutor.js";

/** How the bench names our tools, whatever the arm: as Claude Code lists an MCP server's. */
export const TOOL_PREFIX = "mcp__learnpack__";

export interface ArmTurn {
  text: string;
  tools: ToolCall[];
  /** The same calls as the run keeps them, when they differ from what the cards need (no session token in them). */
  recorded?: ToolCall[];
  costUsd: number;
  durationMs: number;
  /** What ended the turn badly (a usage limit included: run.ts tells it apart). */
  error?: string;
  /** The error is the provider's quota or rate limit, in the arm's words: the run is retried, never kept. */
  usageLimit?: boolean;
}

export interface TutorArm {
  /** One student message, with what a card told the model since the last one (null: nothing). */
  turn(input: { message: string; context: string | null; turn: number }): Promise<ArmTurn>;
  /** The tools the tutor's model was offered in its last turn, as the bench names them; undefined: it never said. */
  tools(): string[] | undefined;
  close(): Promise<void>;
}

/** The pinned Claude Code, one process per turn, resuming the same session (see runTutorTurn). */
export class ClaudeArm implements TutorArm {
  private init: StreamEvent | undefined;

  constructor(private readonly opts: { config: RunConfig; variant: Variant; runDir: string; wsDir: string; mcpConfig: string; sessionId: string }) {}

  async turn(input: { message: string; context: string | null; turn: number }): Promise<ArmTurn> {
    // What the card told the model goes with the next message, as a chat app that shows cards sends it.
    const message = input.context ? `<app_context app="LearnPack Tutor">\n${input.context}\n</app_context>\n\n${input.message}` : input.message;
    const t = await runTutorTurn({ ...this.opts, first: input.turn === 0, message, turn: input.turn });
    this.init = t.init;
    return { text: t.text, tools: t.tools, costUsd: t.costUsd, durationMs: t.durationMs, error: t.error };
  }

  tools(): string[] | undefined {
    return this.init?.tools as string[] | undefined;
  }

  async close(): Promise<void> {}
}
