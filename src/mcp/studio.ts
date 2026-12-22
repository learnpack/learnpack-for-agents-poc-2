// The creator's MCP server (`learnpack-studio`): the institution's staff and their agents read the usage signals,
// read a piece and propose a change to it. A separate server with its own key (/studio/mcp/:key): the tutor's server
// and Rigobot stay exactly as they are. Every tool takes a staff session (`lps_…`), and what it may see and do comes
// from that session's role, never from the key or the request.
import express, { type Express } from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { requireCreatorKey } from "../auth.js";
import { PROPOSAL_RATIONALE_MAX_CHARS, type LearningCore, type PieceView } from "../core/learning.js";
import { CHANGE_CAUSES, CHANGE_CLASSES, classBelow } from "../domain/proposals.js";
import { CREATOR_TOOLS } from "./catalog.js";
import { bindCaller, registerTool } from "./register.js";
import { ok, type McpWarning, type NextAction } from "./respond.js";
import type { CreatorCaller } from "./server.js";

// Principles, not procedures: what must hold whatever the agent does.
const INSTRUCTIONS = [
  "LearnPack studio: an institution's own content, for its staff and the agents they use.",
  "Nothing you propose reaches a learner until it is accepted under the institution's rules: by another person, or by an agent the institution delegated that kind of change to.",
  "Signals are aggregated over the institution's own learners: there is no learner behind them to ask about, and none to name.",
  "Answer keys come only when the session's role may see them; they are for improving the piece, never for anything a learner reads.",
  "Say why a change is needed in the institution's terms, from what the signal and the piece show.",
].join(" ");

/**
 * The agent the creator works through, as proposals record it (`generated_by: agent:creator-agent for user:<person>`):
 * a stable identity, never the transport credential (that one stays in the audit log only).
 */
export const CREATOR_AGENT = "creator-agent";

const staffSession = z.string().describe("The staff session (lps_…) the studio gave you. Pass it on every call.");
const program = z.string().describe("The program's slug, as get_signals returns it.");
const unit = z.string().describe("The unit's slug in that program, as get_signals returns it.");

export function createStudioServer(core: LearningCore, caller: CreatorCaller = { kind: "creator", credential: "creator_key" }): McpServer {
  const mcp = new McpServer({ name: "learnpack-studio", version: "0.1.0" }, { instructions: INSTRUCTIONS });
  bindCaller(mcp, caller);

  registerTool(mcp, core, CREATOR_TOOLS.get_signals, {
    title: "Get usage signals",
    description:
      "The institution's usage signals: questions that half or more of its learners fail on their first attempt, per content version, " +
      "from a minimum group of learners up. Aggregated: how many answered, how many failed, which options those who failed chose. " +
      "Read-only. Start here to find what is worth improving.",
    inputSchema: { session: staffSession },
    annotations: { readOnlyHint: true },
    handler: ({ session }, core) => {
      const ctx = core.resolveStaffSession(session);
      const signals = core.contentSignals(session);
      const seen = new Set<string>();
      const next: NextAction[] = signals
        .filter((s) => s.current && !seen.has(`${s.program.slug}/${s.unit.slug}`) && seen.add(`${s.program.slug}/${s.unit.slug}`))
        .map((s) => ({ tool: CREATOR_TOOLS.get_piece, priority: "recommended", reason: `Read "${s.unit.title}" before proposing anything.`, args_hint: { session, program: s.program.slug, unit: s.unit.slug } }));
      return ok({ institution: { id: ctx.tenant.id, name: ctx.tenant.name }, signals }, { next_actions: next });
    },
  });

  registerTool(mcp, core, CREATOR_TOOLS.get_piece, {
    title: "Get piece",
    description:
      "One piece as it is published now: its version, its questions in every language (the learners see it in learner_language), its usage " +
      "signals and the proposals already made on it. Its answer keys (the options that count as right) only when the session's role may see " +
      "reserved material. Read-only.",
    inputSchema: { session: staffSession, program, unit },
    annotations: { readOnlyHint: true },
    handler: ({ session, program: programSlug, unit: unitSlug }, core) => {
      const piece = core.stagedPiece(session, programSlug, unitSlug);
      const warnings: McpWarning[] =
        piece.reserved_material === "withheld" ? [{ code: "reserved_material_withheld", message: "This session's role can't see the answer keys: they are not included." }] : [];
      return ok(
        { piece },
        {
          warnings,
          next_actions:
            piece.unit.kind === "quiz"
              ? [{ tool: CREATOR_TOOLS.propose_change, priority: "optional", reason: proposeReason(piece), args_hint: { session, program: programSlug, unit: unitSlug, language: piece.learner_language } }]
              : [],
        },
      );
    },
  });

  registerTool(mcp, core, CREATOR_TOOLS.propose_change, {
    title: "Propose a change",
    description:
      "Proposes a change to a quiz's questions, in one language: a question's prompt, its options, and which options count as right " +
      "(`accepted`: the key, also_accept included). That is the only change this tool can express. Send only the questions that change, " +
      "and in each only what changes. Say why (rationale) and the cause; suggest a class (editorial, clarification, favorable_correction, " +
      "unfavorable_correction, requirement_change): LearnPack computes the minimum the change allows, and nobody can confirm it lower. " +
      "Keep the same questions and the same number of options: a change to what is required (requirement_change) is a major version, " +
      "which this POC refuses. It creates a draft: nothing changes for learners until it is sent and accepted under the institution's rules.",
    inputSchema: {
      session: staffSession,
      program,
      unit,
      language: z.string().describe("The language of the questions you change (get_piece → languages); usually learner_language."),
      cause: z.enum(CHANGE_CAUSES).describe("Why it changes: error, world_change or improvement."),
      suggested_class: z.enum(CHANGE_CLASSES).optional().describe("Your suggestion of its effect on what is assessed."),
      rationale: z.string().max(PROPOSAL_RATIONALE_MAX_CHARS).describe("Why, in the institution's language: what the signal and the piece show."),
      questions: z
        .array(
          z.object({
            id: z.string().describe("The question's id (q1…), never its position."),
            prompt: z.string().optional(),
            options: z.array(z.string()).optional().describe("Every option, in order (same number as now)."),
            accepted: z.array(z.number().int().positive()).optional().describe("Every option number that counts as right, after the change."),
          }),
        )
        .min(1),
    },
    handler: (args, core) => {
      const ctx = core.resolveStaffSession(args.session);
      const proposal = core.submitProposal({ ...args, agent: CREATOR_AGENT });
      const warnings: McpWarning[] = [{ code: "not_applied", message: "A draft: nothing changes for learners until it is sent for acceptance and accepted." }];
      if (classBelow(proposal.suggested_class, proposal.computed_minimum_class)) {
        warnings.push({ code: "class_below_minimum", message: `The change is at least ${proposal.computed_minimum_class}; it will be confirmed at that class or higher.` });
      }
      for (const code of proposal.warnings) warnings.push({ code, message: code === "translation_stale" ? "Other languages were translated from the old text: they need a review." : code });
      return ok(
        { institution: { id: ctx.tenant.id, name: ctx.tenant.name }, proposal },
        {
          warnings,
          side_effects: [{ kind: "proposal_drafted", summary: `Proposal ${proposal.id} drafted on "${proposal.unit.title}": kept apart from what learners see, not applied.` }],
        },
      );
    },
  });

  return mcp;
}

function proposeReason(piece: PieceView): string {
  const signal = piece.signals.find((s) => s.current);
  return signal
    ? `${signal.percent} % of ${signal.learners} learners fail ${signal.question.id}: if the piece is the cause, propose a change.`
    : "If something in the piece needs to change, propose it.";
}

/** /studio/mcp over Streamable HTTP, stateless like /mcp: one server per request, only with the creator's key. */
export function studioHttpApp(core: LearningCore, key: string): Express {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));
  app.post(["/studio/mcp", "/studio/mcp/:key"], requireCreatorKey(key), async (req, res) => {
    const mcp = createStudioServer(core);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    try {
      await mcp.connect(transport);
      await transport.handleRequest(req, res, req.body);
      res.on("finish", () => void mcp.close());
    } catch (err) {
      console.error("[studio mcp] request error:", err);
      if (!res.headersSent) res.status(500).json({ error: "Internal server error" });
    }
  });
  app.all(["/studio/mcp", "/studio/mcp/:key"], (_req, res) => {
    res.status(405).json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed" }, id: null });
  });
  return app;
}
