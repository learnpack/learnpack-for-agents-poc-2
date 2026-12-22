// First: .env, before any module reads process.env.
import "./env.js";
import { createServer } from "node:https";
import express from "express";
import { rigobotRouter } from "../rigobot/router.js";
import { CREATOR_KEY_HEADER, creatorKey, rigobotKey, TUTOR_KEY_HEADER, tutorKey } from "./auth.js";
import { boot } from "./boot.js";
import { apiRouter } from "./http/api.js";
import { studioApiRouter } from "./http/studio.js";
import { webPage } from "./http/web.js";
import { mcpHttpApp } from "./mcp/http.js";
import { studioHttpApp } from "./mcp/studio.js";
import { localCertificate } from "./tls.js";

const HTTP_PORT = Number(process.env.PORT ?? 3100);
const HTTPS_PORT = Number(process.env.HTTPS_PORT ?? 3443);

const core = await boot();
const key = tutorKey();
const rigobot = rigobotKey();
const creator = creatorKey();

// The HTTPS origin (what the tunnel exposes) takes only the connector's key. Rigobot runs in this process and
// reaches /mcp on the local web origin, so its key is accepted there only (RIGOBOT_ON_HTTPS=1 if it ever moves out).
const app = mcpHttpApp(core, { connector_key: key, ...(process.env.RIGOBOT_ON_HTTPS === "1" ? { rigobot_key: rigobot } : {}) });
const localMcp = mcpHttpApp(core, { connector_key: key, rigobot_key: rigobot });
// The creator's studio server: its own path and key on both origins (claude.ai reaches it through the tunnel). The
// tutor's /mcp refuses the creator's key, and /studio/mcp every tutor key.
const studio = studioHttpApp(core, creator);
for (const origin of [app, localMcp]) {
  origin.get("/health", (_req, res) => {
    res.json({ ok: true });
  });
  origin.use(studio);
}

// The 4Geeks study UI and its REST API: plain HTTP on this machine only. Identity is demo-grade
// (?as=<learner>), so they stay off the HTTPS origin that the tunnel exposes. /mcp works here too.
const web = express();
web.disable("x-powered-by");
web.use(express.json({ limit: "1mb" }));
// The studio (#/studio): staff sessions picked in the web, same demo-grade identity and same local-only origin.
web.use("/api/studio", studioApiRouter(core));
web.use("/api", apiRouter(core));
// Rigobot, embedded in the study UI: an external system that reaches LearnPack only through /mcp, with its own key.
web.use("/rigobot", rigobotRouter({ learnpackMcpUrl: process.env.RIGOBOT_LEARNPACK_MCP_URL ?? `http://127.0.0.1:${HTTP_PORT}/mcp`, tutorKey: rigobot }));
web.get("/favicon.ico", (_req, res) => {
  res.status(204).end();
});
web.get("/", (_req, res) => {
  res.type("html").set("cache-control", "no-store").send(webPage());
});
web.use(localMcp);
const webServer = web.listen(HTTP_PORT, "127.0.0.1", () => {
  console.log(`web:   http://localhost:${HTTP_PORT}  (4Geeks study UI, local only)`);
});
// Publishing a version writes to git synchronously for a couple of seconds: an idle keep-alive socket must outlive
// that, or the browser's next request can land on a socket the server is closing.
webServer.keepAliveTimeout = 30_000;
const httpsServer = createServer(await localCertificate(), app);
// The same on the tunnel's origin: cloudflared pools its connections here for up to 90 s, and accepting a version
// holds the event loop for seconds. A socket Node closes under it would reach claude.ai as a 502.
httpsServer.keepAliveTimeout = 95_000;
httpsServer.headersTimeout = 96_000;
httpsServer.listen(HTTPS_PORT, () => {
  console.log(`https: https://localhost:${HTTPS_PORT}/mcp  (tunnel origin)`);
  console.log(`connector URL:  https://<tunnel>/mcp/${key}   (or header ${TUTOR_KEY_HEADER}: ${key})`);
  console.log(`studio URL:     https://<tunnel>/studio/mcp/${creator}   (or header ${CREATOR_KEY_HEADER}: ${creator})`);
});
