// A fetch for this machine's HTTPS origin only (the one the tunnel exposes), which uses the server's self-signed
// certificate: the demo and the rehearsal list the connectors' tools there, as claude.ai reaches them, without turning
// certificate checks off for the whole process. Streams the body, so the MCP client's SSE works through it.
import { request } from "node:https";
import { Readable } from "node:stream";

const LOOPBACK = new Set(["127.0.0.1", "localhost", "[::1]"]);

export function localHttpsFetch(input: string | URL, init: RequestInit = {}): Promise<Response> {
  const url = new URL(input);
  if (url.protocol !== "https:" || !LOOPBACK.has(url.hostname)) return Promise.reject(new Error(`localHttpsFetch is for this machine only, not ${url.host}`));
  return new Promise((resolve, reject) => {
    const req = request(url, { method: init.method ?? "GET", headers: Object.fromEntries(new Headers(init.headers)), rejectUnauthorized: false }, (res) => {
      const headers = new Headers();
      for (const [name, value] of Object.entries(res.headers)) for (const v of [value ?? []].flat()) headers.append(name, v);
      const status = res.statusCode ?? 500;
      const empty = status === 204 || status === 304 || init.method === "HEAD";
      if (empty) res.resume();
      resolve(new Response(empty ? null : (Readable.toWeb(res) as ReadableStream<Uint8Array>), { status, statusText: res.statusMessage, headers }));
    });
    req.on("error", reject);
    init.signal?.addEventListener("abort", () => req.destroy(new Error("aborted")), { once: true });
    const body = init.body;
    if (body === undefined || body === null) req.end();
    else if (typeof body === "string" || body instanceof Uint8Array) req.end(body);
    else req.destroy(new Error("localHttpsFetch sends string or byte bodies only"));
  });
}
