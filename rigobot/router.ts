// Rigobot's HTTP face for the chat embedded in the study web: the conversation (streamed as server-sent events), and
// what its MCP App cards need (a tool call, a card's HTML). LearnPack's composition root mounts it under /rigobot;
// everything Rigobot does at LearnPack goes through its own MCP client, with its own key.
import express, { Router, type Request, type Response } from "express";
import type { LanguageModel } from "ai";
import { CardCallRefused, createRigobot, LearnPackRefused, RigobotNotConfigured, type ChatMessage, type Rigobot, type RigobotEvent } from "./agent.js";
import type { LearnPackConnection } from "./learnpack.js";
import { openAICompatibleModel } from "./model.js";
import { maxStepsFromEnv, modelSettingsFromEnv } from "./settings.js";
import { notFoundPage, transcriptListPage, transcriptPage } from "./transcripts-page.js";
import { conversationIdOf, DEFAULT_TRANSCRIPTS_DIR, devTranscriptsOn, isConversationId, TranscriptStore } from "./transcripts.js";

export interface RigobotRouterOptions {
  /** LearnPack's MCP endpoint (in the same process: its plain HTTP origin). */
  learnpackMcpUrl: string;
  /** Rigobot's credential at LearnPack. */
  tutorKey: string;
  /** Read once, when the router is made (default: process.env). */
  env?: NodeJS.ProcessEnv;
  /** Another model (tests): overrides the one in the environment. */
  model?: (() => LanguageModel) | null;
  /** Another way to reach LearnPack (tests). */
  transport?: LearnPackConnection["transport"];
  /** Where dev transcripts go when RIGOBOT_DEV_TRANSCRIPTS=1 (tests); else RIGOBOT_TRANSCRIPTS_DIR, else data/rigobot/transcripts. */
  transcriptsDir?: string;
}

const MAX_MESSAGES = 40;
const MAX_MESSAGE_CHARS = 8_000;
const MAX_CONTEXT = 5;
const MAX_PERSONA_CHARS = 40;

export function rigobotRouter(options: RigobotRouterOptions): Router {
  const env = options.env ?? process.env;
  const settings = modelSettingsFromEnv(env);
  const model = options.model !== undefined ? options.model : settings ? openAICompatibleModel(settings) : null;
  // Dev only: Rigobot keeps each turn in its own store, for whoever runs it to review (never in LearnPack).
  const transcripts = devTranscriptsOn(env) ? new TranscriptStore(options.transcriptsDir ?? (env.RIGOBOT_TRANSCRIPTS_DIR || DEFAULT_TRANSCRIPTS_DIR)) : null;
  const rigobot = createRigobot({
    learnpack: { mcpUrl: options.learnpackMcpUrl, tutorKey: options.tutorKey, transport: options.transport },
    model,
    maxSteps: maxStepsFromEnv(env),
    transcripts,
  });
  if (!model) console.log("rigobot: no model configured (OPENROUTER_API_KEY is empty); the chat will say so");
  else if (settings) console.log(`rigobot: ${settings.modelId} via ${settings.provider}`);
  if (transcripts) console.log(`rigobot: dev transcripts on (${transcripts.dir}); see /rigobot/dev/transcripts`);

  const router = Router();
  router.use(express.json({ limit: "256kb" }));

  /** Who the learner will talk to (the persona asked for, if it is on the staff), the staff to pick from, and whether Rigobot can talk at all. */
  router.get("/status", async (req, res) => {
    const session = typeof req.query.session === "string" ? req.query.session : "";
    const persona = typeof req.query.persona === "string" && req.query.persona ? req.query.persona : undefined;
    const devTranscripts = transcripts !== null;
    if (!session) {
      res.json({ configured: rigobot.configured, tutor: null, staff: [], defaultPersona: null, devTranscripts });
      return;
    }
    try {
      const { staff, defaultPersona, ...tutor } = await rigobot.identify(session, persona);
      res.json({ configured: rigobot.configured, tutor, staff, defaultPersona, devTranscripts });
    } catch (err) {
      fail(res, err);
    }
  });

  /** One learner message: the answer streams back as server-sent events (see RigobotEvent). */
  router.post("/chat", async (req, res) => {
    if (!rigobot.configured) {
      res.status(503).json({ code: "rigobot_not_configured", message: "Rigobot has no model configured (OPENROUTER_API_KEY)." });
      return;
    }
    const input = chatInput(req);
    if (typeof input === "string") {
      res.status(400).json({ code: "invalid_chat", message: input });
      return;
    }
    const abort = new AbortController();
    res.on("close", () => abort.abort());
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive", "x-rigobot-conversation": input.conversationId });
    const send = (event: RigobotEvent) => res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
    try {
      for await (const event of rigobot.converse({ ...input, signal: abort.signal })) send(event);
    } catch (err) {
      if (!abort.signal.aborted) send({ type: "error", message: errorCode(err) });
    }
    res.end();
  });

  /** A card calls a LearnPack tool (MCP Apps' callServerTool): Rigobot makes the call, with its credential, only for its own cards. */
  router.post("/tools/call", async (req, res) => {
    const name = req.body?.name;
    const args = req.body?.arguments ?? {};
    if (typeof name !== "string" || typeof args !== "object" || Array.isArray(args)) {
      res.status(400).json({ code: "invalid_tool_call", message: "name (string) and arguments (object) are required." });
      return;
    }
    try {
      res.json(await rigobot.callToolForCard(name, args));
    } catch (err) {
      fail(res, err);
    }
  });

  /** A card's HTML, read from LearnPack (an MCP App resource). URIs carry a hash of the HTML: cache for good. */
  router.get("/resources", async (req, res) => {
    const uri = typeof req.query.uri === "string" ? req.query.uri : "";
    if (!uri.startsWith("ui://")) {
      res.status(400).json({ code: "invalid_uri", message: "uri must be a ui:// resource." });
      return;
    }
    try {
      const resource = await rigobot.readCard(uri);
      if (!resource) {
        res.status(404).json({ code: "unknown_resource", message: "No such card." });
        return;
      }
      res.set("cache-control", "private, max-age=86400").json(resource);
    } catch (err) {
      fail(res, err);
    }
  });

  /** Dev only: the conversations Rigobot kept, newest first. 404 unless RIGOBOT_DEV_TRANSCRIPTS=1. */
  router.get("/dev/transcripts", async (req, res, next) => {
    if (!transcripts) return next();
    try {
      devPage(res).send(transcriptListPage(await transcripts.list(), `${req.baseUrl}/dev/transcripts`));
    } catch (err) {
      next(err);
    }
  });

  /** Dev only: one conversation, turn by turn, each step with its tool calls. */
  router.get("/dev/transcripts/:id", async (req, res, next) => {
    if (!transcripts) return next();
    const base = `${req.baseUrl}/dev/transcripts`;
    try {
      const turns = isConversationId(req.params.id) ? await transcripts.read(req.params.id) : null;
      if (!turns?.length) {
        devPage(res).status(404).send(notFoundPage(base));
        return;
      }
      devPage(res).send(transcriptPage(req.params.id, turns, base));
    } catch (err) {
      next(err);
    }
  });

  /** With dev transcripts off, the dev pages do not exist. */
  router.use("/dev", (_req, res) => {
    res.status(404).json({ code: "not_found", message: "Not found." });
  });

  return router;
}

/** A dev page: HTML with no scripts and nothing from elsewhere, never cached. */
function devPage(res: Response): Response {
  return res.type("html").set({ "cache-control": "no-store", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'" });
}

/** The chat request, checked; a string says what is wrong with it. */
function chatInput(req: Request): { sessionToken: string; messages: ChatMessage[]; unit?: string; context?: string[]; conversationId: string; persona?: string } | string {
  const b = req.body ?? {};
  if (typeof b.session !== "string" || !b.session) return "session is required.";
  if (!Array.isArray(b.messages) || b.messages.length === 0) return "messages must be a non-empty array.";
  const messages = (b.messages as unknown[]).slice(-MAX_MESSAGES).map((m) => m as { role?: unknown; content?: unknown; persona?: unknown });
  if (!messages.every((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")) return "each message needs a role (user or assistant) and content.";
  if (messages.at(-1)?.role !== "user") return "the last message must be the learner's.";
  return {
    sessionToken: b.session,
    messages: messages.map((m) => ({
      role: m.role as ChatMessage["role"],
      content: (m.content as string).slice(0, MAX_MESSAGE_CHARS),
      ...(m.role === "assistant" && typeof m.persona === "string" && m.persona ? { persona: m.persona.slice(0, MAX_PERSONA_CHARS) } : {}),
    })),
    // The tutor the learner picked; Rigobot checks it against the tenant's staff.
    persona: typeof b.persona === "string" && b.persona ? b.persona.slice(0, MAX_PERSONA_CHARS) : undefined,
    unit: typeof b.unit === "string" && b.unit ? b.unit : undefined,
    context: Array.isArray(b.context) ? (b.context as unknown[]).filter((c): c is string => typeof c === "string").slice(-MAX_CONTEXT).map((c) => c.slice(0, MAX_MESSAGE_CHARS)) : undefined,
    // The chat's own id for the conversation; one of Rigobot's when it sends none.
    conversationId: conversationIdOf(b.conversation),
  };
}

function errorCode(err: unknown): string {
  if (err instanceof RigobotNotConfigured) return "rigobot_not_configured";
  if (err instanceof LearnPackRefused) return err.outcome;
  console.error("[rigobot]", err instanceof Error ? err.message : err);
  return "learnpack_unreachable";
}

function fail(res: Response, err: unknown): void {
  if (err instanceof CardCallRefused) {
    res.status(403).json({ code: err.code, message: err.message });
    return;
  }
  const code = errorCode(err);
  const status = err instanceof LearnPackRefused ? 403 : 502;
  res.status(status).json({ code, message: err instanceof Error ? err.message : String(err) });
}

export type { Rigobot };
