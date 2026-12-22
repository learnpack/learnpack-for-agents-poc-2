// "Where the rule comes from": a policy trace already worded by the core (names, the PieceKind and the terms in the
// learner's language). Shared by the chat's help card and the study web; it only renders what it receives.
import { h } from "./dom.js";

export type Origin = Record<string, any>;

/** The rule, its level and scope by name, who set it and since when, and whether it is locked. */
export function ruleOrigin(origin: Origin): HTMLElement {
  const scope = origin.scope ?? {};
  const labels = origin.labels ?? {};
  const where = [scope.tenant, scope.academy, scope.delivery].filter(Boolean).join(" › ");
  const level = [origin.layer_label, scope.piece_kind ?? scope.piece].filter(Boolean).join(" · ");
  const row = (term: string | undefined, value: string | null | undefined) => (term && value ? [h("dt", {}, term), h("dd", {}, value)] : []);
  const since = origin.effective_from ? new Date(origin.effective_from).toLocaleDateString(origin.language ?? undefined, { day: "numeric", month: "long", year: "numeric" }) : null;
  return h(
    "div",
    { class: "rule-origin" },
    h(
      "p",
      { class: "rule-name" },
      h("span", {}, origin.point_label),
      origin.locked && labels.locked ? h("span", { class: "lock-badge small", "data-tip": labels.locked_tip, tabindex: 0 }, labels.locked) : null,
    ),
    h(
      "dl",
      { class: "small" },
      ...row(labels.decided_by, origin.layer === "default" ? labels.default_decider : origin.decided_by),
      ...row(labels.level, level),
      ...row(labels.scope, origin.layer === "default" ? null : where),
      ...row(labels.set_by, origin.set_by),
      ...row(labels.since, since),
    ),
  );
}

/** When the piece's reveal condition decided (not the policy): what it is and how it stands for this learner. */
export function revealOrigin(reveal: Origin): HTMLElement {
  return h("div", { class: "rule-origin" }, h("p", { class: "rule-name" }, h("span", {}, reveal.label)), h("p", { class: "small" }, reveal.detail));
}
