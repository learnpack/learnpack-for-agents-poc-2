import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const WEB = fileURLToPath(new URL("../../dist/web.html", import.meta.url));

/** The study UI, built from web/ into one file by scripts/build-ui.mjs. Read per request so a rebuild shows up. */
export function webPage(): string {
  try {
    return readFileSync(WEB, "utf-8");
  } catch {
    return "<!doctype html><p>The web UI is not built. Run npm run build:ui.</p>";
  }
}
