// Smoke test against a running server: lists tools, calls them and reads app resources.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { CREATOR_KEY_HEADER, creatorKey, TUTOR_KEY_HEADER, tutorKey } from "../src/auth.js";

// The local HTTPS origin uses a self-signed certificate (src/tls.ts).
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

const url = new URL(process.argv[2] ?? "https://localhost:3443/mcp");
const client = new Client({ name: "smoke", version: "0.0.0" });
await client.connect(new StreamableHTTPClientTransport(url, { requestInit: { headers: { [TUTOR_KEY_HEADER]: tutorKey() } } }));

const { tools } = await client.listTools();
console.log("tools:", tools.map((t) => `${t.name}${t._meta?.ui ? " [ui]" : ""}`).join(", "));

const { resources } = client.getServerCapabilities()?.resources ? await client.listResources() : { resources: [] };
for (const r of resources) {
  const read = await client.readResource({ uri: r.uri });
  const c = read.contents[0] as { mimeType?: string; text?: string };
  console.log("resource:", r.uri, c.mimeType, `${c.text?.length ?? 0} chars`);
}

for (const name of process.argv.slice(3)) {
  const res = await client.callTool({ name, arguments: {} });
  console.log(`call ${name}:`, JSON.stringify(res.structuredContent ?? res.content).slice(0, 400));
}
await client.close();

// A second connection: the creator's studio server, with its own key. It lists only the creator's tools.
const studioUrl = new URL(url.pathname.replace(/\/mcp(\/.*)?$/, "/studio/mcp"), url);
const studio = new Client({ name: "smoke-studio", version: "0.0.0" });
await studio.connect(new StreamableHTTPClientTransport(studioUrl, { requestInit: { headers: { [CREATOR_KEY_HEADER]: creatorKey() } } }));
console.log("studio tools:", (await studio.listTools()).tools.map((t) => t.name).join(", "));
await studio.close();

// The REST adapter for the 4Geeks study UI (local HTTP only).
const web = process.env.WEB_URL ?? "http://localhost:3100";
const me = (await (await fetch(`${web}/api/me`)).json()) as { primary?: { title: string; next?: { reason: string } }; in_progress: unknown[]; completed: unknown[] };
console.log("rest /api/me:", me.primary?.title, "→", me.primary?.next?.reason, `(+${me.in_progress.length} en curso, ${me.completed.length} terminados)`);

// Real 4Geeks content: a project to deliver, and a package image served by version. Reads only: nothing is recorded.
const project = (await (await fetch(`${web}/api/programs/ai-engineering/units/ai-eng-milestone-rag-knowledge-base`)).json()) as { unit?: { kind: string; project?: { criteria: unknown[] } } };
console.log("rest project:", project.unit?.kind, `${project.unit?.project?.criteria.length ?? 0} criterios`);
const lesson = (await (await fetch(`${web}/api/programs/ai-engineering/units/welcome-to-rag`)).json()) as { unit?: { content: string } };
const src = lesson.unit?.content.match(/\]\((\/api\/assets\/[^)]+)\)/)?.[1];
const image = src ? await fetch(`${web}${src}`) : null;
console.log("rest image:", src ?? "(none)", image ? `${image.status} ${image.headers.get("content-type")}` : "");
