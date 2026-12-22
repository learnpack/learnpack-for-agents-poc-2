import type { ProgramProgress } from "./progress.js";
import type { Evidence, Program } from "./types.js";

export interface EarnedAchievement {
  slug: string;
  title: string;
  icon: string;
  reason: string;
  earned_at: string;
}

/** A review counts when you come back at least a day after finishing the unit. */
const REVIEW_GAP_MS = 86_400_000;

/** Derived from progress + evidence like everything else: an achievement can't exist without evidence. */
export function deriveAchievements(program: Program, progress: ProgramProgress, evidence: Evidence[]): EarnedAchievement[] {
  const earned: EarnedAchievement[] = [];

  for (const m of progress.modules) {
    const def = program.modules.find((d) => d.slug === m.slug)?.achievement;
    if (!def || m.status !== "completed") continue;
    const earnedAt = m.units.map((u) => u.completed_at ?? "").sort().at(-1) ?? "";
    earned.push({ ...def, reason: `You completed the module "${m.title}".`, earned_at: earnedAt });
  }

  const attempts = evidence
    .filter((e) => e.kind === "quiz_attempt")
    .sort((a, b) => a.created_at.localeCompare(b.created_at));

  const perfect = attempts.find((e) => e.score === 1);
  if (perfect) {
    earned.push({ slug: "quiz-perfecto", title: "Perfect quiz", icon: "⭐", reason: "Every answer right in a quiz.", earned_at: perfect.created_at });
  }

  // Passing after a failed try, in a quiz or an explanation: both are graded now.
  const checks = evidence.filter((e) => e.kind === "quiz_attempt" || e.kind === "explanation").sort((a, b) => a.created_at.localeCompare(b.created_at));
  const comeback = checks.find((e) => e.passed && checks.some((f) => f.unit_slug === e.unit_slug && f.passed === false && f.created_at < e.created_at));
  if (comeback) {
    earned.push({ slug: "perseverancia", title: "Perseverance", icon: "💪", reason: "You passed a check after a failed attempt.", earned_at: comeback.created_at });
  }

  // Learning behaviours, not volume: explaining in your own words and coming back to review.
  const approved = evidence.find((e) => e.kind === "explanation" && e.passed === true);
  if (approved) {
    earned.push({ slug: "con-tus-palabras", title: "In your own words", icon: "🗣️", reason: "You passed an explanation written in your own words.", earned_at: approved.created_at });
  }

  const completedAt = new Map(progress.modules.flatMap((m) => m.units).filter((u) => u.completed_at).map((u) => [u.slug, u.completed_at as string]));
  const review = evidence
    .filter((e) => e.kind === "opened")
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .find((e) => {
      const done = completedAt.get(e.unit_slug);
      return done !== undefined && Date.parse(e.created_at) - Date.parse(done) >= REVIEW_GAP_MS;
    });
  if (review) {
    earned.push({ slug: "volviste-a-repasar", title: "Back to review", icon: "🔁", reason: "You came back to a finished unit days later: recalling strengthens memory.", earned_at: review.created_at });
  }

  return earned.sort((a, b) => a.earned_at.localeCompare(b.earned_at));
}
