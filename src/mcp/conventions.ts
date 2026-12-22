import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";

/** Bump when the agent-facing contract changes. The content hash invalidates caches even if you forget. */
export const CONVENTIONS_VERSION = "7.6";

// TUTOR_CONVENTIONS points to another conventions file: the bench compares versions this way.
const OVERRIDE = process.env.TUTOR_CONVENTIONS;
const CONTENT = readFileSync(OVERRIDE ?? fileURLToPath(new URL("./conventions/tutor.md", import.meta.url)), "utf-8");
const LABEL = OVERRIDE ? basename(OVERRIDE, ".md") : CONVENTIONS_VERSION;

export const CONVENTIONS = {
  version: `${LABEL}+${createHash("sha256").update(CONTENT).digest("hex").slice(0, 12)}`,
  content: CONTENT,
};
