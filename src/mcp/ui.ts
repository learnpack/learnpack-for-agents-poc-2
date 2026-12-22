import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { RESOURCE_MIME_TYPE, RESOURCE_URI_META_KEY, registerAppResource } from "@modelcontextprotocol/ext-apps/server";

const UI_DIST = fileURLToPath(new URL("../../dist/ui/", import.meta.url));

/**
 * MCP App views, built from ui/<name>/ into one self-contained HTML file each and loaded once at start.
 * The URI carries a hash of the HTML: hosts cache views by URI (claude.ai kept serving an old quiz card
 * after a rebuild), so a new build must mean a new URI.
 */
function loadView(name: string): { uri: string; html: string } {
  let html: string;
  try {
    html = readFileSync(`${UI_DIST}${name}.html`, "utf-8");
  } catch {
    html = `<!doctype html><p>View "${name}" is not built. Run npm run build:ui.</p>`;
  }
  const hash = createHash("sha256").update(html).digest("hex").slice(0, 10);
  return { uri: `ui://learnpack/${name}-${hash}.html`, html };
}

const LOADED = { progress: loadView("progress"), check: loadView("check"), note: loadView("note"), help: loadView("help") };

export const VIEWS = { progress: LOADED.progress.uri, check: LOADED.check.uri, note: LOADED.note.uri, help: LOADED.help.uri } as const;

/** Tool `_meta` that tells hosts supporting MCP Apps which view renders the result (both key styles). */
export function viewMeta(uri: string): Record<string, unknown> {
  return { ui: { resourceUri: uri }, [RESOURCE_URI_META_KEY]: uri };
}

export function registerViews(mcp: McpServer): void {
  for (const [name, { uri, html }] of Object.entries(LOADED)) {
    registerAppResource(mcp, `LearnPack ${name}`, uri, { description: `LearnPack ${name} view` }, async () => ({
      contents: [{ uri, mimeType: RESOURCE_MIME_TYPE, text: html }],
    }));
  }
}
