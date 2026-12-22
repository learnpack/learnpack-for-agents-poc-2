// Usage signals: Assessment computes them over the evidence and sends them to Content as `UsageSignalRaised`.
// A question almost everyone fails, by content version, aggregated and without
// identities. The minimum group comes from Content's `content.signalDataUse` (declared in proposals.ts, with the
// other Content points): the core resolves it and passes it in.
import type { Evidence } from "./types.js";

/** A question fails "almost everyone" from this rate on. */
export const SIGNAL_FAIL_RATE = 0.5;

/** One question's signal: how many learners answered it on that version, how many failed, what they chose instead. */
export interface QuestionSignal {
  content_ref: string;
  question_id: string;
  /** The question's position on that version, to read its options. */
  question_n: number;
  learners: number;
  failed: number;
  /** failed / learners, 0..1. */
  rate: number;
  /** Option number → how many of those who failed chose it. Never who. */
  wrong_options: Record<string, number>;
}

/** The question ids of a content version, by position: evidence keeps positions, a signal keeps ids. */
export type QuestionIds = (contentRef: string) => string[] | null;

/**
 * The usage signals of one piece: per content version, each learner's first quiz attempt on it, and per question
 * how many failed it. Only from the minimum group up and at the threshold or above; identities are counted, never
 * kept. Attempts without a content version or without that version's question ids are left out.
 */
export function usageSignals(evidence: Evidence[], questionIds: QuestionIds, minGroup: number, threshold = SIGNAL_FAIL_RATE): QuestionSignal[] {
  const first = new Map<string, Evidence>(); // content_ref + learner → first attempt
  for (const e of [...evidence].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id)) {
    if (e.kind !== "quiz_attempt" || !e.content_ref) continue;
    const key = `${e.content_ref}\0${e.learner_id}`;
    if (!first.has(key)) first.set(key, e);
  }
  const byRef = new Map<string, Evidence[]>();
  for (const e of first.values()) byRef.set(e.content_ref!, [...(byRef.get(e.content_ref!) ?? []), e]);

  const out: QuestionSignal[] = [];
  for (const [ref, attempts] of [...byRef].sort(([a], [b]) => a.localeCompare(b))) {
    const ids = questionIds(ref);
    if (!ids || attempts.length < minGroup) continue;
    ids.forEach((id, i) => {
      const n = i + 1;
      const wrong = attempts.filter((e) => wrongOf(e).includes(n));
      const rate = wrong.length / attempts.length;
      if (rate < threshold) return;
      const options: Record<string, number> = {};
      for (const e of wrong) {
        const chosen = (e.detail.answers as Record<string, unknown> | undefined)?.[String(n)];
        if (typeof chosen === "number") options[String(chosen)] = (options[String(chosen)] ?? 0) + 1;
      }
      out.push({ content_ref: ref, question_id: id, question_n: n, learners: attempts.length, failed: wrong.length, rate, wrong_options: options });
    });
  }
  return out;
}

function wrongOf(e: Evidence): number[] {
  const wrong = e.detail.wrong;
  return Array.isArray(wrong) ? wrong.filter((n): n is number => typeof n === "number") : [];
}
