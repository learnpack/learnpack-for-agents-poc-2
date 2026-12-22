// The help card: what the learner's institution lets an AI do on this unit, after the tutor asked LearnPack.
// A denial says what the AI can't do here, what it can, and where the rule comes from; an authorization, the same
// in one line. Everything comes worded from the server, in the learner's language: the card only renders it.
import { revealOrigin, ruleOrigin } from "../_shared/policy-rule.js";
import { h, startView, type Body } from "../_shared/view.js";
import "../_shared/check-form.css";
import "../_shared/policy-rule.css";
import "./help.css";

const root = document.getElementById("root")!;

await startView("learnpack-help", {
  onResult: (body) => {
    if (body.words && body.action_required === "help_denied") root.replaceChildren(card(body, false));
    else if (body.words && body.decision === "authorized") root.replaceChildren(card(body, true));
    else if (body.success === false || body.action_required) root.replaceChildren(h("section", { class: "card" }, h("p", {}, body.message ?? "")));
  },
});

function card(body: Body, authorized: boolean): HTMLElement {
  const words = body.words as Body;
  const allowed = (body.allowed_labels ?? []) as string[];
  const reveal = body.reveal_condition as Body | null | undefined;
  const byReveal = !authorized && body.reason === "revealConditionNotMet" && reveal;
  return h(
    "section",
    { class: `card help ${authorized ? "authorized" : "denied"}` },
    h("header", { class: "check-head" }, h("h1", {}, words.heading), body.unit?.title ? h("p", { class: "small muted" }, `${words.unit_prefix} ${body.unit.title}`) : null),
    byReveal ? h("p", {}, body.explanation) : null,
    !authorized
      ? h(
          "div",
          { class: "help-allowed" },
          h("p", { class: "small muted" }, allowed.length ? words.allowed_intro : words.nothing_allowed),
          allowed.length ? h("div", { class: "chips" }, ...allowed.map((label) => h("span", { class: "chip" }, label))) : null,
        )
      : words.also_allowed
        ? h("p", { class: "small muted" }, words.also_allowed)
        : null,
    h("p", { class: "small muted rule-intro" }, words.rule_intro),
    byReveal ? revealOrigin(reveal) : ruleOrigin(body.origin ?? {}),
  );
}
