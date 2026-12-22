import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { AiPolicy, HelpResult, LearningCore } from "../../core/learning.js";
import {
  aiPolicyInstructions,
  ASSISTANCE_KINDS,
  assistanceKindLabel,
  HELP_CODE_MAX_CHARS,
  HELP_QUESTION_MAX_CHARS,
  helpCardWords,
  helpExplanation,
  type AssistanceKind,
} from "../../domain/assistance.js";
import { TOOLS } from "../catalog.js";
import { registerTool, sessionArg, unitArg } from "../register.js";
import { actionRequired, ok, type NextAction } from "../respond.js";
import type { TutorCaller } from "../server.js";
import { VIEWS, viewMeta } from "../ui.js";

export function registerHelpTools(mcp: McpServer, core: LearningCore, caller: TutorCaller): void {
  registerTool(mcp, core, TOOLS.request_help, {
    title: "Request help",
    description:
      "Ask LearnPack before giving the learner help of a kind the unit's ai_policy doesn't clearly allow, and always before writing code for them. " +
      "The learner's institution decides what an AI may do on each unit; LearnPack answers with an authorization (you then write the help, " +
      "within that kind) or a help_denied gate with the reason and what is allowed instead. Every request is recorded. " +
      "kind: explain_concept, hint, review_learner_code (send their code), write_code, revealed_material (a solution already released to them).",
    inputSchema: {
      session: sessionArg,
      unit: unitArg,
      kind: z.enum(ASSISTANCE_KINDS).describe("The kind of help you want to give."),
      question: z.string().max(HELP_QUESTION_MAX_CHARS).optional().describe("What the learner asked, in their words."),
      code: z.string().max(HELP_CODE_MAX_CHARS).optional().describe("The learner's current code, when the help is about it."),
    },
    _meta: viewMeta(VIEWS.help),
    handler: ({ session, unit: slug, kind, question, code }, core) => {
      const ctx = core.resolveSession(session);
      // The tutor's kind comes from the credential this server was opened with, never from the call.
      const result = core.requestHelp({
        learner: ctx.learner.id,
        program: ctx.program_slug,
        unit: slug,
        delivery: ctx.delivery.id,
        kind,
        question,
        code,
        channel: "mcp",
        tutorKind: caller.tutorKind,
      });
      if (result.decision === "denied") return helpDenied(result, session, slug);
      return ok(
        { decision: "authorized", ...helpBody(result) },
        {
          warnings: [{ code: "authorization_not_help", message: `Authorized: ${kind}. LearnPack doesn't write the help; you do, within this kind only.` }],
          side_effects: [{ kind: "help_request_recorded", summary: `Help request (${kind}) authorized on "${result.unit.title}".` }],
          next_actions:
            kind === "revealed_material"
              ? [{ tool: TOOLS.request_solution, priority: "required", reason: "The material is shown through request_solution, which records that the learner saw it.", args_hint: { session, unit: slug } }]
              : helpAuthorizedNextActions(session, slug),
        },
      );
    },
  });
}

/**
 * After an authorization, the help is the tutor's to write, and it starts from what the unit asks: its statement,
 * the learner's last attempt are in get_unit. Never from asking the learner what it says.
 */
function helpAuthorizedNextActions(session: string, unit: string): NextAction[] {
  return [
    {
      tool: TOOLS.get_unit,
      priority: "recommended",
      reason: "Help from what the unit asks (its statement, the learner's last attempt), unless you read it in this conversation. Don't ask the learner for it.",
      args_hint: { session, unit },
    },
  ];
}

/** What a tutor reads about a help decision, authorized or denied: what the help card shows too. */
function helpBody(result: HelpResult) {
  const lang = result.language;
  return {
    help_request: result.help_request,
    unit: { slug: result.unit.slug, title: result.unit.title },
    kind: result.kind,
    kind_label: assistanceKindLabel(result.kind, lang),
    allowed: result.allowed,
    allowed_labels: result.allowed.map((k) => assistanceKindLabel(k, lang)),
    explanation: helpExplanation(result, result.rule, lang),
    words: helpCardWords(result, lang),
    origin: result.origin,
    reveal_condition: result.reveal_condition,
    trace: result.trace,
  };
}

/** The help_denied gate: from request_help, or from a tool that asked RequestHelp on the tutor's behalf (request_solution). */
export function helpDenied(result: HelpResult & { decision: "denied" }, session: string, unit: string) {
  const body = helpBody(result);
  return actionRequired({ action_required: "help_denied", reason: result.reason, message: body.explanation, ...body }, helpDeniedNextActions(result.allowed, session, unit));
}

/**
 * After a denial, help only within what is allowed: the playbook when the policy lets the tutor explain or give
 * hints (its ladder only named when hints are allowed), and nothing when it allows no help at all.
 */
function helpDeniedNextActions(allowed: AssistanceKind[], session: string, unit: string): NextAction[] {
  if (!allowed.includes("hint") && !allowed.includes("explain_concept")) return [];
  const use = allowed.includes("hint")
    ? "The playbook has hints and misconceptions, never answers."
    : "Use only its misconceptions, to explain the concept.";
  return [{ tool: TOOLS.get_unit_playbook, priority: "recommended", reason: `Help only as: ${allowed.join(", ")}. ${use}`, args_hint: { session, unit } }];
}

/**
 * The AIPolicy in the TutoringBrief: what any tutor may do here, as short instructions, and where the rule comes
 * from (in the learner's language, to explain it to them). Without a unit it is the program's: a unit may differ.
 */
export function aiPolicyBrief(policy: AiPolicy, scope: "unit" | "program") {
  return {
    allowed: policy.allowed,
    instructions: [
      ...aiPolicyInstructions(policy.allowed),
      ...(scope === "program" ? ["This is the program's policy: a unit may allow less (an exam, say). get_unit brings each unit's own ai_policy."] : []),
    ],
    origin: { summary: policy.origin.summary, layer: policy.origin.layer, decided_by: policy.origin.decided_by, locked: policy.origin.locked },
  };
}
