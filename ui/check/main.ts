import { contentChanged, contentChangedCard, openForm, quizForm, resultBlock, type CheckDeps } from "../_shared/check-form.js";
import { h, startView, type Body } from "../_shared/view.js";

const root = document.getElementById("root")!;
let session: string | undefined;

const ready = startView("learnpack-check", {
  onInput: (args) => {
    if (typeof args.session === "string") session = args.session;
  },
  onResult: (body) => {
    session ??= body.session;
    if (body.questions || body.prompts) void openCheck(body);
    else if (body.result) root.replaceChildren(h("section", { class: "card" }, ...resultBlock(body)));
    // The tutor submitted (not this card): the same answer tells it to open a new attempt, so the card doesn't offer
    // one too (two open attempts, two quizzes). `deps` is defined once the view is connected (below): wait for it.
    else if (contentChanged(body)) void ready.then(() => root.replaceChildren(contentChangedCard(body.unit?.title ?? "Check", body.unit?.slug, { ...deps, restart: undefined })));
    else if (body.action_required || body.success === false) root.replaceChildren(h("section", { class: "card" }, h("p", {}, body.message ?? "Couldn't open the check.")));
  },
});
const app = await ready;

/** In the chat, the card grades through MCP and tells the tutor what happened inside it. */
const deps: CheckDeps = {
  async send(attemptId, answers) {
    if (!session) return null;
    try {
      const res = await app.callServerTool({ name: "submit_check", arguments: { session, attempt_id: attemptId, answers } });
      const body = res.structuredContent as Body;
      // The tutor doesn't see what happens inside the card unless we tell it. Open answers go with their
      // text: the feedback alone doesn't say what the learner wrote.
      const written = typeof Object.values(answers)[0] === "string" ? { answers } : {};
      await app.updateModelContext({ content: [{ type: "text", text: `Result of the check on the card: ${JSON.stringify({ ...summaryFor(body), ...written })}` }] });
      return body;
    } catch {
      return null;
    }
  },
  /** The piece changed while the attempt was open: a new attempt on the current version, and the tutor is told. */
  async restart(unit) {
    if (!session) return null;
    try {
      const res = await app.callServerTool({ name: "start_check", arguments: { session, unit } });
      const body = res.structuredContent as Body;
      if (!body?.attempt_id) return null;
      await app.updateModelContext({ content: [{ type: "text", text: `The check had a new version: a new attempt started on the card (${body.attempt_id}).` }] });
      return body;
    } catch {
      return null;
    }
  },
  /**
   * The learner submitted here, so the tutor hasn't spoken yet. claude.ai doesn't let an App send
   * messages on the user's behalf, only prepare one in the chat box; we prepare it right away and say so.
   */
  afterSubmit(result) {
    if (!result.result) return [];
    const text = handoff(result);
    void app.sendMessage({ role: "user", content: [{ type: "text", text }] });
    return [h("p", { class: "small muted handoff" }, "Your tutor already has the result. Send the message prepared in the chat to go on.")];
  },
};

/**
 * Hosts re-mount a card when it scrolls back into view and replay the original start_check result,
 * which is an empty quiz. The server knows whether this attempt was already submitted, so ask first.
 */
async function openCheck(body: Body): Promise<void> {
  root.replaceChildren(h("section", { class: "card" }, h("p", { class: "small muted" }, "Loading…")));
  let graded: Body | undefined;
  try {
    const res = await app.callServerTool({ name: "get_check_result", arguments: { session, attempt_id: body.attempt_id } });
    graded = (res.structuredContent as Body | undefined)?.graded;
  } catch {
    graded = undefined;
  }
  if (graded) {
    root.replaceChildren(h("section", { class: "card" }, h("header", { class: "check-head" }, h("h1", {}, body.unit.title)), ...resultBlock(graded, body.questions ?? [])));
  } else {
    root.replaceChildren(body.questions ? quizForm(body, deps) : openForm(body, deps));
  }
}

function summaryFor(body: Body): Record<string, unknown> {
  const { result, action_required, score, unit, module_progress, new_achievements, wrong_questions, feedback, message } = body;
  return { result, action_required, score, unit, module_progress, new_achievements, wrong_questions, feedback, message };
}

/** The message the card prepares in the chat box, in the learner's words. */
export function handoff(result: Body): string {
  if (!result.score) {
    return result.result === "passed" ? "Done, my answers passed. What's next?" : "My answers haven't passed yet. Can you help me with what is missing?";
  }
  return result.result === "failed" ? `I took the quiz and got ${result.score}. Can you help me with the ones I missed?` : `Done, I got ${result.score}. What's next?`;
}
