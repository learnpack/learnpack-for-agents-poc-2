// Studio (moment 2): the content improves, with control. Who you are (a staff person of one institution), the
// institution's acceptance rules, the usage signals with "Improve with AI", the queue of proposals and each one's
// detail. Every rule comes from the core: who accepts, what you may do and why not; this view only words it.
import { lineIcon } from "../../ui/_shared/icons.js";
import { ruleOrigin } from "../../ui/_shared/policy-rule.js";
import { setStaffSession, staffSession, StudioError, studioGet, studioPost, takeStaffEnded, type Body } from "../api.js";
import { ago, h, initials, toast } from "../ui.js";

const ROLE: Record<string, string> = { Author: "Author", AcademyAdmin: "Academy admin", TenantAdmin: "Institution admin" };

const CLASS: Record<string, string> = {
  editorial: "Editorial",
  clarification: "Clarification",
  favorable_correction: "Correction in favor",
  unfavorable_correction: "Correction against",
  requirement_change: "Requirement change",
};
/** The classes a delegation covers, as a phrase: "cambios editoriales y aclaraciones". */
const CLASS_PLURAL: Record<string, string> = {
  editorial: "editorial changes",
  clarification: "clarifications",
  favorable_correction: "corrections in favor",
  unfavorable_correction: "corrections against",
  requirement_change: "requirement changes",
};
const CAUSE: Record<string, string> = { error: "Error", world_change: "Change in the world", improvement: "Improvement" };
/** The causes a delegation covers, as a phrase: "por errores o mejoras". */
const CAUSE_PLURAL: Record<string, string> = { error: "errors", world_change: "changes in the world", improvement: "improvements" };
const ALL_CAUSES = Object.keys(CAUSE);

/** Why you can't, in a few words: the code is the core's (a denial reason or an error), never a rule made here. */
const WHY: Record<string, string> = {
  sameAsProposer: "you proposed it",
  notSubmitted: "it wasn't waiting for acceptance (it was a draft, or already decided or withdrawn)",
  classBelowMinimum: "the class can't be below the minimum",
  agentAcceptanceBlocked: "the institution doesn't let an agent accept",
  noDelegation: "no delegation covers this change",
  delegationNotActive: "the delegation that covers it isn't active",
  not_the_proposer: "only whoever proposed it can do this",
  proposal_not_draft: "it was already sent for acceptance",
  proposal_not_submitted: "only a proposal that was sent can be decided",
  proposal_already_decided: "it is already decided",
  permission_denied: "your role doesn't accept or reject proposals",
  role_mismatch: "your role belongs to another academy",
  stale_proposal: "the piece changed since it was proposed: propose it again",
  acceptance_denied: "its acceptance was denied",
  expired_session_token: "your studio session expired: choose a person again",
  invalid_session_token: "your studio session no longer exists: choose a person again",
  unknown_proposal: "this proposal doesn't exist or isn't your institution's",
};

const why = (r: Body | null | undefined) => (r ? (WHY[r.code] ?? r.message) : "");
/** An agent, by the role the core gives it (never by its id). */
const agentName = (actor: Body) => (actor.agent_role === "reviewer" ? "the reviewer agent" : actor.agent_role === "creator" ? "the creator's agent" : "an agent");
const short = (version: string) => `v${version.split(".").slice(0, 2).join(".")}`;
const list = (names: string[], and = "and") => (names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} ${and} ${names[names.length - 1]}`);
const orList = (names: string[]) => list(names, "or");

function errorText(err: unknown): string {
  if (err instanceof StudioError) return WHY[err.reason ?? ""] ?? WHY[err.code] ?? err.message;
  return (err as Error).message;
}

const ENDED = "Your studio session expired: choose who to enter as.";
/** Where "Switch person" was pressed: a proposal's detail is where the next person goes back to. */
let returnTo: string | null = null;

export async function studioView(rest: string[]): Promise<HTMLElement> {
  if (!staffSession()) return pickerView(takeStaffEnded() ? ENDED : undefined);
  let me: Body;
  try {
    me = await studioGet("/me");
  } catch (err) {
    if (err instanceof StudioError && err.status === 401) return pickerView(ENDED);
    throw err;
  }
  const [what, id] = rest;
  if (what !== "propuesta" || !id) return homeView(me);
  try {
    return await detailView(me, decodeURIComponent(id));
  } catch (err) {
    // Missing, another institution's or another academy's: said here, with the way back to the studio.
    if (err instanceof StudioError && (err.status === 404 || err.status === 403)) return missingView(me, err);
    throw err;
  }
}

function missingView(me: Body, err: StudioError): HTMLElement {
  const text = err.code === "role_mismatch" ? "This proposal belongs to another academy: your role doesn't reach it." : err.code === "unknown_proposal" ? "This proposal doesn't exist or isn't your institution's." : `You can't see it: ${errorText(err)}.`;
  return h(
    "div",
    { class: "studio studio-detail" },
    h("header", { class: "studio-head" }, identity(me), h("a", { class: "small", href: "#/studio" }, "← Back to the studio")),
    h("section", { class: "block" }, h("h1", { class: "detail-title" }, "We couldn't find this proposal"), h("p", { class: "muted" }, text)),
  );
}

// Who you are --------------------------------------------------------------------------------------

async function pickerView(note?: string): Promise<HTMLElement> {
  const { tenants } = await studioGet("/staff");
  return h(
    "div",
    { class: "studio studio-picker" },
    h("header", { class: "studio-head" }, h("p", { class: "studio-kicker" }, "Studio"), h("h1", { class: "display" }, "Enter as…"), h("p", { class: "lede" }, note ?? "The studio is for the people who make the content. Choose a staff member: each institution has its own rules for accepting changes.")),
    ...(tenants as Body[]).map((t) =>
      h("section", { class: "block" }, h("h2", { class: "block-title" }, t.tenant.name), h("div", { class: "who-grid" }, ...(t.people as Body[]).flatMap((p) => (p.roles as Body[]).map((r) => personCard(p, r))))),
    ),
  );
}

function personCard(person: Body, role: Body): HTMLElement {
  const button = h(
    "button",
    { class: "who-card studio-who", type: "button" },
    h("span", { class: "who-face", "aria-hidden": "true" }, initials(person.name)),
    h("span", { class: "who-text" }, h("strong", {}, person.name), h("span", { class: "small muted" }, [ROLE[role.role] ?? role.role, role.academy?.name].filter(Boolean).join(" · "))),
  ) as HTMLButtonElement;
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      const opened = await studioPost("/sessions", { user: person.user, role: role.role });
      setStaffSession(opened.session);
      window.dispatchEvent(new Event("lp:staff"));
      // Back to the proposal you were on (the next person may decide it); if they can't see it, the detail says so.
      const target = returnTo ?? "#/studio";
      returnTo = null;
      if (location.hash !== target) location.hash = target;
      else window.dispatchEvent(new Event("lp:redraw"));
    } catch (err) {
      button.disabled = false;
      toast(`Couldn't enter: ${errorText(err)}`);
    }
  });
  return button;
}

/** "Studio · 4Geeks · Camila Rojas (Author)", and the way back to the picker. */
function identity(me: Body): HTMLElement {
  const change = h("button", { class: "btn ghost small", type: "button" }, "Switch person");
  change.addEventListener("click", () => {
    returnTo = location.hash.startsWith("#/studio/propuesta/") ? location.hash : null;
    setStaffSession(null);
    window.dispatchEvent(new Event("lp:staff"));
    if (location.hash !== "#/studio") location.hash = "#/studio";
    else window.dispatchEvent(new Event("lp:redraw"));
  });
  return h(
    "div",
    { class: "studio-id" },
    h("span", { class: "who-face", "aria-hidden": "true" }, initials(me.user.name)),
    h("p", { class: "small" }, h("strong", {}, `Studio · ${me.tenant.name}`), ` · ${me.user.name} (${ROLE[me.role] ?? me.role})`),
    change,
  );
}

/** The institution's acceptance rules in one line, and where "another person accepts" comes from. */
function rulesStrip(rules: Body): HTMLElement {
  const distinct = rules.distinct_acceptor.value as boolean;
  const others = distinct ? "Another person accepts the rest: nobody accepts what they proposed." : "A person with permission to accept accepts the rest.";
  // What the reviewer agent accepts is the core's answer (agent_accepts); this only words it.
  const agent = rules.agent_accepts as Body[];
  const causes = (cs: string[]) => (ALL_CAUSES.every((c) => cs.includes(c)) ? "" : ` caused by ${orList(cs.map((c) => CAUSE_PLURAL[c] ?? c))}`);
  const text =
    agent.length
      ? `${agent.map((a) => `A delegation («${a.delegation.name}») lets the reviewer agent accept ${list((a.classes as string[]).map((c) => CLASS_PLURAL[c] ?? c))}${causes(a.causes as string[])}.`).join(" ")} ${others}`
      : distinct
        ? "Another person accepts every proposal: nobody accepts what they proposed."
        : "A person with permission to accept accepts every proposal.";
  return h(
    "section",
    { class: "studio-rules", "aria-label": "Acceptance rules" },
    h("p", {}, h("strong", {}, `How ${rules.tenant.name} accepts changes. `), text),
    h("details", { class: "small" }, h("summary", {}, "Where the rule comes from"), ruleOrigin(rules.distinct_acceptor.origin)),
  );
}

// Signals and queue --------------------------------------------------------------------------------

async function homeView(me: Body): Promise<HTMLElement> {
  const [{ signals }, { proposals }] = await Promise.all([studioGet("/signals"), studioGet("/proposals")]);
  const current = (signals as Body[]).filter((s) => s.current);
  return h(
    "div",
    { class: "studio" },
    h("header", { class: "studio-head" }, identity(me), h("h1", { class: "display" }, "Content that improves, under control"), rulesStrip(me.rules)),
    h(
      "section",
      { class: "block" },
      h("h2", { class: "block-title" }, "Usage signals"),
      current.length
        ? h("div", { class: "signals" }, ...current.map((s, i) => signalCard(s, i === 0)))
        : h("p", { class: "muted" }, "No question in your pieces has a signal: half or more of the learners fail none of them."),
    ),
    h(
      "section",
      { class: "block" },
      h("h2", { class: "block-title" }, "Proposals"),
      (proposals as Body[]).length
        ? h("ul", { class: "rows queue" }, ...(proposals as Body[]).map(queueRow))
        : h("p", { class: "muted" }, "No proposals yet. Press «Improve with AI» on a signal: the agent leaves a draft here."),
    ),
  );
}

function signalCard(s: Body, lead: boolean): HTMLElement {
  const q = s.question as Body;
  const wrong = (s.wrong_options as Body[] | null)?.filter((w) => w.text).slice(0, 2) ?? [];
  return h(
    "article",
    { class: `signal${lead ? " lead" : ""}` },
    h("p", { class: "small muted" }, `${s.unit.title} · ${s.program.title}`),
    h("p", { class: "signal-figure" }, h("strong", { class: "num" }, `${s.percent}% fail`), h("span", { class: "muted" }, ` · ${s.learners} learners`)),
    h("p", { class: "signal-q" }, `Question ${q.n}`, q.prompt ? `: «${q.prompt}»` : ""),
    wrong.length ? h("p", { class: "small muted" }, "Most chosen among those who fail: ", wrong.map((w) => `«${w.text}» (${w.learners})`).join(", ")) : null,
    h("div", { class: "doors" }, improveButton(s)),
    h("p", { class: "small muted" }, "The agent reads the signal and the piece and leaves a draft proposal. It isn't applied until it is accepted."),
    piecePeek(s),
  );
}

/**
 * "See the piece": the piece as learners see it now, read only when opened, with the signal's question marked. The
 * right answers only for a role that may see them: the server leaves them out for anyone else.
 */
function piecePeek(s: Body): HTMLElement {
  const body = h("div", { class: "piece-peek-body" }, h("p", { class: "small muted" }, "Loading the piece…"));
  const peek = h("details", { class: "piece-peek" }, h("summary", {}, "See the piece"), body) as HTMLDetailsElement;
  let loaded = false;
  peek.addEventListener("toggle", async () => {
    if (!peek.open || loaded) return;
    loaded = true;
    try {
      const piece = await studioGet(`/pieces/${encodeURIComponent(s.program.slug)}/${encodeURIComponent(s.unit.slug)}`);
      const questions = ((piece.questions as Record<string, Body[]>)[piece.learner_language] ?? []) as Body[];
      const keys = new Map(((piece.keys as Body[] | null) ?? []).map((k) => [k.id, k.accepted as number[]]));
      const flagged = (s.question as Body).id;
      body.replaceChildren(
        h("p", { class: "small muted" }, `${piece.unit.title}${piece.version ? ` · version ${piece.version}` : ""} · as the learners see it`),
        h(
          "ol",
          { class: "piece-qs" },
          ...questions.map((q) =>
            h(
              "li",
              { class: q.id === flagged ? "flagged" : undefined },
              h("p", { class: "q-prompt" }, q.prompt, q.id === flagged ? h("span", { class: "small flag-mark" }, " · the signal's") : null),
              optionList(q.options as string[], piece.reserved_material === "included" ? (keys.get(q.id) ?? null) : null),
            ),
          ),
        ),
        ...(piece.reserved_material === "included" ? [] : [h("p", { class: "small muted" }, "Your role doesn't see the right answers.")]),
      );
    } catch (err) {
      loaded = false;
      body.replaceChildren(h("p", { class: "small muted" }, `Couldn't load the piece: ${(err as Error).message}`));
    }
  });
  return peek;
}

/** A question's options, the right ones marked when the viewer may see them (null: they can't). */
function optionList(options: string[], accepted: number[] | null): HTMLElement {
  return h(
    "ol",
    { class: "opts" },
    ...options.map((o, i) => {
      const right = accepted?.includes(i + 1) ?? false;
      return h("li", { class: right ? "right" : undefined }, o, right ? h("span", { class: "small right-mark" }, " ✓ right") : null);
    }),
  );
}

/** "Improve with AI": a new studio session for you, inside a prefilled message for Claude (also copied). */
function improveButton(s: Body): HTMLElement {
  const button = h("button", { class: "btn primary", type: "button" }, lineIcon("sparkle", 16), "Improve with AI") as HTMLButtonElement;
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      const link = await studioPost("/link", { program: s.program.slug, unit: s.unit.slug, question: s.question.id });
      try {
        await navigator.clipboard.writeText(link.prompt);
      } catch {
        /* clipboard blocked: the prefilled message still carries the session */
      }
      window.open(link.url, "_blank", "noopener");
      toast("We opened Claude with your studio session. If the message doesn't appear, paste it: it is already copied.");
    } catch (err) {
      toast(`Couldn't open Claude: ${errorText(err)}`);
    } finally {
      button.disabled = false;
    }
  });
  return button;
}

function statusPill(p: Body): HTMLElement {
  const label =
    p.status === "accepted" && p.provenance ? `Accepted ${short(p.provenance.version)}` : ({ draft: "Draft", submitted: "To be accepted", accepted: "Accepted", rejected: "Rejected", withdrawn: "Withdrawn" } as Record<string, string>)[p.status] ?? p.status;
  return h("span", { class: `status ${p.status}` }, label);
}

function proposerText(p: Body): string {
  return `${p.proposer.name}${p.proposer.actor_kind === "agent" ? ", through their agent" : ""}`;
}

/** Who accepts it: the reviewer agent under its delegation, or another person (named), or who did. */
function acceptorText(p: Body): string {
  const route = p.acceptance_route as Body | null;
  if (p.status === "accepted" && p.provenance) {
    const by = p.provenance.accepted_by as Body;
    return `Accepted by ${by.actor_kind === "agent" ? agentName(by) : by.name}${p.provenance.delegation ? `, under the delegation «${p.provenance.delegation.name}»` : ""}`;
  }
  if (p.status === "rejected" && p.decided_by) return `Rejected by ${p.decided_by.name}`;
  if (!route) return "";
  if (route.kind === "delegation") return `Once sent, the reviewer agent accepts it, under the delegation «${route.delegation.name}»`;
  const names = (route.acceptors as Body[]).map((a) => a.name);
  const missed = route.delegation_not_applied as Body | null;
  const lead = missed ? `The reviewer agent didn't accept it${missed.reason ? ` (${WHY[missed.reason] ?? missed.reason})` : ""}: a person accepts it` : null;
  if (!names.length) return lead ? `${lead}, but nobody can accept it yet` : "Nobody can accept it yet";
  return `${lead ?? (route.distinct_acceptor.value ? "Another person accepts it" : "Who can accept it")}: ${list(names, "or")}`;
}

function classText(p: Body): string {
  const suggested = CLASS[p.suggested_class] ?? p.suggested_class;
  const min = CLASS[p.computed_minimum_class] ?? p.computed_minimum_class;
  return p.suggested_class === p.computed_minimum_class ? suggested : `${suggested} (minimum: ${min})`;
}

function queueRow(p: Body): HTMLElement {
  return h(
    "li",
    { class: "row queue-row" },
    h(
      "a",
      { class: "row-main", href: `#/studio/propuesta/${encodeURIComponent(p.id)}` },
      h("span", { class: "queue-top" }, statusPill(p), h("span", { class: "row-title" }, p.unit.title), h("span", { class: "tag" }, classText(p))),
      h("span", { class: "small muted" }, `${proposerText(p)} · ${ago(p.created_at)}`),
    ),
    h("p", { class: "small queue-who" }, acceptorText(p)),
  );
}

// One proposal -------------------------------------------------------------------------------------

async function detailView(me: Body, id: string): Promise<HTMLElement> {
  const p = await studioGet(`/proposals/${encodeURIComponent(id)}`);
  return h(
    "div",
    { class: "studio studio-detail" },
    h("header", { class: "studio-head" }, identity(me), h("a", { class: "small", href: "#/studio" }, "← Back to the studio")),
    h(
      "div",
      { class: "detail-head" },
      h("p", { class: "queue-top" }, statusPill(p), h("span", { class: "small muted" }, `${p.program.title} · ${proposerText(p)} · ${ago(p.created_at)}`)),
      h("h1", { class: "detail-title" }, p.unit.title),
      h("p", { class: "small" }, h("strong", {}, "Class: "), classText(p), p.confirmed_class ? ` · confirmed: ${CLASS[p.confirmed_class] ?? p.confirmed_class}` : "", h("strong", {}, " · Cause: "), CAUSE[p.cause] ?? p.cause),
    ),
    h("section", { class: "block" }, h("h2", { class: "block-title" }, "Reason"), h("p", { class: "reason" }, p.rationale)),
    diffBlock(p),
    impactBlock(p),
    whoBlock(p),
    actions(p),
  );
}

function diffBlock(p: Body): HTMLElement {
  const before = new Map((p.diff.before as Body[]).map((q) => [q.id, q]));
  const keys = p.reserved_material === "included";
  const options = (q: Body) => optionList(q.options as string[], keys ? (q.accepted as number[]) : null);
  const side = (label: string, q: Body | undefined) => h("div", { class: "side" }, h("p", { class: "side-label small" }, label), q ? h("p", { class: "q-prompt" }, q.prompt) : h("p", { class: "muted" }, "—"), q ? options(q) : null);
  return h(
    "section",
    { class: "block" },
    h("h2", { class: "block-title" }, "Before and after"),
    ...(p.diff.after as Body[]).map((after) => h("div", { class: "compare" }, side("Before", before.get(after.id)), side("After", after))),
    keys ? null : h("p", { class: "small muted" }, "Your role doesn't see the answer keys: before and after show only the question and the options."),
  );
}

function impactBlock(p: Body): HTMLElement {
  const impact = p.impact as Body | null;
  if (!impact) {
    return h(
      "section",
      { class: "block" },
      h("h2", { class: "block-title" }, "Impact"),
      h("p", { class: "muted" }, p.submitted_at ? "The institution doesn't allow measuring the impact: it is accepted without a report." : "The impact report is computed when it is sent for acceptance."),
    );
  }
  const lost = impact.completions_lost as number;
  return h(
    "section",
    { class: "block" },
    h("h2", { class: "block-title" }, "Impact"),
    h("p", { class: "impact-line" }, h("strong", {}, `${impact.learners_with_evidence} learners have evidence on this piece`), " · ", lost === 0 ? "under the institution's policy, nobody loses what they completed" : `under the institution's policy, ${lost} completions would be lost`),
    h(
      "ul",
      { class: "impact-groups small" },
      ...(p.impact_groups as Body[]).map((g) => h("li", {}, h("strong", {}, g.name), `: ${g.passes_that_would_fail} who passed would fail · ${g.fails_that_would_pass} who failed would pass`)),
    ),
  );
}

/** Who accepts it now, or who did and how: the version, its tag and the delegation. */
function whoBlock(p: Body): HTMLElement {
  const prov = p.provenance as Body | null;
  const denials = p.denials as Body[];
  return h(
    "section",
    { class: "block" },
    h("h2", { class: "block-title" }, prov ? "Provenance" : "Who accepts"),
    prov
      ? h(
          "div",
          { class: "provenance" },
          h("p", {}, h("span", { class: "version-badge" }, `Version ${prov.version}`), " ", h("code", { class: "small" }, prov.tag)),
          h("p", { class: "small" }, `${acceptorText(p)} · ${ago(prov.accepted_at)}`),
          prov.change_note ? h("p", { class: "small" }, h("strong", {}, "Note for the learners: "), prov.change_note) : null,
        )
      : h("p", {}, acceptorText(p) || "—"),
    p.acceptance_route?.shadow ? h("p", { class: "small muted" }, `The delegation «${p.acceptance_route.shadow.name}» is only observing: it records whether it would have accepted.`) : null,
    p.status === "rejected" && p.decision_note ? h("p", { class: "small" }, h("strong", {}, "Why it was rejected: "), p.decision_note) : null,
    denials.length
      ? h("div", { class: "small denials" }, h("p", { class: "muted" }, "Recorded refusals:"), h("ul", {}, ...denials.map((d) => h("li", {}, `${d.actor_kind === "agent" ? agentName(d) : d.name}: ${WHY[d.reason] ?? d.message} · ${ago(d.created_at)}`))))
      : null,
  );
}

/** The buttons the viewer may use, each disabled with the core's reason when they can't. */
function actions(p: Body): HTMLElement | null {
  const v = p.viewer as Body;
  const box = h("section", { class: "block studio-actions" });
  const status = h("div", { class: "action-status", "aria-live": "polite" });
  const buttons: HTMLButtonElement[] = [];
  const busy = (on: boolean, text?: string) => {
    for (const b of buttons) b.disabled = on || b.dataset.allowed !== "true";
    status.replaceChildren(on && text ? h("p", { class: "working small muted" }, h("span", { class: "dots", "aria-hidden": "true" }), text) : "");
    if (on) box.dataset.busy = "true";
    else delete box.dataset.busy;
  };
  const run = async (text: string, act: () => Promise<string>) => {
    busy(true, text);
    try {
      toast(await act());
      window.dispatchEvent(new Event("lp:redraw"));
    } catch (err) {
      busy(false);
      toast(`That didn't work: ${errorText(err)}`);
      // A refusal or a conflict means the page is behind the server (decided elsewhere, the piece moved): show
      // what holds now. Otherwise a redraw skipped meanwhile can happen now.
      if (err instanceof StudioError && (err.status === 403 || err.status === 409)) window.dispatchEvent(new Event("lp:redraw"));
      else window.dispatchEvent(new Event("lp:idle"));
    }
  };
  const action = (label: string, allowed: boolean, reason: Body | null, verb: string, kind: "primary" | "secondary" | "ghost", onClick: () => void) => {
    const button = h("button", { class: `btn ${kind}`, type: "button", disabled: !allowed, "data-allowed": String(allowed) }, label) as HTMLButtonElement;
    button.addEventListener("click", onClick);
    buttons.push(button);
    return h("div", { class: "action" }, button, !allowed && reason ? h("p", { class: "small muted why" }, `You can't ${verb}: ${why(reason)}.`) : null);
  };
  const open = p.status === "draft" || p.status === "submitted";
  if (!open) return null;
  const items: HTMLElement[] = [];
  const id = encodeURIComponent(p.id);
  // Sending and withdrawing are the proposer's own steps: someone else isn't shown them at all.
  const mine = (r: Body | null) => r?.code !== "not_the_proposer";

  if (p.status === "draft" && mine(v.reasons.submit)) {
    const delegated = p.acceptance_route?.kind === "delegation";
    items.push(
      action("Send for acceptance", v.can_submit, v.reasons.submit, "send it", "primary", () =>
        void run(delegated ? "Sending… the reviewer agent accepts it and the version is published…" : "Sending for acceptance…", async () => {
          const sent = await studioPost(`/proposals/${id}/submit`);
          if (sent.route === "accepted") return `Accepted by the reviewer agent: version ${sent.proposal.provenance?.version ?? "(new)"} is published.`;
          // A conflict stops anyone accepting it, a person too: say only that.
          if (sent.error === "stale_proposal") return `Sent, but ${WHY.stale_proposal}.`;
          if (sent.error) return `Sent. The reviewer agent couldn't accept it (${WHY[sent.reason ?? ""] ?? WHY[sent.error] ?? "publishing failed"}): a person accepts it.`;
          return "Sent. Now another person accepts it.";
        }),
      ),
    );
  }
  if (p.status === "submitted") {
    const note = h("textarea", { rows: 2, maxlength: 2000, "aria-label": "Change note for the learners (optional)", placeholder: "Change note for the learners (optional)" }) as HTMLTextAreaElement;
    items.push(
      h(
        "div",
        { class: "action-group" },
        v.can_accept ? note : null,
        action("Accept", v.can_accept, v.reasons.accept, "accept it", "primary", () =>
          void run("Publishing the version…", async () => {
            const done = await studioPost(`/proposals/${id}/accept`, note.value.trim() ? { change_note: note.value.trim() } : {});
            return `Accepted: version ${done.provenance?.version ?? "(new)"} is published.`;
          }),
        ),
      ),
    );
    const reasonBox = h("textarea", { rows: 2, maxlength: 2000, "aria-label": "Why you reject it", placeholder: "Why you reject it (required)" }) as HTMLTextAreaElement;
    // Whoever proposed it doesn't decide it (four eyes, the core's reason): they withdraw it instead, so the reject
    // box isn't shown to them at all.
    const ownProposal = v.reasons.reject?.code === "sameAsProposer";
    const reject = action("Reject with this note", v.can_reject, v.reasons.reject, "reject it", "secondary", () =>
      void run("Rejecting…", async () => {
        await studioPost(`/proposals/${id}/reject`, { note: reasonBox.value });
        return "Proposal rejected.";
      }),
    );
    const rejectButton = reject.querySelector("button")!;
    if (v.can_reject) {
      rejectButton.disabled = true;
      reasonBox.addEventListener("input", () => {
        rejectButton.dataset.allowed = String(Boolean(reasonBox.value.trim()));
        rejectButton.disabled = !reasonBox.value.trim();
      });
      rejectButton.dataset.allowed = "false";
    }
    if (!ownProposal) items.push(h("div", { class: "action-group" }, v.can_reject ? reasonBox : null, reject));
  }
  if (mine(v.reasons.withdraw)) {
    items.push(
      action("Withdraw", v.can_withdraw, v.reasons.withdraw, "withdraw it", "ghost", () =>
        void run("Withdrawing…", async () => {
          await studioPost(`/proposals/${id}/withdraw`);
          return "Proposal withdrawn.";
        }),
      ),
    );
  }
  if (!items.length) return null;
  box.append(h("h2", { class: "block-title" }, "What you can do"), h("div", { class: "action-row" }, ...items), status);
  return box;
}
