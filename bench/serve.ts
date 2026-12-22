// The bench viewer: batches, gallery, runs, calibration and live runs, over bench/runs/<batch>/.
//   npx tsx bench/serve.ts   →  http://localhost:4174
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { join } from "node:path";
import { RUN_REF, runDirOf } from "./lib/batches.js";
import { readJson, writeJson } from "./lib/config.js";
import { benchIndex, runDetail, type Human } from "./lib/report.js";
import { buildViewer } from "./lib/viewer-build.js";

const PORT = Number(process.env.BENCH_PORT ?? 4174);
const CARD_FILE = /^cards\/[\w.-]+\.png$/;

const html = await buildViewer();

function send(res: ServerResponse, status: number, body: unknown, type = "application/json; charset=utf-8"): void {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  const parts = url.pathname.split("/").filter(Boolean);
  try {
    if (req.method === "GET" && url.pathname === "/") return send(res, 200, html, "text/html; charset=utf-8");
    if (req.method === "GET" && url.pathname === "/api/index") return send(res, 200, benchIndex());
    if (url.pathname === "/favicon.ico") return send(res, 204, "");

    // A run: /api/runs/<batch>/<run>[/human|/stop].
    const ref = parts.slice(2, 4).join("/");
    if (parts[0] === "api" && parts[1] === "runs" && RUN_REF.test(ref)) {
      if (req.method === "GET" && parts.length === 4) {
        const detail = runDetail(ref);
        return detail ? send(res, 200, detail) : send(res, 404, { error: "unknown run" });
      }
      // Writes require a custom header: a cross-site form can't send it without a preflight we never answer.
      if (req.method === "POST" && req.headers["x-bench"] !== "1") return send(res, 403, { error: "missing X-Bench header" });
      if (req.method === "POST" && parts[4] === "human") {
        const { itemId, verdict, note } = await readBody(req);
        const file = join(runDirOf(ref), "human.json");
        const human = readJson<Human>(file, {});
        if (verdict === "present" || verdict === "absent") human[String(itemId)] = { verdict, note: String(note ?? ""), at: new Date().toISOString() };
        else delete human[String(itemId)];
        writeJson(file, human);
        return send(res, 200, human);
      }
      if (req.method === "POST" && parts[4] === "stop") {
        writeFileSync(join(runDirOf(ref), "STOP"), new Date().toISOString());
        return send(res, 200, { stopping: ref });
      }
    }

    // Card screenshots: runs/<batch>/<run>/cards/<file>.png, the same relative path the static export uses.
    const cardRef = parts.slice(1, 3).join("/");
    if (req.method === "GET" && parts[0] === "runs" && RUN_REF.test(cardRef)) {
      const rel = parts.slice(3).join("/");
      const file = join(runDirOf(cardRef), rel);
      if (CARD_FILE.test(rel) && existsSync(file)) return send(res, 200, readFileSync(file), "image/png");
    }
    send(res, 404, { error: "not found" });
  } catch (err) {
    send(res, 500, { error: err instanceof Error ? err.message : String(err) });
  }
}).listen(PORT, "127.0.0.1", () => console.log(`bench viewer: http://localhost:${PORT}`));
