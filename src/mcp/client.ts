import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { getUiCapability, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";

/**
 * Whether the learner sees our cards: `cards` and `text` come from what the client declared on connect;
 * `unknown` when nothing was declared (e.g. stateless HTTP, where each request gets a fresh server).
 */
export type ClientUi = "cards" | "text" | "unknown";

// CLIENT_UI stands in for the declaration: the bench plays a host that shows cards through a tutor
// client that may not declare it.
const OVERRIDE = process.env.CLIENT_UI;

export function clientUi(mcp: McpServer): ClientUi {
  if (OVERRIDE === "cards" || OVERRIDE === "text") return OVERRIDE;
  const capabilities = mcp.server.getClientCapabilities();
  if (!capabilities) return "unknown";
  return getUiCapability(capabilities)?.mimeTypes?.includes(RESOURCE_MIME_TYPE) ? "cards" : "text";
}
