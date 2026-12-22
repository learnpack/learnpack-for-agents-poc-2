// Response envelope:
// - ok: always carries `warnings` (what did NOT happen) and `next_actions` (the graph edges);
// - fail: hard error, retrying the same call won't help, so no next_actions;
// - actionRequired: a gate; someone other than the agent decides, next_actions say how to continue.
// Difference: the payload also goes in `structuredContent`, which is what MCP App views receive.

export type NextActionPriority = "required" | "recommended" | "optional";

export type NextAction = {
  tool: string;
  reason: string;
  args_hint?: Record<string, unknown>;
  priority?: NextActionPriority;
};

export type McpWarning = {
  code: string;
  message: string;
};

export type McpSideEffect = {
  kind: string;
  summary: string;
};

/** Optional research menu before a consequential step: judgment (`think`) first, then tools. Never blocks. */
export type DiscoveryPathThinkItem = {
  kind: "think";
  id: string;
  title: string;
  why: string;
  look_for: string[];
};

export type DiscoveryPathToolItem = {
  kind: "tool";
  id: string;
  tool: string;
  why: string;
  look_for: string[];
  available: boolean;
  hint?: string;
};

export type DiscoveryPathItem = DiscoveryPathThinkItem | DiscoveryPathToolItem;

export type DiscoveryPath = {
  goal: string;
  items: DiscoveryPathItem[];
  non_effects: string[];
};

export type McpResult = {
  content: [{ type: "text"; text: string }];
  structuredContent: Record<string, unknown>;
  isError?: true;
};

export function assertCatalogToolNames(
  toolNames: string[],
  catalogNames: ReadonlySet<string> | readonly string[],
): { ok: true } | { ok: false; unknown: string[] } {
  const set = catalogNames instanceof Set ? catalogNames : new Set(catalogNames);
  const unknown = [...new Set(toolNames.filter((t) => !set.has(t)))];
  return unknown.length === 0 ? { ok: true } : { ok: false, unknown };
}

function result(body: Record<string, unknown>, isError?: true): McpResult {
  const r: McpResult = { content: [{ type: "text", text: JSON.stringify(body, null, 2) }], structuredContent: body };
  if (isError) r.isError = true;
  return r;
}

export function ok(
  payload: Record<string, unknown>,
  options?: { next_actions?: NextAction[]; warnings?: McpWarning[]; side_effects?: McpSideEffect[] },
): McpResult {
  const body: Record<string, unknown> = {
    success: true,
    ...payload,
    warnings: options?.warnings ?? [],
    next_actions: options?.next_actions ?? [],
  };
  if (options?.side_effects) body.side_effects = options.side_effects;
  return result(body);
}

export function fail(message: string, details?: Record<string, unknown>): McpResult {
  return result({ success: false, message, ...(details ?? {}) }, true);
}

export function actionRequired(payload: Record<string, unknown> & { action_required: string }, next_actions: NextAction[] = []): McpResult {
  return result({ ...payload, warnings: Array.isArray(payload.warnings) ? payload.warnings : [], next_actions });
}
