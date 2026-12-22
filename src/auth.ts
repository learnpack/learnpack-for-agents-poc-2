import { randomBytes, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { RequestHandler, Response } from "express";
import type { TutorKind } from "./domain/assistance.js";

const DATA_DIR = fileURLToPath(new URL("../data/", import.meta.url));
export const TUTOR_KEY_HEADER = "x-tutor-key";

/**
 * The two keys claude.ai's connectors carry, where each comes from: the environment wins, else its file in data/.
 * `npm run keys:rotate` replaces the files (scripts/keys-lib.ts).
 */
export const CONNECTOR_KEYS = {
  tutor: { env: "TUTOR_KEY", file: "tutor-key.txt" },
  studio: { env: "CREATOR_KEY", file: "creator-key.txt" },
} as const;

/** A new shared secret: 144 random bits, URL-safe (it travels in a connector's path). */
export function newKey(): string {
  return randomBytes(18).toString("base64url");
}

/** A shared secret from the environment, or generated once and kept in data/<file> (never printed by this module). */
function persistentKey(envName: string, file: string): string {
  const fromEnv = process.env[envName];
  if (fromEnv) return fromEnv;
  const path = DATA_DIR + file;
  try {
    return readFileSync(path, "utf-8").trim();
  } catch {
    const key = newKey();
    mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(path, key + "\n");
    return key;
  }
}

/**
 * Shared secret for the connector while the POC has no OAuth. From TUTOR_KEY, or generated once and
 * kept in data/tutor-key.txt. Accepted in the URL (`/mcp/<key>`, what claude.ai uses: custom header
 * names need Anthropic's approval there) or in the `x-tutor-key` header (scripts, other clients).
 */
export function tutorKey(): string {
  return persistentKey(CONNECTOR_KEYS.tutor.env, CONNECTOR_KEYS.tutor.file);
}

/**
 * Rigobot's own credential (an IntegrationClient of type tutor, in the model): from RIGOBOT_TUTOR_KEY, or generated
 * once and kept in data/rigobot-key.txt. Sent the same ways as the connector key. (POC: one key for every tenant;
 * in the model each tenant registers Rigobot with its own.)
 */
export function rigobotKey(): string {
  return persistentKey("RIGOBOT_TUTOR_KEY", "rigobot-key.txt");
}

/**
 * The creator's key: the studio's MCP server (/studio/mcp/<key>) and nothing else. From CREATOR_KEY, or generated
 * once and kept in data/creator-key.txt. It is not a tutor credential: /mcp refuses it, as /studio/mcp refuses
 * every tutor key. What the creator's agent may do comes from the staff session it passes, never from the key.
 */
export function creatorKey(): string {
  return persistentKey(CONNECTOR_KEYS.studio.env, CONNECTOR_KEYS.studio.file);
}

export const CREATOR_KEY_HEADER = "x-creator-key";

/** Lets through a request carrying the creator's key (in the URL or the `x-creator-key` header). */
export function requireCreatorKey(key: string): RequestHandler {
  return (req, res, next) => {
    if (sameSecret(String(req.params.key ?? req.headers[CREATOR_KEY_HEADER] ?? ""), key)) return next();
    res.status(401).json({ jsonrpc: "2.0", error: { code: -32001, message: `Missing or wrong key (use /studio/mcp/<key> or the ${CREATOR_KEY_HEADER} header)` }, id: null });
  };
}

/**
 * The credentials a tutor reaches LearnPack with, and the TutorKind each one is. A tutor's kind comes from its
 * credential, never from what it sends. The connector key is the one the learner adds to their own chat, so
 * it is the learner's own agent; Rigobot's key is a tutor the tenant registers, so `tenant_tutor`.
 */
export const TUTOR_CREDENTIALS = {
  connector_key: "learner_agent",
  rigobot_key: "tenant_tutor",
  /** The study web's demo identity (`?as=`): no tutor credential, so the same as the connector key. */
  web_demo: "learner_agent",
} as const satisfies Record<string, TutorKind>;

export type TutorCredential = keyof typeof TUTOR_CREDENTIALS;

export function tutorKindOf(credential: TutorCredential): TutorKind {
  return TUTOR_CREDENTIALS[credential];
}

/** The keys a tutor may present on /mcp, each with the credential it is. */
export type TutorKeys = Partial<Record<TutorCredential, string>>;

function sameSecret(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Which credential a presented key is, if any. Every key is compared, so the time doesn't say which one matched. */
export function credentialOfKey(given: string, keys: TutorKeys): TutorCredential | null {
  let found: TutorCredential | null = null;
  for (const [credential, key] of Object.entries(keys) as [TutorCredential, string | undefined][]) {
    if (key && sameSecret(given, key) && !found) found = credential;
  }
  return found;
}

/**
 * Lets through a request carrying one of `keys` and remembers which credential it was (`tutorCredentialOf(res)`).
 * Nothing else in the request says who the tutor is.
 */
export function requireTutorKey(keys: TutorKeys): RequestHandler {
  return (req, res, next) => {
    const credential = credentialOfKey(String(req.params.key ?? req.headers[TUTOR_KEY_HEADER] ?? ""), keys);
    if (credential) {
      res.locals.tutorCredential = credential;
      return next();
    }
    res.status(401).json({ jsonrpc: "2.0", error: { code: -32001, message: `Missing or wrong key (use /mcp/<key> or the ${TUTOR_KEY_HEADER} header)` }, id: null });
  };
}

/** The credential `requireTutorKey` accepted for this request. */
export function tutorCredentialOf(res: Response): TutorCredential {
  return res.locals.tutorCredential as TutorCredential;
}
