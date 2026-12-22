import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { CoreError, type LearningCore, type SubmitResult } from "../../core/learning.js";
import { displayOpen, displayQuiz } from "../../domain/content.js";
import { FAILED_ATTEMPTS_BEFORE_SOLUTION } from "../../domain/gates.js";
import { TOOLS } from "../catalog.js";
import type { ClientUi } from "../client.js";
import { stepsToNextActions } from "../edges.js";
import { registerTool, sessionArg, unitArg } from "../register.js";
import { actionRequired, fail, ok, type McpResult, type McpSideEffect, type NextAction } from "../respond.js";
import { VIEWS, viewMeta } from "../ui.js";

export function registerCheckTools(mcp: McpServer, core: LearningCore): void {
  registerTool(mcp, core, TOOLS.start_check, {
    title: "Start check",
    description:
      "Opens a check for a unit and returns its questions WITHOUT answers: multiple choice (quiz) or open questions (explain). " +
      "Present them to the learner, then send their own answers with submit_check.",
    inputSchema: { session: sessionArg, unit: unitArg },
    _meta: viewMeta(VIEWS.check),
    handler: ({ session, unit: slug }, core, client) => {
      const ctx = core.resolveSession(session);
      const program = core.program(ctx.program_slug);
      const { attempt_id, unit } = core.startCheck(ctx.learner.id, ctx.program_slug, slug, ctx.delivery.id);
      const answersHint = unit.kind === "quiz" ? { "1": "<option n>" } : { "1": "<the learner's own words>" };
      const quiz = displayQuiz(unit, program.conversation_language);
      return ok(
        {
          session,
          attempt_id,
          unit: { slug: unit.slug, title: unit.title },
          kind: unit.kind,
          display_language: unit.kind === "quiz" ? quiz.language : displayOpen(unit, program.conversation_language).language,
          instructions: checkInstructions(unit.kind === "quiz" ? "quiz" : "open", client.ui),
          ...(unit.kind === "quiz"
            ? { questions: quiz.questions.map((q) => ({ n: q.n, prompt: q.prompt, options: q.options.map((text, i) => ({ n: i + 1, text })) })) }
            : { prompts: displayOpen(unit, program.conversation_language).prompts }),
        },
        {
          next_actions: [
            { tool: TOOLS.submit_check, priority: "required", reason: "Send the learner's answers for grading on the server.", args_hint: { session, attempt_id, answers: answersHint } },
          ],
        },
      );
    },
  });

  registerTool(mcp, core, TOOLS.submit_check, {
    title: "Submit check",
    description:
      "Grades a check on the server and records the evidence. Quizzes: answers map question number → chosen option number. " +
      "Open questions: question number → the learner's text; the server corrects it in seconds and returns feedback per question (you never grade it). " +
      "Only this tool changes progress.",
    inputSchema: {
      session: sessionArg,
      attempt_id: z.string().describe("From start_check."),
      answers: z.record(z.string(), z.union([z.number(), z.string()])).describe('e.g. {"1": 2, "2": 3} or {"1": "text…"}'),
    },
    _meta: viewMeta(VIEWS.check),
    handler: ({ session, attempt_id, answers }, core) => {
      const ctx = core.resolveSession(session);
      const attempt = core.store.getAttempt(attempt_id);
      if (attempt && attempt.learner_id !== ctx.learner.id) {
        return fail("This attempt belongs to another learner.", { code: "attempt_not_yours" });
      }

      let result;
      try {
        result = core.submitCheck(attempt_id, answers, "mcp", ctx.delivery.id);
      } catch (err) {
        if (err instanceof CoreError && (err.code === "incomplete_answers" || err.code === "explanation_incomplete")) {
          return actionRequired({ action_required: err.code, message: err.message, attempt_id, ...err.details }, [
            { tool: TOOLS.submit_check, priority: "required", reason: "Complete the missing answers with the learner and resend the same attempt.", args_hint: { session, attempt_id } },
          ]);
        }
        // A new version of the piece was published while the attempt was open: the core closed it (answers are only
        // judged against the version they were given on). Not a failure of the call: the way on is a new attempt.
        if (err instanceof CoreError && err.code === "content_changed" && attempt) {
          const unit = core.unit(attempt.program_slug, attempt.unit_slug);
          return actionRequired(
            {
              action_required: "content_changed",
              message: "The piece changed while the attempt was open (a new version was published), so this attempt is closed and was not graded. Start a new one: the learner answers the current questions.",
              attempt_id,
              unit: { slug: unit.slug, title: unit.title },
              ...err.details,
            },
            [{ tool: TOOLS.start_check, priority: "required", reason: "Open a new attempt on the current version and show it to the learner.", args_hint: { session, unit: unit.slug } }],
          );
        }
        throw err;
      }

      const res = graded(result, session, core.program(ctx.program_slug).conversation_language);
      core.store.saveAttemptResult(attempt_id, res.structuredContent);
      return res;
    },
  });

  registerTool(mcp, core, TOOLS.get_check_result, {
    title: "Get check result",
    description: "For the check card only: the stored result of an attempt, so a card shown again displays what really happened.",
    inputSchema: { session: sessionArg, attempt_id: z.string() },
    annotations: { readOnlyHint: true },
    // Hidden from the model: it only serves the view.
    _meta: { ui: { resourceUri: VIEWS.check, visibility: ["app"] } },
    handler: ({ session, attempt_id }, core) => {
      const ctx = core.resolveSession(session);
      const attempt = core.store.getAttempt(attempt_id);
      if (!attempt || attempt.learner_id !== ctx.learner.id) return fail("Unknown attempt.", { code: "unknown_attempt" });
      const saved = core.store.attemptResult(attempt_id);
      return ok({ attempt_id, status: attempt.status, ...(saved ? { graded: saved } : {}) });
    },
  });
}

/** How to present a check, by what the client declared: the tutor never sees the card itself. */
function checkInstructions(kind: "quiz" | "open", ui: ClientUi): string {
  const inText =
    kind === "quiz"
      ? "show every question with its numbered options (translate if needed) and submit the learner's picks."
      : "ask each question; the learner answers in their own words. Don't write or grade the answers.";
  if (ui === "cards") {
    return kind === "quiz"
      ? "The learner sees this quiz on a card in the chat, answers there, and the card submits. Don't write the questions or options in your reply."
      : "The learner sees these questions on a card in the chat and answers there. Don't write the questions in your reply, and don't write or grade the answers.";
  }
  if (ui === "text") return `This chat shows no cards: ${inText}`;
  return kind === "quiz"
    ? `If a card shows the quiz, the learner answers there and the card submits: don't repeat the questions. Otherwise ${inText}`
    : `If a card shows the questions, the learner answers there. Otherwise ${inText}`;
}

/** The graded submit_check response: the result, what changed, and the next edges of the graph. */
function graded(result: SubmitResult, session: string, language: string): McpResult {
  const { unit, snapshot, module_before, module_after } = result;
  const moduleProgress = { title: module_after.title, before: module_before.percent, after: module_after.percent };
  const side_effects: McpSideEffect[] = [{ kind: "evidence_recorded", summary: `${unit.kind === "quiz" ? "Graded quiz" : "Graded explanation"} saved for "${unit.title}".` }];
  if (module_after.percent !== module_before.percent) {
    side_effects.push({ kind: "progress_updated", summary: `"${module_after.title}": ${module_before.percent}% → ${module_after.percent}%.` });
  }
  for (const a of result.new_achievements) side_effects.push({ kind: "achievement_earned", summary: `${a.icon} ${a.title}` });

  // A failed review of a unit already completed: the new attempt doesn't take the completion away.
  const stillCompleted = result.unit_after.status === "completed";
  const standing = stillCompleted ? "the unit stays completed; this attempt doesn't take it away" : "the unit stays pending";
  const retry = stillCompleted ? "optional" : "required";

  if (result.explanation) {
    // Corrected on the server: passed or not, and per question a short feedback that guides.
    const { passed, prompts: feedback } = result.explanation;
    const base = { unit: { slug: unit.slug, title: unit.title }, feedback, module_progress: moduleProgress };
    if (passed) {
      return ok({ result: "passed", ...base, new_achievements: result.new_achievements }, { side_effects, next_actions: stepsToNextActions(snapshot.next, session) });
    }
    return ok(
      { result: "failed", ...base, failed_attempts: result.unit_after.failed_attempts },
      {
        warnings: [{ code: "progress_unchanged", message: `Not passed yet; ${standing}. Help from the feedback without writing the answer for the learner.` }],
        side_effects,
        next_actions: [
          { tool: TOOLS.get_unit_playbook, priority: "recommended", reason: "Work on what the feedback says is missing.", args_hint: { session, unit: unit.slug } },
          { tool: TOOLS.start_check, priority: retry, reason: "Retry when the learner is ready (a new attempt).", args_hint: { session, unit: unit.slug } },
        ],
      },
    );
  }

  const quiz = result.quiz!;
  const score = `${quiz.correct}/${quiz.total}`;
  const shown = displayQuiz(unit, language).questions;
  // Right or wrong per question, never which option was right.
  const question_results = shown.map((q) => ({ n: q.n, correct: !quiz.wrong.includes(q.n) }));
  if (quiz.passed) {
    return ok(
      { result: "passed", unit: { slug: unit.slug, title: unit.title }, score, question_results, module_progress: moduleProgress, new_achievements: result.new_achievements },
      { side_effects, next_actions: stepsToNextActions(snapshot.next, session) },
    );
  }

  const failedAttempts = result.unit_after.failed_attempts;
  const next: NextAction[] = [
    { tool: TOOLS.get_unit_playbook, priority: "recommended", reason: "Work on what went wrong before retrying.", args_hint: { session, unit: unit.slug } },
    { tool: TOOLS.start_check, priority: retry, reason: "Retry when the learner is ready (a new attempt).", args_hint: { session, unit: unit.slug } },
  ];
  if (failedAttempts >= FAILED_ATTEMPTS_BEFORE_SOLUTION) {
    next.push({ tool: TOOLS.request_solution, priority: "optional", reason: "Only if the learner asks: answers unlock after 2 failed attempts.", args_hint: { session, unit: unit.slug } });
  }
  return ok(
    {
      result: "failed",
      unit: { slug: unit.slug, title: unit.title },
      score,
      question_results,
      wrong_questions: quiz.wrong.map((n) => ({ n, prompt: shown.find((q) => q.n === n)?.prompt })),
      failed_attempts: failedAttempts,
      module_progress: moduleProgress,
      misconceptions: unit.playbook.misconceptions,
      first_hint: unit.playbook.hints[0] ?? null,
    },
    {
      warnings: [{ code: "progress_unchanged", message: `Not passed (${score}); ${standing}. Don't reveal the right options.` }],
      side_effects,
      next_actions: next,
    },
  );
}
