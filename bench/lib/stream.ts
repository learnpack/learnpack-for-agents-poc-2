// Helpers for Claude Code's stream-json output (claude -p --output-format stream-json --verbose).

export type StreamEvent = Record<string, any>;

export function parseLine(line: string): StreamEvent | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed) as StreamEvent;
  } catch {
    return { type: "unparsed", raw: trimmed };
  }
}

export function isInit(event: StreamEvent | null): boolean {
  return event?.type === "system" && event.subtype === "init";
}

export function isResult(event: StreamEvent | null): boolean {
  return event?.type === "result";
}

export function toolUses(event: StreamEvent | null): { id: string; name: string; input: Record<string, unknown> }[] {
  if (event?.type !== "assistant") return [];
  return (event.message?.content ?? []).filter((b: StreamEvent) => b.type === "tool_use");
}

export function toolResults(event: StreamEvent | null): { tool_use_id: string; content: unknown; is_error?: boolean }[] {
  if (event?.type !== "user") return [];
  const content = event.message?.content;
  return Array.isArray(content) ? content.filter((b: StreamEvent) => b.type === "tool_result") : [];
}

export function assistantText(event: StreamEvent | null): string {
  if (event?.type !== "assistant" || event.parent_tool_use_id) return "";
  return (event.message?.content ?? [])
    .filter((b: StreamEvent) => b.type === "text")
    .map((b: StreamEvent) => b.text as string)
    .join("\n");
}

/** A tool_result's content as plain text (MCP results arrive as text blocks). */
export function resultText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map((c) => (typeof c === "string" ? c : (c?.text ?? ""))).join("\n");
  return "";
}

export interface Usage {
  input: number;
  output: number;
  cacheRead: number;
  cacheCreation: number;
}

/** Assistant events repeat the same message (one per content block): count usage once per message id. */
export class UsageCounter {
  private seen = new Set<string>();
  totals: Usage = { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 };

  add(event: StreamEvent | null): void {
    if (event?.type !== "assistant" || event.parent_tool_use_id) return;
    const { id, usage } = event.message ?? {};
    if (!usage || !id || this.seen.has(id)) return;
    this.seen.add(id);
    this.totals.input += usage.input_tokens ?? 0;
    this.totals.output += usage.output_tokens ?? 0;
    this.totals.cacheRead += usage.cache_read_input_tokens ?? 0;
    this.totals.cacheCreation += usage.cache_creation_input_tokens ?? 0;
  }
}
