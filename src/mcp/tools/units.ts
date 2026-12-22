import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { LearningCore, Snapshot } from "../../core/learning.js";
import { bodyFor, displayOpen, displayQuiz } from "../../domain/content.js";
import { replaceAssetImages, sectionsOf } from "../../domain/markdown.js";
import type { Unit } from "../../domain/types.js";
import { TOOLS } from "../catalog.js";
import { stepsToNextActions, unitDiscoveryPath } from "../edges.js";
import { registerTool, sessionArg, unitArg } from "../register.js";
import { ok, type McpSideEffect, type McpWarning, type NextAction } from "../respond.js";
import { aiPolicyBrief } from "./help.js";

export function registerUnitTools(mcp: McpServer, core: LearningCore): void {
  registerTool(mcp, core, TOOLS.get_unit, {
    title: "Get unit",
    description:
      "Content of one unit to teach from (answer keys removed), the learner's status on it and a discovery_path of teaching strategies. " +
      "Teach by conversation; don't paste the content. Opening a lesson completes it; quizzes and open questions need start_check.",
    inputSchema: {
      session: sessionArg,
      unit: unitArg,
      mode: z.enum(["learn", "review"]).optional().describe("review = spaced review of a completed unit."),
    },
    handler: ({ session, unit: slug, mode = "learn" }, core) => {
      const ctx = core.resolveSession(session);
      // Every unit is open; missing prerequisites are advice the learner may ignore.
      const { unit, snapshot } = core.openUnit(ctx.learner.id, ctx.program_slug, slug, "mcp", ctx.delivery.id);
      const status = unitStatus(snapshot, unit.slug);
      const body = bodyFor(unit, snapshot.choices);
      const warnings: McpWarning[] = [];
      const recommended = snapshot.progress.modules.find((m) => m.slug === unit.module)?.recommended_before ?? [];
      if (recommended.length > 0) {
        const titles = recommended.map((s) => snapshot.program.modules.find((m) => m.slug === s)?.title ?? s);
        warnings.push({
          code: "recommended_before",
          message: `It usually helps to finish ${titles.join(", ")} first. It's advice, not a lock: the learner decides.`,
        });
      }
      if (unit.body_language !== snapshot.program.conversation_language) {
        warnings.push({ code: "content_language", message: `Content is in "${unit.body_language}"; teach in "${snapshot.program.conversation_language}".` });
      }
      if (unit.kind === "ide") {
        warnings.push({ code: "ide_required", message: "Tests run in the LearnPack IDE; the chat can't grade code. Progress arrives from IDE telemetry." });
      }
      if (unit.kind === "project") {
        warnings.push({
          code: "delivery_required",
          message: `A project: the learner delivers a link to their repository in ${ctx.tenant.name}, and a mentor reviews it. The chat can't receive or grade the delivery; help them build it against the criteria.`,
        });
      }
      if (unit.kind === "practice") {
        warnings.push({
          code: "unchecked_practice",
          message:
            `This platform doesn't grade this practice yet: the learner marks it done in ${ctx.tenant.name}. Don't present your feedback as a grade.`,
        });
      }
      const variant = unit.variants ? unit.variants.options.find((o) => o.key === snapshot.choices[unit.variants!.set]) : undefined;
      if (unit.variants && !variant) {
        warnings.push({
          code: "variant_not_chosen",
          message: `This brief depends on the learner's company (${unit.variants.options.map((o) => o.title).join(", ")}), and they haven't chosen one: they choose it in ${ctx.tenant.name}.`,
        });
      }

      const side_effects: McpSideEffect[] = [];
      if (unit.kind === "lesson" && status?.status === "completed") {
        side_effects.push({ kind: "unit_completed", summary: `"${unit.title}" is a reading: opening it completes it.` });
      }

      return ok(
        {
          unit: {
            slug: unit.slug,
            title: unit.title,
            kind: unit.kind,
            module: snapshot.program.modules.find((m) => m.slug === unit.module)?.title,
            minutes: unit.minutes,
            objectives: unit.objectives,
            source_title: unit.source_title,
            source_language: unit.source_language,
            content_language: unit.body_language,
            // The chat shows no images from here: the agent learns there was one, and what it shows when that's known.
            content: replaceAssetImages(body, (_name, alt) => (alt ? `[image: ${alt}]` : "[imagen]")),
            sections: sectionsOf(body).map(({ id, title }) => ({ id, title })),
            check: checkSummary(unit),
            ide_url: unit.ide_url,
            ...(unit.variants ? { company: variant?.title ?? null } : {}),
          },
          learner: { name: snapshot.learner.name, goal: snapshot.learner.goal },
          status: status && { status: status.status, failed_attempts: status.failed_attempts, best_score: status.best_score },
          // What any tutor may do on this unit, decided by the learner's institution.
          ai_policy: aiPolicyBrief(core.aiPolicy({ learner: ctx.learner.id, program: ctx.program_slug, unit: unit.slug, delivery: ctx.delivery.id }), "unit"),
          last_attempt: lastAttempt(snapshot, unit),
          // What the learner chose to keep: pick up from it. They see these notes too.
          learner_notes: core.notesOnUnit(snapshot.learner.id, snapshot.program.slug, unit.slug).map((n) => ({
            text: n.text,
            section: n.section,
            written_by: n.source === "tutor" ? "you, accepted by the learner" : "the learner",
            at: n.updated_at,
          })),
          // DISCOVERY_PATH=off lets the bench measure what the strategies add.
          ...(process.env.DISCOVERY_PATH === "off" ? {} : { discovery_path: unitDiscoveryPath(snapshot, unit, mode) }),
        },
        { warnings, side_effects: side_effects.length ? side_effects : undefined, next_actions: afterUnit(snapshot, unit, session, ctx.tenant.name) },
      );
    },
  });

  registerTool(mcp, core, TOOLS.get_unit_playbook, {
    title: "Get unit playbook",
    description:
      "How to teach one unit: objectives, typical misconceptions, a ladder of hints (most open first), rubrics, and what went wrong in the last attempt. " +
      "Never contains answers. Read-only.",
    inputSchema: { session: sessionArg, unit: unitArg },
    annotations: { readOnlyHint: true },
    handler: ({ session, unit: slug }, core) => {
      const ctx = core.resolveSession(session);
      const unit = core.unit(ctx.program_slug, slug);
      const snapshot = core.snapshot(ctx.learner.id, ctx.program_slug, ctx.delivery.id);
      const next: NextAction[] =
        unit.kind === "quiz" || unit.kind === "explain"
          ? [{ tool: TOOLS.start_check, priority: "recommended", reason: "When the learner is ready, check with the server.", args_hint: { session, unit: slug } }]
          : [];
      return ok(
        {
          unit: { slug: unit.slug, title: unit.title, kind: unit.kind },
          objectives: unit.objectives,
          misconceptions: unit.playbook.misconceptions,
          hints: unit.playbook.hints,
          rubric: unit.playbook.rubric,
          open_questions: displayOpen(unit, snapshot.program.conversation_language).prompts.map((p, i) => ({ ...p, reviewer_rubric: unit.open[i].rubric })),
          last_attempt: lastAttempt(snapshot, unit),
          // What the learner chose to keep: pick up from it. They see these notes too.
          learner_notes: core.notesOnUnit(snapshot.learner.id, snapshot.program.slug, unit.slug).map((n) => ({
            text: n.text,
            section: n.section,
            written_by: n.source === "tutor" ? "you, accepted by the learner" : "the learner",
            at: n.updated_at,
          })),
          strategies: unit.playbook.strategies.map((id) => snapshot.program.strategies[id]),
        },
        { next_actions: next },
      );
    },
  });
}

function unitStatus(snapshot: Snapshot, slug: string) {
  return snapshot.progress.modules.flatMap((m) => m.units).find((u) => u.slug === slug);
}

function checkSummary(unit: Unit): { kind: string; items: number } | null {
  if (unit.kind === "quiz") return { kind: "quiz", items: unit.quiz.length };
  if (unit.kind === "explain") return { kind: "open_questions", items: unit.open.length };
  return null;
}

/**
 * The last graded attempt. A quiz: the score and the prompts of wrong questions (never the right
 * options). Open questions: what the learner wrote and what the correction said, per question, so the
 * tutor helps from there instead of asking the learner to paste it.
 */
export function lastAttempt(snapshot: Snapshot, unit: Unit) {
  if (unit.kind === "explain") {
    const last = snapshot.evidence.filter((e) => e.unit_slug === unit.slug && e.kind === "explanation").at(-1);
    if (!last) return null;
    const shown = displayOpen(unit, snapshot.program.conversation_language).prompts;
    const answers = (last.detail.answers ?? {}) as Record<string, string>;
    const feedback = (last.detail.feedback ?? []) as { n: number; passed: boolean; feedback: string }[];
    return {
      at: last.created_at,
      passed: last.passed,
      answers: shown.map((p) => ({ n: p.n, prompt: p.prompt, text: answers[p.n] ?? "", ...(feedback.find((f) => f.n === p.n) ?? {}) })),
    };
  }
  const last = snapshot.evidence.filter((e) => e.unit_slug === unit.slug && e.kind === "quiz_attempt").at(-1);
  if (!last) return null;
  const wrong = (last.detail.wrong as number[] | undefined) ?? [];
  const shown = displayQuiz(unit, snapshot.program.conversation_language).questions;
  return {
    at: last.created_at,
    passed: last.passed,
    score: `${String(last.detail.correct)}/${String(last.detail.total)}`,
    wrong_questions: wrong.map((n) => ({ n, prompt: shown.find((q) => q.n === n)?.prompt })),
  };
}

function afterUnit(snapshot: Snapshot, unit: Unit, session: string, institution: string): NextAction[] {
  if (unit.kind === "explain") {
    // The question is the unit: the learner answers first, and the correction's feedback is where help starts.
    return [{ tool: TOOLS.start_check, priority: "recommended", reason: "When the learner wants to answer, show the question; help afterwards from the server's feedback.", args_hint: { session, unit: unit.slug } }];
  }
  if (unit.kind === "quiz") {
    return [{ tool: TOOLS.start_check, priority: "recommended", reason: "After teaching, check understanding on the server.", args_hint: { session, unit: unit.slug } }];
  }
  if (unit.kind === "ide") {
    return [{ tool: TOOLS.get_progress, priority: "optional", reason: "Progress updates when the IDE reports passing tests.", args_hint: { session } }];
  }
  if (unit.kind === "project" || unit.kind === "practice") {
    const where = unit.kind === "project" ? "delivers the project" : "marks the practice done";
    return [{ tool: TOOLS.get_progress, priority: "optional", reason: `Progress updates when the learner ${where} in ${institution}.`, args_hint: { session } }];
  }
  return stepsToNextActions(snapshot.next, session);
}
