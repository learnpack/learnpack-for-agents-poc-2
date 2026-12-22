// The studio's REST adapter (/api/studio), for the web's #/studio. Like the learner's API, it only translates: the
// queue, who accepts, what the viewer may do and which keys a role sees all come from the core. Identity is
// demo-grade like `?as=`: the web picks a staff person, opens a staff session (`POST /sessions`) and sends it
// in the `x-staff-session` header; the live feed takes it as `?session=` (an EventSource sends no headers).
import { Router, type NextFunction, type Request, type Response } from "express";
import { CoreError, type LearningCore, type StudioFeedItem } from "../core/learning.js";
import { isChangeClass } from "../domain/proposals.js";
import { isStaffRole, type StaffRole } from "../domain/staff.js";

/** The chat "Improve with AI" opens, with the message prefilled (it can't be sent for the person). */
const CHAT_URL = "https://claude.ai/new?q=";
export const STAFF_SESSION_HEADER = "x-staff-session";
const FEED_REPLAY = 15;
const FEED_PING_MS = 25_000;

const ROLE_LABEL: Record<StaffRole, string> = { Author: "content authoring", AcademyAdmin: "academy administration", TenantAdmin: "institution administration" };

/** Status codes for the studio: a session problem is 401, a refusal 403, a proposal in the wrong state 409. */
function statusOf(code: string): number {
  if (code === "invalid_session_token" || code === "expired_session_token") return 401;
  if (code === "permission_denied" || code === "role_mismatch" || code === "acceptance_denied" || code === "not_the_proposer") return 403;
  if (code === "stale_proposal" || code.startsWith("proposal_not_") || code === "proposal_already_decided") return 409;
  if (code.startsWith("unknown_")) return 404;
  return 400;
}

export function studioApiRouter(core: LearningCore): Router {
  const studio = Router();
  const sessionOf = (req: Request): string => {
    const token = req.header(STAFF_SESSION_HEADER);
    if (!token) throw new CoreError("invalid_session_token", `No staff session: open one with POST /api/studio/sessions and send it in ${STAFF_SESSION_HEADER}.`);
    return token;
  };
  const optionalText = (v: unknown): string | null => (typeof v === "string" ? v : null);

  /** Who the studio can act as: each tenant's staff with their roles (the "Entrar como…" picker). */
  studio.get("/staff", (_req, res) => {
    res.json({ tenants: core.staffDirectory() });
  });

  /** Opens a staff session for a person and one of their roles (the core checks the role is theirs). */
  studio.post("/sessions", (req, res) => {
    const user = String(req.body?.user ?? "");
    const role = req.body?.role;
    // A malformed request, not a missing resource: 400 (the core's `unknown_role` would read as a 404).
    if (!isStaffRole(role)) throw new CoreError("invalid_role", `"${String(role)}" is not a staff role.`);
    const session = core.createStaffSession(user, role);
    res.status(201).json({ session, ...whoAmI(core, session) });
  });

  /** The session's person, tenant and role, and the tenant's acceptance rules (the studio's header and strip). */
  studio.get("/me", (req, res) => {
    const session = sessionOf(req);
    res.json({ ...whoAmI(core, session), rules: core.acceptanceRules(session) });
  });

  studio.get("/signals", (req, res) => {
    res.json({ signals: core.contentSignals(sessionOf(req)) });
  });

  studio.get("/proposals", (req, res) => {
    res.json({ proposals: core.proposalQueue(sessionOf(req)) });
  });

  studio.get("/proposals/:id", (req, res) => {
    res.json(core.proposalDetail(sessionOf(req), req.params.id));
  });

  studio.get("/pieces/:program/:unit", (req, res) => {
    res.json(core.stagedPiece(sessionOf(req), req.params.program, req.params.unit));
  });

  studio.get("/delegations", (req, res) => {
    res.json({ delegations: core.delegations(sessionOf(req)) });
  });

  /** The proposer sends it (from the web, never the agent). Under an active delegation it may come back accepted. */
  studio.post("/proposals/:id/submit", async (req, res) => {
    const session = sessionOf(req);
    const sent = await core.submitForAcceptance(session, req.params.id);
    res.json({ route: sent.route, error: sent.error, proposal: core.proposalDetail(session, req.params.id) });
  });

  studio.post("/proposals/:id/accept", async (req, res) => {
    const session = sessionOf(req);
    const b = req.body ?? {};
    if (b.confirmed_class != null && !isChangeClass(b.confirmed_class)) throw new CoreError("invalid_change_class", `"${String(b.confirmed_class)}" is not a ChangeClass.`);
    await core.acceptProposal({ session }, req.params.id, { change_note: optionalText(b.change_note), confirmed_class: b.confirmed_class ?? null });
    res.json(core.proposalDetail(session, req.params.id));
  });

  studio.post("/proposals/:id/reject", (req, res) => {
    const session = sessionOf(req);
    core.rejectProposal(session, req.params.id, optionalText(req.body?.note));
    res.json(core.proposalDetail(session, req.params.id));
  });

  studio.post("/proposals/:id/withdraw", (req, res) => {
    const session = sessionOf(req);
    core.withdrawProposal(session, req.params.id);
    res.json(core.proposalDetail(session, req.params.id));
  });

  /**
   * "Improve with AI": a new staff session for the same person and role (the agent's), inside a prefilled message
   * that says who they are, which signal and what is expected (a draft; nothing applies until it is accepted). It
   * never carries the creator's key nor the connector's URL: the studio connector is already added in the chat.
   */
  studio.post("/link", (req, res) => {
    const ctx = core.resolveStaffSession(sessionOf(req));
    const program = String(req.body?.program ?? "");
    const unitSlug = String(req.body?.unit ?? "");
    // Reading the piece checks it is the tenant's and within the role's scope.
    const piece = core.stagedPiece(ctx.session, program, unitSlug);
    const question = req.body?.question;
    const signal = piece.signals.find((s) => s.current && (question == null || s.question.id === question || s.question.n === Number(question))) ?? null;
    const token = core.createStaffSession(ctx.user.id, ctx.role);
    const what = signal
      ? `${signal.percent}% of ${signal.learners} learners fail question ${signal.question.n} of «${piece.unit.title}»${signal.question.prompt ? ` («${signal.question.prompt}»)` : ""}.`
      : `I want to improve «${piece.unit.title}».`;
    // Principles, not steps: what is true and what is wanted; the agent chooses how to get there.
    const prompt =
      `I'm ${ctx.user.name}, from the ${ROLE_LABEL[ctx.role]} team at ${ctx.tenant.name}, in the LearnPack studio. ${what} ` +
      `I want to understand why and, if the cause is in the piece, a draft proposal with its reason. ` +
      `Nothing changes for the learners until it is accepted under the rules of ${ctx.tenant.name}. My studio session is ${token}`;
    res.json({ prompt, url: CHAT_URL + encodeURIComponent(prompt) });
  });

  /**
   * The studio's live feed. What the session may see, what is replayed on connecting and until when the
   * session lasts are the core's (`studioFeed`); this only streams it, and ends the stream once the session expires
   * or is gone (the web then asks who you are again).
   */
  studio.get("/events", (req, res) => {
    const feed = core.studioFeed(String(req.query.session ?? ""), FEED_REPLAY);
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
    const send = (item: StudioFeedItem) => res.write(`event: ${item.type}\ndata: ${JSON.stringify(item.data)}\n\n`);
    for (const item of feed.replay) send(item);
    let offEvent = () => {};
    let offAction = () => {};
    let ping: ReturnType<typeof setInterval> | undefined;
    const stop = () => {
      offEvent();
      offAction();
      clearInterval(ping);
    };
    const forward = (item: StudioFeedItem) => {
      if (!feed.active()) {
        stop();
        res.end();
        return;
      }
      if (feed.includes(item)) send(item);
    };
    offEvent = core.events.on("domain_event", ({ data }: { data: StudioFeedItem["data"] }) => forward({ type: "domain_event", data } as StudioFeedItem));
    offAction = core.events.on("agent_action", ({ data }: { data: StudioFeedItem["data"] }) => forward({ type: "agent_action", data } as StudioFeedItem));
    ping = setInterval(() => {
      if (!feed.active()) {
        stop();
        res.end();
        return;
      }
      res.write(": ping\n\n");
    }, FEED_PING_MS);
    req.on("close", stop);
  });

  studio.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof CoreError) {
      res.status(statusOf(err.code)).json({ code: err.code, message: err.message, ...(err.details.reason ? { reason: err.details.reason } : {}) });
      return;
    }
    console.error("[studio api]", err);
    res.status(500).json({ code: "internal", message: "Internal server error" });
  });

  return studio;
}

function whoAmI(core: LearningCore, session: string) {
  const ctx = core.resolveStaffSession(session);
  return {
    user: { id: ctx.user.id, name: ctx.user.name },
    tenant: { id: ctx.tenant.id, name: ctx.tenant.name },
    academy: ctx.academy,
    role: ctx.role,
    permissions: ctx.permissions,
  };
}
