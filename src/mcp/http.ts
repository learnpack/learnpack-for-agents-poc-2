import express, { type Express } from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { requireTutorKey, tutorCredentialOf, tutorKindOf, type TutorKeys } from "../auth.js";
import type { LearningCore } from "../core/learning.js";
import { createMcpServer } from "./server.js";

/**
 * /mcp over Streamable HTTP, stateless: one server + transport per request.
 * The key a request carries says which tutor it is (the connector, Rigobot), and so its TutorKind.
 */
export function mcpHttpApp(core: LearningCore, keys: TutorKeys): Express {
  const app = express();
  // What the tunnel exposes: no hint of the software behind it.
  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));

  app.post(["/mcp", "/mcp/:key"], requireTutorKey(keys), async (req, res) => {
    const credential = tutorCredentialOf(res);
    const mcp = createMcpServer(core, { tutorKind: tutorKindOf(credential), credential });
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    try {
      await mcp.connect(transport);
      await transport.handleRequest(req, res, req.body);
      res.on("finish", () => void mcp.close());
    } catch (err) {
      console.error("[mcp] request error:", err);
      if (!res.headersSent) res.status(500).json({ error: "Internal server error" });
    }
  });

  app.all(["/mcp", "/mcp/:key"], (_req, res) => {
    res.status(405).json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed" }, id: null });
  });

  return app;
}
