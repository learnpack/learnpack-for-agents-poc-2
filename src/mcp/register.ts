import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ToolAnnotations } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { CoreError, type LearningCore } from "../core/learning.js";
import type { CreatorToolName, ToolName } from "./catalog.js";
import { clientUi, type ClientUi } from "./client.js";
import { fail, type McpResult } from "./respond.js";
import type { McpCaller } from "./server.js";

/** Who each server was opened for: every tool call is logged with its tutor, whichever tool it is. */
const CALLERS = new WeakMap<McpServer, McpCaller>();

export function bindCaller(mcp: McpServer, caller: McpCaller): void {
  CALLERS.set(mcp, caller);
}

export const sessionArg = z.string().describe("The `session` returned by start_learning_session. Pass it on every call.");
export const unitArg = z.string().describe("Unit slug, as returned in next_actions or get_progress.");

type Shape = z.ZodRawShape;
type Args<S extends Shape> = z.infer<z.ZodObject<S>>;

export interface ToolDefinition<S extends Shape> {
  title: string;
  description: string;
  inputSchema: S;
  annotations?: ToolAnnotations;
  _meta?: Record<string, unknown>;
  handler: (args: Args<S>, core: LearningCore, client: { ui: ClientUi }) => McpResult | Promise<McpResult>;
}

/**
 * Registers a tool with the two cross-cutting concerns every tool shares:
 * - a CoreError becomes a `fail` envelope with its code and details (retrying the same call won't help);
 * - every call is written to the agent action log, which the "behind the scenes" panel streams live.
 */
export function registerTool<S extends Shape>(mcp: McpServer, core: LearningCore, name: ToolName | CreatorToolName, def: ToolDefinition<S>): void {
  mcp.registerTool(
    name,
    { title: def.title, description: def.description, inputSchema: def.inputSchema, annotations: def.annotations, _meta: def._meta },
    // The SDK infers handler args from the schema; the cast keeps this generic wrapper readable.
    (async (args: Args<S>) => {
      const started = Date.now();
      let res: McpResult;
      try {
        // Per call: the client's capabilities only exist after initialize.
        res = await def.handler(args, core, { ui: clientUi(mcp) });
      } catch (err) {
        if (!(err instanceof CoreError)) throw err;
        res = fail(err.message, { code: err.code, ...err.details });
      }
      audit(core, CALLERS.get(mcp), name, args as Record<string, unknown>, res, Date.now() - started);
      return res;
    }) as never,
  );
}

function audit(core: LearningCore, caller: McpCaller | undefined, tool: string, args: Record<string, unknown>, res: McpResult, durationMs: number): void {
  const body = res.structuredContent;
  let learnerId: string | null = null;
  let tenantId: string | null = null;
  const token = (args.session ?? args.session_token ?? body.session) as string | undefined;
  // The creator's calls are staff work: no learner, the tenant of their staff session, and the log names the
  // creator's credential. A tutor's call is in its learner's tenant.
  try {
    if (caller?.kind === "creator") {
      tenantId = typeof token === "string" ? core.resolveStaffSession(token).tenant.id : null;
    } else if (token) {
      const resolved = core.resolveSession(token);
      learnerId = resolved.learner.id;
      tenantId = resolved.tenant.id;
    }
  } catch {
    // An invalid or expired session: the call is logged without them.
  }
  const outcome = body.action_required ? `action_required:${String(body.action_required)}` : body.success ? "ok" : `fail:${String(body.code ?? "error")}`;
  const { session: _session, session_token: _token, ...safeArgs } = args;
  // The draft a creator's call made: the studio's feed keeps the call from other staff while it stays a draft.
  const draftId = (body.proposal as { id?: unknown } | undefined)?.id;
  const drafted = caller?.kind === "creator" && typeof draftId === "string" ? { proposal: draftId } : {};
  core.recordAgentAction({
    tool,
    learner_id: learnerId,
    args: caller?.kind === "creator" ? { ...withoutKeys(safeArgs), ...drafted } : safeArgs,
    outcome,
    next_actions: Array.isArray(body.next_actions) ? body.next_actions.map(withoutSession) : [],
    duration_ms: durationMs,
    tutor_kind: caller && caller.kind !== "creator" ? caller.tutorKind : null,
    tutor: caller?.credential ?? null,
    tenant_id: tenantId,
  });
}

/**
 * The log is read beyond the call (the panel, the studio's feed, the bench's exports): it never keeps answer keys
 * (a proposal's `accepted`, reserved material) nor a session token.
 */
function withoutKeys(args: Record<string, unknown>): Record<string, unknown> {
  if (!Array.isArray(args.questions)) return args;
  return {
    ...args,
    questions: args.questions.map((q) => {
      if (!q || typeof q !== "object") return q;
      const { accepted, ...rest } = q as Record<string, unknown>;
      return accepted === undefined ? rest : { ...rest, accepted: "withheld" };
    }),
  };
}

function withoutSession(action: unknown): unknown {
  if (!action || typeof action !== "object") return action;
  const a = action as { args_hint?: unknown };
  if (!a.args_hint || typeof a.args_hint !== "object") return action;
  const { session: _session, session_token: _token, ...hint } = a.args_hint as Record<string, unknown>;
  return { ...a, args_hint: hint };
}
