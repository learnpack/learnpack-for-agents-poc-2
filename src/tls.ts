import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { generate } from "selfsigned";

// TLS_DIR moves it (the rehearsal keeps its own copy, so data/ is only ever read).
const TLS_DIR = process.env.TLS_DIR ? join(process.env.TLS_DIR, "/") : fileURLToPath(new URL("../data/tls/", import.meta.url));

/**
 * Self-signed certificate for the local HTTPS listener, created once and reused.
 *
 * Why HTTPS on localhost: antivirus web shields (Avast, for example) inspect plain-HTTP loopback
 * traffic, recognise MCP requests (`/mcp` path, `mcp-protocol-version` header) and rewrite the
 * responses into invalid chunked framing. They can't read TLS, so the tunnel talks HTTPS to the origin.
 */
export async function localCertificate(): Promise<{ key: string; cert: string }> {
  try {
    return { key: await readFile(TLS_DIR + "key.pem", "utf-8"), cert: await readFile(TLS_DIR + "cert.pem", "utf-8") };
  } catch {
    const pems = await generate([{ name: "commonName", value: "localhost" }], { keySize: 2048, algorithm: "sha256" });
    await mkdir(TLS_DIR, { recursive: true });
    await writeFile(TLS_DIR + "key.pem", pems.private);
    await writeFile(TLS_DIR + "cert.pem", pems.cert);
    return { key: pems.private, cert: pems.cert };
  }
}
