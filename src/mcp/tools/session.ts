import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { LearningCore, Snapshot } from "../../core/learning.js";
import { allUnits } from "../../domain/content.js";
import { TOOLS } from "../catalog.js";
import { CONVENTIONS } from "../conventions.js";
import { stepsToNextActions } from "../edges.js";
import { registerTool, sessionArg } from "../register.js";
import { ok, type NextAction } from "../respond.js";
import { VIEWS, viewMeta } from "../ui.js";
import { aiPolicyBrief } from "./help.js";

export function registerSessionTools(mcp: McpServer, core: LearningCore): void {
  registerTool(mcp, core, TOOLS.start_learning_session, {
    title: "Start learning session",
    description:
      "The user's own course. Call this first whenever the user wants to continue, resume or start their course, program, " +
      "bootcamp, lesson, quiz or studies (e.g. 'I want to continue my course'), with no need to ask which platform: " +
      "this connector already knows who they are, their institution and where they left off in their program. Returns the learner, " +
      "their position, the tutor conventions (how to teach and what never to do) and the first next_actions. " +
      "Pass `session_token` if the message includes one (it comes from the tutor button on their institution's platform).",
    inputSchema: {
      session_token: z.string().optional().describe("Token from the institution's 'Continue with your tutor' button, e.g. lp_…"),
      known_conventions_version: z.string().optional().describe("Omit the conventions body if you already have this version."),
    },
    _meta: viewMeta(VIEWS.progress),
    handler: ({ session_token, known_conventions_version }, core) => {
      const ctx = core.resolveSession(session_token);
      const session = session_token ?? core.createSessionToken(ctx.learner.id, ctx.program_slug);
      const snap = core.snapshot(ctx.learner.id, ctx.program_slug, ctx.delivery.id);
      const current = snap.progress.modules.find((m) => m.status === "in_progress" || m.status === "not_started");

      // Without a token the POC falls back to the demo learner, who is the person in the demo. Nothing
      // for the tutor to know or tell: a notice here got repeated to the learner (bench batch 1).
      let next: NextAction[] = stepsToNextActions(snap.next, session);
      if (ctx.focus_unit) {
        const focus = allUnits(snap.program).find((u) => u.slug === ctx.focus_unit);
        next = [
          { tool: TOOLS.get_unit, priority: "required", reason: `The learner opened "${focus?.title}" from ${ctx.tenant.name}.`, args_hint: { session, unit: ctx.focus_unit } },
          ...next.filter((a) => a.priority !== "required"),
        ];
      }

      const sameVersion = known_conventions_version === CONVENTIONS.version;
      return ok(
        {
          session,
          learner: { name: ctx.learner.name, goal: ctx.learner.goal },
          institution: { id: ctx.tenant.id, name: ctx.tenant.name },
          conversation_language: snap.program.conversation_language,
          program: { slug: snap.program.slug, title: snap.program.title, percent: snap.progress.percent },
          current_module: current && { slug: current.slug, title: current.title, percent: current.percent, completed: current.completed, total: current.total },
          route: snap.progress.modules.map((m) => ({ slug: m.slug, title: m.title, status: m.status, completed: m.completed, total: m.total })),
          next_step: next.find((a) => a.priority === "required")?.reason ?? null,
          last_activity: lastActivity(snap),
          achievements: snap.achievements.map((a) => ({ icon: a.icon, title: a.title, reason: a.reason })),
          // What any tutor may do, decided by the institution: for the unit the learner came from, else the program's.
          ai_policy: {
            unit: ctx.focus_unit,
            ...aiPolicyBrief(core.aiPolicy({ learner: ctx.learner.id, program: snap.program.slug, unit: ctx.focus_unit, delivery: ctx.delivery.id }), ctx.focus_unit ? "unit" : "program"),
          },
          // This session is about `program`; the learner opens another one from their institution (its own button).
          other_programs: core
            .programsOf(ctx.learner.id)
            .filter((slug) => slug !== snap.program.slug)
            .map((slug) => {
              // Studied in more than one Delivery: no single percent to show until the learner opens it from one.
              const other = core.snapshotIfUnambiguous(ctx.learner.id, slug);
              return { title: core.program(slug).title, percent: other?.progress.percent ?? null };
            }),
          tutor_conventions: { version: CONVENTIONS.version, ...(sameVersion ? {} : { content: CONVENTIONS.content }) },
        },
        { next_actions: next },
      );
    },
  });

  registerTool(mcp, core, TOOLS.get_progress, {
    title: "Get progress",
    description: "The learner's map of the program: modules with status and percent, units and achievements. Use it for 'where am I?'. Read-only.",
    inputSchema: { session: sessionArg },
    annotations: { readOnlyHint: true },
    _meta: viewMeta(VIEWS.progress),
    handler: ({ session }, core) => {
      const ctx = core.resolveSession(session);
      const snap = core.snapshot(ctx.learner.id, ctx.program_slug, ctx.delivery.id);
      const required = snap.next.filter((s) => s.priority === "required");
      return ok(
        {
          learner: { name: ctx.learner.name },
          program: { slug: snap.program.slug, title: snap.program.title, percent: snap.progress.percent, completed: snap.progress.completed, total: snap.progress.total },
          modules: snap.progress.modules.map((m) => ({
            slug: m.slug,
            title: m.title,
            status: m.status,
            percent: m.percent,
            completed: m.completed,
            total: m.total,
            recommended_before: m.recommended_before,
            achievement: snap.program.modules.find((d) => d.slug === m.slug)?.achievement,
            units: m.units.map((u) => ({ slug: u.slug, title: u.title, kind: u.kind, status: u.status, failed_attempts: u.failed_attempts })),
          })),
          achievements: snap.achievements,
          next_step: required[0]?.reason ?? null,
        },
        { next_actions: stepsToNextActions(required, session) },
      );
    },
  });
}

function lastActivity(snap: Snapshot): { unit: string; what: string; at: string } | null {
  const last = snap.evidence.at(-1);
  if (!last) return null;
  const unit = allUnits(snap.program).find((u) => u.slug === last.unit_slug);
  const what =
    last.kind === "quiz_attempt"
      ? `quiz ${last.passed ? "passed" : "not passed"} (${String(last.detail.correct)}/${String(last.detail.total)})`
      : last.kind === "explanation"
        ? "explanation submitted"
        : last.kind === "ide_result"
          ? `tests in the IDE ${last.passed ? "passing" : "failing"}`
          : "unit opened";
  return { unit: unit?.title ?? last.unit_slug, what, at: last.created_at };
}
