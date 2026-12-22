// Rigobot's only door to LearnPack: its public MCP server, with Rigobot's own credential. Whatever Rigobot needs from
// LearnPack it gets here, the same way any tutor would: no imports from LearnPack's code.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { CallToolResult, Tool } from "@modelcontextprotocol/sdk/types.js";
import { EXTENSION_ID, RESOURCE_MIME_TYPE, RESOURCE_URI_META_KEY } from "@modelcontextprotocol/ext-apps/server";

/** The header LearnPack reads a tutor's key from (published with the MCP endpoint). */
const KEY_HEADER = "x-tutor-key";

export interface LearnPackConnection {
  /** LearnPack's MCP endpoint, e.g. http://127.0.0.1:3100/mcp. */
  mcpUrl: string;
  /** Rigobot's credential at LearnPack. It is what makes Rigobot a `tenant_tutor` there. */
  tutorKey: string;
  /** Another transport (tests); by default Streamable HTTP to `mcpUrl` with the key in a header. */
  transport?: () => Transport;
}

export type Body = Record<string, any>;

/** A tool result as LearnPack sends it: our envelope is in `structuredContent`, and as JSON text in `content`. */
export type ToolResult = CallToolResult & { structuredContent?: Body };

/** One MCP session with LearnPack, for one learner turn or one card call. */
export class LearnPackClient {
  private constructor(private readonly client: Client) {}

  static async open(connection: LearnPackConnection): Promise<LearnPackClient> {
    const client = new Client(
      { name: "rigobot", version: "0.1.0" },
      // Rigobot's chat shows MCP App cards, so it says so on connect, as any host would.
      { capabilities: { extensions: { [EXTENSION_ID]: { mimeTypes: [RESOURCE_MIME_TYPE] } } } as never },
    );
    const transport =
      connection.transport?.() ??
      new StreamableHTTPClientTransport(new URL(connection.mcpUrl), { requestInit: { headers: { [KEY_HEADER]: connection.tutorKey } } });
    await client.connect(transport);
    return new LearnPackClient(client);
  }

  /** Every tool LearnPack lists, the ones only a card may call included. */
  async tools(): Promise<Tool[]> {
    return (await this.client.listTools()).tools;
  }

  /** The tools the model may call: the ones LearnPack lists, without those only a card may call. */
  async modelTools(): Promise<Tool[]> {
    return (await this.tools()).filter((t) => {
      const visibility = (t._meta?.ui as { visibility?: string[] } | undefined)?.visibility;
      return !visibility || visibility.includes("model");
    });
  }

  async callTool(name: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<ToolResult> {
    return (await this.client.callTool({ name, arguments: args }, undefined, { signal })) as ToolResult;
  }

  /** A card's HTML (an MCP App resource). */
  async readResource(uri: string): Promise<{ uri: string; mimeType?: string; text: string } | null> {
    const { contents } = await this.client.readResource({ uri });
    const html = contents.find((c) => "text" in c && typeof c.text === "string");
    return html && "text" in html ? { uri: html.uri, mimeType: html.mimeType, text: html.text as string } : null;
  }

  async close(): Promise<void> {
    await this.client.close().catch(() => undefined);
  }
}

/** Opens a session, runs `work` and always closes it. */
export async function withLearnPack<T>(connection: LearnPackConnection, work: (lp: LearnPackClient) => Promise<T>): Promise<T> {
  const lp = await LearnPackClient.open(connection);
  try {
    return await work(lp);
  } finally {
    await lp.close();
  }
}

/** The card a tool shows its result in, if it has one (both key styles of MCP Apps). */
export function cardUriOf(tool: Tool): string | null {
  const meta = tool._meta as Body | undefined;
  const uri = meta?.ui?.resourceUri ?? meta?.[RESOURCE_URI_META_KEY];
  return typeof uri === "string" ? uri : null;
}

/** What a LearnPack result was, in one word: ok, a gate, or a failure (the same reading every tutor does). */
export function outcomeOf(result: ToolResult): string {
  const body = result.structuredContent ?? {};
  if (body.action_required) return `action_required:${String(body.action_required)}`;
  if (body.success === true) return "ok";
  return `fail:${String(body.code ?? (result.isError ? "error" : "unknown"))}`;
}

/** The text the model reads from a result: LearnPack's envelope, as JSON. */
export function textOf(result: ToolResult): string {
  return result.content
    .map((c) => (c.type === "text" ? c.text : ""))
    .filter(Boolean)
    .join("\n");
}
