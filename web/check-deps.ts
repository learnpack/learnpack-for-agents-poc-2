// The lesson's own check form: how it reaches the server. The page shows the questions before any attempt exists
// (opening the page leaves none behind), so the attempt opens when the learner sends, on the version the page showed.
// If the piece got a new version in between, the core refuses, and the shared card says so and starts over here.
import type { Body, CheckDeps } from "../ui/_shared/check-form.js";
import { ApiError } from "./api.js";

type Call = (path: string, body?: unknown) => Promise<Body>;

/** What the server said that this form can act on: the questions changed, or that attempt is already closed. */
const STALE = new Set(["content_changed", "attempt_closed"]);

/** The card's body for a unit's check, as the REST unit page describes it (no attempt yet: it opens on send). */
export function checkFormBody(unit: { slug: string; title: string }, check: Body): Body {
  return {
    attempt_id: null,
    unit: { slug: unit.slug, title: unit.title },
    content_ref: check.content_ref ?? null,
    ...(check.kind === "quiz" ? { questions: toCardQuestions(check.questions as Body[]) } : { prompts: check.prompts }),
  };
}

export function toCardQuestions(questions: Body[]) {
  return questions.map((q) => ({ n: q.n, prompt: q.prompt, options: (q.options as string[]).map((text, i) => ({ n: i + 1, text })) }));
}

/**
 * The form's deps. `send` opens the attempt on the version shown and grades it; a refusal for a new version comes back
 * as the card's `content_changed`, any other failure as null (the attempt is kept, so a retry doesn't open another).
 * `restart` fetches the unit again and hands the card the current questions.
 */
export function lessonCheckDeps(
  at: { program: string; unit: string; contentRef: string | null },
  api: { get: Call; post: Call },
  onGraded?: (result: Body) => void,
): CheckDeps {
  let attempt: string | null = null;
  let shown = at.contentRef;
  return {
    async send(_id, answers) {
      try {
        attempt ??= (await api.post(`/programs/${at.program}/units/${at.unit}/check`, { content_ref: shown })).attempt_id as string;
        const result = await api.post(`/checks/${attempt}`, { answers });
        onGraded?.(result);
        return result;
      } catch (err) {
        if (err instanceof ApiError && STALE.has(err.code)) {
          attempt = null;
          return { action_required: "content_changed" };
        }
        return null;
      }
    },
    async restart() {
      try {
        const fresh = await api.get(`/programs/${at.program}/units/${at.unit}`);
        if (!fresh.check) return null;
        attempt = null;
        shown = fresh.check.content_ref ?? null;
        return checkFormBody(fresh.unit as { slug: string; title: string }, fresh.check as Body);
      } catch {
        return null;
      }
    },
  };
}
