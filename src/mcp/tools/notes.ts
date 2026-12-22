import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { NOTE_MAX_CHARS, type LearningCore } from "../../core/learning.js";
import type { Note } from "../../domain/types.js";
import { TOOLS } from "../catalog.js";
import type { ClientUi } from "../client.js";
import { registerTool, sessionArg } from "../register.js";
import { ok } from "../respond.js";
import { VIEWS, viewMeta } from "../ui.js";

/**
 * Notes are the learner's. The tutor can only propose one; it's kept when the learner accepts it,
 * with a click on the card (or on their institution's study page). Consent doesn't depend on the tutor behaving.
 */
export function registerNoteTools(mcp: McpServer, core: LearningCore): void {
  registerTool(mcp, core, TOOLS.propose_note, {
    title: "Propose a note",
    description:
      "Proposes a short note for the learner to keep: something they asked you to save, or worth keeping (the example that " +
      "made it click, a summary in their terms). Notes are theirs: it's only kept if they accept it, and they can reword it. " +
      "Nothing personal or evaluative about the learner. The notes they keep come back to you in get_unit.",
    inputSchema: {
      session: sessionArg,
      unit: z.string().optional().describe("Unit slug the note is about. Omit for a note about the whole program."),
      section: z.string().optional().describe("Optional: a section id of that unit (get_unit → unit.sections)."),
      text: z.string().max(NOTE_MAX_CHARS).describe("The note, in the learner's language, as they would write it. Plain text."),
    },
    _meta: viewMeta(VIEWS.note),
    handler: ({ session, unit, section, text }, core, client) => {
      const ctx = core.resolveSession(session);
      const note = core.addNote(ctx.learner.id, ctx.program_slug, { unit, section, text }, "tutor", ctx.delivery.id);
      return ok(
        { session, note: noteView(core, ctx.program_slug, note), instructions: proposalInstructions(client.ui, ctx.tenant.name) },
        { side_effects: [{ kind: "note_proposed", summary: "Proposed, not saved: it's kept only if the learner accepts it." }] },
      );
    },
  });

  registerTool(mcp, core, TOOLS.decide_note, {
    title: "Decide on a proposed note",
    description: "For the note card only: the learner keeps (maybe reworded) or discards a note the tutor proposed.",
    inputSchema: {
      session: sessionArg,
      note_id: z.string(),
      decision: z.enum(["save", "discard"]),
      text: z.string().max(NOTE_MAX_CHARS).optional(),
    },
    // Hidden from the model: the decision is the learner's click.
    _meta: { ui: { resourceUri: VIEWS.note, visibility: ["app"] } },
    handler: ({ session, note_id, decision, text }, core) => {
      const ctx = core.resolveSession(session);
      const note = core.decideNote(ctx.learner.id, note_id, decision, text);
      return ok({ session, note: noteView(core, ctx.program_slug, note) });
    },
  });

  registerTool(mcp, core, TOOLS.get_note, {
    title: "Get note",
    description: "For the note card only: the note as it is now, so a card shown again displays the learner's decision.",
    inputSchema: { session: sessionArg, note_id: z.string() },
    annotations: { readOnlyHint: true },
    _meta: { ui: { resourceUri: VIEWS.note, visibility: ["app"] } },
    handler: ({ session, note_id }, core) => {
      const ctx = core.resolveSession(session);
      return ok({ session, note: noteView(core, ctx.program_slug, core.note(ctx.learner.id, note_id)) });
    },
  });
}

/** What the card shows: the text, its status and where it points, in titles. */
function noteView(core: LearningCore, programSlug: string, note: Note) {
  const unit = note.unit_slug ? core.unit(note.program_slug, note.unit_slug) : null;
  const section = unit?.sections.find((s) => s.id === note.section);
  return {
    id: note.id,
    text: note.text,
    status: note.status,
    where: {
      program: core.program(programSlug).title,
      unit: unit?.title ?? null,
      section: section?.title ?? null,
    },
  };
}

function proposalInstructions(ui: ClientUi, institution: string): string {
  const onTheirPage = `It also waits in ${institution}, under Notes, where they can keep or discard it.`;
  if (ui === "cards") return "The learner sees the proposed note on a card and decides there: don't repeat it in your reply.";
  if (ui === "text") return `This chat shows no cards: show the note to the learner and tell them it's only kept if they accept it. ${onTheirPage}`;
  return `If a card shows the note, the learner decides there: don't repeat it. Otherwise show it and tell them it's only kept if they accept it. ${onTheirPage}`;
}
