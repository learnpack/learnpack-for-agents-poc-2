import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { LearningCore } from "../../core/learning.js";
import { TOOLS } from "../catalog.js";
import { stepsToNextActions } from "../edges.js";
import { registerTool, sessionArg, unitArg } from "../register.js";
import { actionRequired, ok } from "../respond.js";
import type { TutorCaller } from "../server.js";
import { helpDenied } from "./help.js";

export function registerGateTools(mcp: McpServer, core: LearningCore, caller: TutorCaller): void {
  registerTool(mcp, core, TOOLS.request_solution, {
    title: "Request solution",
    description:
      "Call when the learner asks for the answers. The server decides: quiz answers unlock after 2 failed attempts; " +
      "example answers for open questions unlock after delivering their own. Giving them is also help of kind revealed_material, " +
      "so the unit's ai_policy must allow it: otherwise a help_denied gate, recorded like request_help. Never reveal answers any other way.",
    inputSchema: { session: sessionArg, unit: unitArg },
    handler: ({ session, unit: slug }, core) => {
      const ctx = core.resolveSession(session);
      // An AI is asking: the AIPolicy applies, with the tutor's kind from the credential this server was opened with.
      const decision = core.revealSolution(ctx.learner.id, ctx.program_slug, slug, "mcp", ctx.delivery.id, { tutorKind: caller.tutorKind, channel: "mcp" });
      const { unit } = decision;
      if (!decision.allowed && decision.code === "help_denied") return helpDenied(decision.help, session, slug);
      if (!decision.allowed) {
        return actionRequired(
          { action_required: decision.code, message: decision.reason, unit: { slug: unit.slug, title: unit.title }, attempts_needed: decision.attempts_needed },
          [
            { tool: TOOLS.get_unit_playbook, priority: "recommended", reason: "Offer the next hint from the ladder instead.", args_hint: { session, unit: slug } },
            { tool: TOOLS.start_check, priority: "optional", reason: "Another attempt, when the learner is ready.", args_hint: { session, unit: slug } },
          ],
        );
      }
      const snapshot = core.snapshot(ctx.learner.id, ctx.program_slug, ctx.delivery.id);
      return ok(
        {
          unit: { slug: unit.slug, title: unit.title },
          ...(unit.kind === "quiz"
            ? { answers: unit.quiz.map((q) => ({ n: q.n, prompt: q.prompt, correct: q.correct.map((c) => q.options[c - 1]), note: q.fix_note })) }
            : { example_answers: unit.open.map((p) => ({ n: p.n, prompt: p.prompt, examples: p.examples.filter((e) => e.verdict === "correct").map((e) => e.text) })) }),
        },
        {
          warnings: [{ code: "progress_unchanged", message: "Seeing the solution doesn't complete the unit; it's recorded as evidence." }],
          side_effects: [{ kind: "evidence_recorded", summary: `Solution viewed for "${unit.title}".` }],
          next_actions: stepsToNextActions(snapshot.next, session),
        },
      );
    },
  });

  registerTool(mcp, core, TOOLS.request_skip, {
    title: "Request skip",
    description:
      "Call when the learner wants a unit counted as done without doing it. Every unit is always open: moving ahead or jumping " +
      "to another module needs no permission, just open it. A lesson can be set aside; a check, an explanation or a code exercise " +
      "is evidence for a certificate, so waiving it needs a mentor: the server notifies one and returns a gate. " +
      "A skipped unit is not a completed unit.",
    inputSchema: { session: sessionArg, unit: unitArg, reason: z.string().describe("Why, in the learner's words.") },
    handler: ({ session, unit: slug, reason }, core) => {
      const ctx = core.resolveSession(session);
      const decision = core.requestSkip(ctx.learner.id, ctx.program_slug, slug, reason, "mcp", ctx.delivery.id);
      const snapshot = core.snapshot(ctx.learner.id, ctx.program_slug, ctx.delivery.id);
      const next = stepsToNextActions(snapshot.next, session);
      if (!decision.allowed) {
        return actionRequired(
          { action_required: decision.code, message: decision.reason, unit: { slug: decision.unit.slug, title: decision.unit.title }, mentor_notified: true },
          next,
        );
      }
      return ok(
        { unit: { slug: decision.unit.slug, title: decision.unit.title }, status: "skipped" },
        {
          warnings: [{ code: "skipped_not_completed", message: "Skipped units don't count as completed." }],
          side_effects: [{ kind: "evidence_recorded", summary: `Skip recorded for "${decision.unit.title}".` }],
          next_actions: next,
        },
      );
    },
  });
}
