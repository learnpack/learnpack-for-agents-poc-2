import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { mcpHttpApp } from "../src/mcp/http.js";
import { studioHttpApp } from "../src/mcp/studio.js";
import { seededCore } from "./helpers.js";

const servers: { close: () => void }[] = [];
afterEach(() => {
  for (const s of servers.splice(0)) s.close();
});

describe("the origin the tunnel exposes", () => {
  it("doesn't say what software answers: no x-powered-by on a 404, a refused key or the studio", async () => {
    const core = await seededCore();
    // Mounted as src/server.ts does: the tutor's /mcp with the studio's /studio/mcp on the same origin.
    const app = mcpHttpApp(core, { connector_key: "connector-test-key" });
    app.use(studioHttpApp(core, "creator-test-key"));
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    servers.push(server);
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    const post = { method: "POST", headers: { "content-type": "application/json" }, body: "{}" };
    for (const res of [await fetch(`${url}/`), await fetch(`${url}/mcp/wrong-key`, post), await fetch(`${url}/studio/mcp/wrong-key`, post)]) {
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.headers.get("x-powered-by")).toBeNull();
    }
  });
});
