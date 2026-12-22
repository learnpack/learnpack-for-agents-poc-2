import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { LearningCore } from "../../core/learning.js";
import { TOOLS } from "../catalog.js";
import { registerTool, sessionArg } from "../register.js";
import { ok, type NextAction } from "../respond.js";

/**
 * Search for agents. The agent is the part that understands the question: it turns "¿dónde vimos lo de
 * que algo se repita?" into keywords ("bucle", "repetir") and may search more than once.
 */
export function registerSearchTools(mcp: McpServer, core: LearningCore): void {
  registerTool(mcp, core, TOOLS.search_content, {
    title: "Search content",
    description:
      "Searches everything the learner can study (every program they have, section by section) and the notes they kept. " +
      "Use keywords, not a sentence: turn the learner's question into the terms a lesson would use, in the program's language, " +
      "and search again with other terms if nothing fits. Tell the learner where it is; offer to open it with get_unit.",
    inputSchema: {
      session: sessionArg,
      query: z.string().min(2).describe('Keywords, e.g. "bucle while" or "booleano".'),
      scope: z.enum(["all", "program"]).default("all").describe("all: every program of the learner; program: only this session's program."),
    },
    annotations: { readOnlyHint: true },
    handler: ({ session, query, scope }, core) => {
      const ctx = core.resolveSession(session);
      const results = core.search(ctx.learner.id, query, { program: scope === "program" ? ctx.program_slug : undefined, limit: 8 });
      const first = results.find((r) => r.unit && r.program.slug === ctx.program_slug);
      const next_actions: NextAction[] = first?.unit
        ? [{ tool: TOOLS.get_unit, priority: "optional", reason: `Open "${first.unit.title}" if the learner wants to study it now.`, args_hint: { session, unit: first.unit.slug } }]
        : [];
      return ok(
        {
          query,
          results: results.map((r) => ({
            kind: r.kind,
            title: r.title,
            program: r.program,
            module: r.module?.title ?? null,
            unit: r.unit && { slug: r.unit.slug, title: r.unit.title },
            section: r.section,
            // Another program of the learner: studying it in this chat needs that program's code from their institution.
            in_this_session: r.program.slug === ctx.program_slug,
            also_in: r.also_in.map((p) => p.title),
            status: r.status,
            excerpt: r.snippet.map((s) => (s.hit ? `«${s.text}»` : s.text)).join(""),
          })),
        },
        {
          warnings: results.length ? [] : [{ code: "no_results", message: "Nothing matched. Try other keywords (synonyms, the singular, the term a lesson would use)." }],
          next_actions,
        },
      );
    },
  });
}
