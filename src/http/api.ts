// The REST adapter for the study UI. Like the MCP adapter, it only translates: every decision (access, progress,
// grading, gates, what's next) comes from the core. Identity is demo-grade: `?as=<learner>`, and a learner is a
// User of one tenant, so the tenant comes with them.
import { Router, type NextFunction, type Request, type Response } from "express";
import { CoreError, DEMO_LEARNER_ID, type LearningCore } from "../core/learning.js";
import { tutorKindOf } from "../auth.js";
import { isAssistanceKind } from "../domain/assistance.js";
import type { AgentAction, DomainEvent } from "../store/store.js";
import { aiPolicyDto, gradedDto, helpDto, learnerHome, noteDto, notesPage, programDetail, unitDetail } from "./dto.js";

/** The chat the "Seguir con mi tutor" button opens, with the message prefilled (it can't be sent for the learner). */
const CHAT_URL = "https://claude.ai/new?q=";

export function apiRouter(core: LearningCore): Router {
  const api = Router();
  const learnerOf = (req: Request): string => {
    const as = req.query.as ?? req.header("x-learner");
    return typeof as === "string" && as ? as : DEMO_LEARNER_ID;
  };
  const notesOn = (learner: string, program: string, unit: string) => ({
    saved: core.notesOnUnit(learner, program, unit, "saved"),
    proposed: core.notesOnUnit(learner, program, unit, "proposed"),
  });
  /** A unit page: the unit, the learner's work and notes, and what an AI may do on it (the side panel says it). */
  const unitPage = (learner: string, snapshot: Parameters<typeof unitDetail>[0], unit: Parameters<typeof unitDetail>[1]) => ({
    ...unitDetail(snapshot, unit, notesOn(learner, snapshot.program.slug, unit.slug)),
    ai_policy: aiPolicyDto(core.aiPolicy({ learner, program: snapshot.program.slug, unit: unit.slug, delivery: snapshot.delivery.id })),
  });

  api.get("/learners", (_req, res) => {
    res.json({ learners: core.store.listAllLearners().map((l) => ({ id: l.id, name: l.name, goal: l.goal, tenant: l.tenant_id })) });
  });

  /** The institutions the demo can show, each with its learners: the web switches between them. */
  api.get("/tenants", (_req, res) => {
    res.json({
      tenants: core.tenants().map(({ tenant, learners }) => ({
        id: tenant.id,
        name: tenant.name,
        learners: learners.map((l) => ({ id: l.id, name: l.name, goal: l.goal })),
      })),
    });
  });

  api.get("/me", (req, res) => {
    res.json(learnerHome(core, learnerOf(req)));
  });

  api.get("/programs/:program", (req, res) => {
    res.json(programDetail(core.snapshot(learnerOf(req), req.params.program)));
  });

  api.get("/programs/:program/units/:unit", (req, res) => {
    const learner = learnerOf(req);
    const unit = core.unit(req.params.program, req.params.unit);
    res.json(unitPage(learner, core.snapshot(learner, req.params.program), unit));
  });

  /** Landing on a lesson is evidence ("opened"), as get_unit is in the chat; a reading completes on open. */
  api.post("/programs/:program/units/:unit/open", (req, res) => {
    const learner = learnerOf(req);
    const { unit, snapshot } = core.openUnit(learner, req.params.program, req.params.unit, "web");
    res.json(unitPage(learner, snapshot, unit));
  });

  /**
   * A tutor asks before helping (RequestHelp): the same decision as request_help in the chat. The caller's kind
   * comes from its credential, never from the body; this API has no tutor credential yet (see TUTOR_CREDENTIALS).
   */
  api.post("/programs/:program/units/:unit/help", (req, res) => {
    const b = req.body ?? {};
    if (!isAssistanceKind(b.kind)) throw new CoreError("invalid_assistance_kind", "kind must be an AssistanceKind.");
    const result = core.requestHelp({
      learner: learnerOf(req),
      program: req.params.program,
      unit: req.params.unit,
      kind: b.kind,
      question: typeof b.question === "string" ? b.question : null,
      code: typeof b.code === "string" ? b.code : null,
      channel: "api",
      tutorKind: tutorKindOf("web_demo"),
    });
    res.json(helpDto(result));
  });

  /** A project is delivered as a link to the work; it counts as done and waits for a mentor's review. */
  api.post("/programs/:program/units/:unit/deliver", (req, res) => {
    const learner = learnerOf(req);
    const { unit, snapshot } = core.deliverProject(learner, req.params.program, req.params.unit, String(req.body?.url ?? ""), "web");
    res.json(unitDetail(snapshot, unit, notesOn(learner, req.params.program, unit.slug)));
  });

  /** "Lo hice": a practice the platform doesn't grade yet. */
  api.post("/programs/:program/units/:unit/done", (req, res) => {
    const learner = learnerOf(req);
    const { unit, snapshot } = core.reportPractice(learner, req.params.program, req.params.unit, "web");
    res.json(unitDetail(snapshot, unit, notesOn(learner, req.params.program, unit.slug)));
  });

  /** The learner's choice in a program (their company): every unit that varies by it shows that option. */
  api.put("/programs/:program/choices/:choice", (req, res) => {
    res.json({ choices: core.choose(learnerOf(req), req.params.program, req.params.choice, String(req.body?.option ?? "")) });
  });

  /** A package's images. The URL carries the version, so it never changes: cached for good. */
  api.get("/assets/:pkg/:version/:name", (req, res) => {
    const file = core.asset(req.params.pkg, req.params.version, req.params.name);
    if (!file) throw new CoreError("unknown_asset", "No such image.");
    res.sendFile(file, { headers: { "cache-control": "public, max-age=31536000, immutable" } });
  });

  api.post("/programs/:program/units/:unit/check", (req, res) => {
    const learner = learnerOf(req);
    // The web shows the questions before the attempt opens: it says which version it showed them on.
    const shown = typeof req.body?.content_ref === "string" ? req.body.content_ref : null;
    const { attempt_id } = core.startCheck(learner, req.params.program, req.params.unit, undefined, shown);
    res.json({ attempt_id });
  });

  api.post("/checks/:attempt", (req, res) => {
    const learner = learnerOf(req);
    const attempt = core.store.getAttempt(req.params.attempt);
    if (!attempt || attempt.learner_id !== learner) throw new CoreError("unknown_attempt", "Unknown attempt.");
    const result = core.submitCheck(attempt.id, (req.body?.answers ?? {}) as Record<string, number | string>, "web");
    const body = gradedDto(result, result.snapshot.program.conversation_language);
    // The chat card reads stored results by attempt: a check done here looks the same if shown there.
    core.store.saveAttemptResult(attempt.id, body);
    res.json(body);
  });

  // Notes: the learner's own. Proposals from the tutor wait here too, for a decision.

  api.get("/notes", (req, res) => {
    res.json(notesPage(core, learnerOf(req)));
  });

  api.post("/notes", (req, res) => {
    const learner = learnerOf(req);
    const b = req.body ?? {};
    const note = core.addNote(learner, String(b.program ?? core.primaryProgram(learner)), { unit: b.unit ?? null, section: b.section ?? null, text: String(b.text ?? "") }, "web");
    res.status(201).json(noteDto(core, learner, note));
  });

  api.patch("/notes/:id", (req, res) => {
    const learner = learnerOf(req);
    res.json(noteDto(core, learner, core.editNote(learner, req.params.id, String(req.body?.text ?? ""))));
  });

  api.delete("/notes/:id", (req, res) => {
    core.deleteNote(learnerOf(req), req.params.id);
    res.json({ deleted: req.params.id });
  });

  api.post("/notes/:id/decision", (req, res) => {
    const learner = learnerOf(req);
    const decision = req.body?.decision === "save" ? "save" : req.body?.decision === "discard" ? "discard" : null;
    if (!decision) throw new CoreError("invalid_decision", 'decision must be "save" or "discard".');
    const text = typeof req.body?.text === "string" ? req.body.text : undefined;
    res.json(noteDto(core, learner, core.decideNote(learner, req.params.id, decision, text)));
  });

  /** Search over everything the learner can study and their notes: the core decides access. */
  api.get("/search", (req, res) => {
    const learner = learnerOf(req);
    const q = String(req.query.q ?? "").trim();
    const opt = (name: string, values: string[]) => (values.includes(String(req.query[name])) ? String(req.query[name]) : undefined);
    const results = q
      ? core.search(learner, q, {
          program: typeof req.query.program === "string" && req.query.program ? req.query.program : undefined,
          kind: opt("kind", ["content", "notes"]) as "content" | "notes" | undefined,
          seen: opt("seen", ["seen", "unseen"]) as "seen" | "unseen" | undefined,
          limit: Math.min(Number(req.query.limit) || 20, 50),
        })
      : [];
    res.json({ query: q, results });
  });

  /** A short-lived code for the chat, so the tutor starts on this program (and unit) without asking. */
  api.post("/tutor-link", (req, res) => {
    const learner = learnerOf(req);
    const program = String(req.body?.program ?? core.primaryProgram(learner));
    const unitSlug = typeof req.body?.unit === "string" ? req.body.unit : null;
    const unit = unitSlug ? core.unit(program, unitSlug) : null;
    const ask = typeof req.body?.ask === "string" ? req.body.ask.trim().slice(0, 200) : "";
    const intent = req.body?.intent;
    const token = core.createSessionToken(learner, program, unitSlug);
    const { tenant } = core.resolveSession(token);
    // From a lesson, what the learner wants from the tutor; from search (or a section), what to understand.
    const prompt =
      unit && intent === "review"
        ? `Ask me questions to review «${unit.title}», from my ${tenant.name} course in LearnPack Tutor. My code is ${token}`
        : unit && intent === "example"
        ? `I want an example of «${unit.title}» with something from my own work, from my ${tenant.name} course in LearnPack Tutor. My code is ${token}`
        : ask
      ? `I want to understand «${ask}» with my ${tenant.name} tutor in LearnPack Tutor. My code is ${token}`
      : unit
      ? `I want to review «${unit.title}» from my ${tenant.name} course in LearnPack Tutor. My code is ${token}`
      : `Hi, I want to continue my ${tenant.name} course in LearnPack Tutor. My code is ${token}`;
    res.json({ token, prompt, url: CHAT_URL + encodeURIComponent(prompt) });
  });

  /**
   * The learner lets the tutor embedded in their lesson act for them (GrantAgentAccess). POC simplification of the
   * AgentGrant: a session token for this learner, program and unit, that the web hands to the tutor. It does not say
   * which tutor or which kind: that comes from the credential the tutor reaches /mcp with.
   */
  api.post("/agent-grants", (req, res) => {
    const learner = learnerOf(req);
    const program = String(req.body?.program ?? core.primaryProgram(learner));
    const unit = typeof req.body?.unit === "string" ? core.unit(program, req.body.unit).slug : null;
    res.status(201).json({ session: core.createSessionToken(learner, program, unit) });
  });

  /** Live feed for the web: domain events and agent calls for this learner, as they happen. */
  api.get("/events", (req, res) => {
    const learner = learnerOf(req);
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
    const send = (type: string, data: unknown) => res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
    for (const a of core.store.agentActions(15).filter((a) => a.learner_id === learner).reverse()) send("agent_action", a);
    const offEvent = core.events.on("domain_event", ({ data: e }: { data: DomainEvent }) => {
      if (e.learner_id === learner) send("domain_event", e);
    });
    const offAction = core.events.on("agent_action", ({ data: a }: { data: AgentAction }) => {
      if (a.learner_id === learner) send("agent_action", a);
    });
    const ping = setInterval(() => res.write(": ping\n\n"), 25_000);
    req.on("close", () => {
      offEvent();
      offAction();
      clearInterval(ping);
    });
  });

  api.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof CoreError) {
      const conflict = err.code === "ambiguous_delivery" || err.code === "content_changed" || err.code === "attempt_closed";
      const status = err.code.startsWith("unknown_") || err.code === "not_enrolled" ? 404 : conflict ? 409 : 400;
      res.status(status).json({ code: err.code, message: err.message, ...(err.details.reason ? { reason: err.details.reason } : {}) });
      return;
    }
    console.error("[api]", err);
    res.status(500).json({ code: "internal", message: "Internal server error" });
  });

  return api;
}
