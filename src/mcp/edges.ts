import type { Snapshot } from "../core/learning.js";
import type { Step } from "../domain/next.js";
import type { Unit } from "../domain/types.js";
import { TOOLS } from "./catalog.js";
import type { DiscoveryPath, DiscoveryPathThinkItem, NextAction } from "./respond.js";

/** Domain steps are interface-agnostic pedagogical decisions; here they become graph edges. */
export function stepsToNextActions(steps: Step[], session: string): NextAction[] {
  return steps.flatMap((s): NextAction[] => {
    const args = { session, unit: s.unit };
    switch (s.action) {
      case "retry_check":
        return [
          { tool: TOOLS.get_unit_playbook, priority: "recommended", reason: `${s.reason} Go over the recorded misconceptions first.`, args_hint: args },
          { tool: TOOLS.start_check, priority: s.priority, reason: s.reason, args_hint: args },
        ];
      case "continue_unit":
      case "start_unit":
      case "open_ide":
      case "deliver_project":
        return [{ tool: TOOLS.get_unit, priority: s.priority, reason: s.reason, args_hint: args }];
      case "review":
        return [{ tool: TOOLS.get_unit, priority: s.priority, reason: s.reason, args_hint: { ...args, mode: "review" } }];
      case "see_progress":
        return [{ tool: TOOLS.get_progress, priority: s.priority, reason: s.reason, args_hint: { session } }];
      case "program_completed":
        return [{ tool: TOOLS.get_progress, priority: s.priority, reason: s.reason, args_hint: { session } }];
    }
  });
}

const MAX_THINK_ITEMS = 5;

/**
 * The pedagogical strategies for this unit and this learner, as `think` items: suggested judgment,
 * never a script and never a gate. A failed attempt puts the registered misconception first.
 */
export function unitDiscoveryPath(snapshot: Snapshot, unit: Unit, mode: "learn" | "review"): DiscoveryPath {
  const { program, learner } = snapshot;
  const unitProgress = snapshot.progress.modules.flatMap((m) => m.units).find((u) => u.slug === unit.slug);
  const failed = (unitProgress?.failed_attempts ?? 0) > 0;

  const ids = [
    ...(failed ? ["address_misconception"] : []),
    ...(mode === "review" ? ["retrieval_practice"] : []),
    ...unit.playbook.strategies,
  ];

  const think: DiscoveryPathThinkItem[] = [...new Set(ids)]
    .slice(0, MAX_THINK_ITEMS)
    .map((id) => program.strategies[id])
    .filter(Boolean)
    .map((s) => ({ kind: "think", id: s.id, title: s.title, why: s.why, look_for: s.look_for }));

  return {
    goal:
      mode === "review"
        ? `Review "${unit.title}" with ${learner.name}, recalling before rereading`
        : `Teach "${unit.title}" to ${learner.name}, starting from what they already know`,
    items: [
      ...think,
      {
        kind: "tool",
        id: "unit_playbook",
        tool: TOOLS.get_unit_playbook,
        why: "Objectives, typical misconceptions and hints in order, without answers",
        look_for: ["misconceptions", "hints", failed ? "last_attempt.wrong_questions" : "objectives"],
        available: true,
      },
      {
        kind: "tool",
        id: "where_am_i",
        tool: TOOLS.get_progress,
        why: "Place the unit in the program if the learner asks what it is for",
        look_for: ["current module", "what comes next"],
        available: true,
      },
    ],
    non_effects: [
      "Skipping is fine: discovery_path doesn't block start_check",
      "Reading the unit doesn't complete it (except readings)",
      "The agent doesn't record progress: only submit_check does",
    ],
  };
}
