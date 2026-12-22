// The stub MCP server of the naming batch: the content platform's tools, in one arm. Tool names,
// argument names, descriptions, response keys and messages all go through the arm's rendering.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { DEFINITION, INSTRUCTIONS, ident, render, type Arm } from "./catalog.js";
import { KINDS, type PieceRecord } from "./fixture.js";
import { Platform, PlatformError } from "./platform.js";

type Args = Record<string, unknown>;
type Result = { content: { type: "text"; text: string }[]; isError?: boolean };

export function createNamingServer(arm: Arm, platform = new Platform()): McpServer {
  const t = (template: string) => render(template, arm);
  const k = (name: string) => ident(name, arm);
  const arg = (args: Args, name: string) => args[k(name)];
  const mcp = new McpServer({ name: "content-platform", version: "1.0.0" }, { instructions: t(INSTRUCTIONS) });

  const ok = (body: unknown): Result => ({ content: [{ type: "text", text: JSON.stringify(body, null, 2) }] });
  const fail = (message: string): Result => ({ content: [{ type: "text", text: t(message) }], isError: true });

  const ref = (p: PieceRecord) => ({ [k("piece_id")]: p.id, title: p.title, kind: p.kind, kind_label: KINDS[p.kind].label });

  const view = (p: PieceRecord) => ({
    ...ref(p),
    type: KINDS[p.kind].type,
    version_line: p.version === null ? null : { version: p.version },
    contained_in: p.containedIn ? ref(platform.get(p.containedIn)) : null,
    data: p.data,
    contains: p.contains.map((id) => ref(platform.get(id))),
    items: p.items.map((i) => ({ item_id: i.id, ...ref(platform.get(i.child)), role: i.role, measure_value: i.measure, conditions: i.conditions })),
    embeds: p.embeds.map((e) => ({ embed_id: e.id, ...ref(platform.get(e.child)), display: e.display, counts_for_completion: e.countsForCompletion })),
    used_in: platform.usedIn(p.id).map((u) => ({ relation: u.relation, place_id: u.placeId, ...ref(u.parent) })),
  });

  const tool = (name: string, description: string, shape: z.ZodRawShape, handler: (args: Args) => Result) => {
    mcp.registerTool(k(name), { description: t(description), inputSchema: shape }, (async (args: Args) => {
      try {
        return handler(args);
      } catch (err) {
        if (err instanceof PlatformError) return fail(err.message);
        throw err;
      }
    }) as never);
  };

  const pieceId = (description = "Id of the {w}.") => z.string().describe(t(description));
  const kindKeys = Object.keys(KINDS) as [keyof typeof KINDS, ...(keyof typeof KINDS)[]];

  tool(
    "search_pieces",
    "Find {ws} by title (accent-insensitive) and/or kind. Returns each {w}'s id, title, kind and whether it has its own version line.",
    {
      query: z.string().optional().describe("Words of the title."),
      kind: z.enum(kindKeys).optional().describe("Only {ws} of this kind."),
    },
    (args) => ok(platform.search(args.query as string | undefined, args.kind as string | undefined).map((p) => ({ ...ref(p), has_version_line: p.version !== null }))),
  );

  tool(
    "get_piece",
    `One {w} with everything about it: kind, data (text, options…), the {ws} it contains, its items, its embeds and where it is used. ${DEFINITION}`,
    { [k("piece_id")]: pieceId() },
    (args) => ok(view(platform.get(arg(args, "piece_id") as string))),
  );

  tool(
    "create_piece",
    "Create a new {w}. With container_{p}_id it is created inside that {w} (contained: it lives and is versioned with it, e.g. a " +
      "question in a quiz). Without it, it is a standalone {w} with its own version line, which you can then compose " +
      "(add_item) or embed (add_embed).",
    {
      kind: z.enum(kindKeys).describe("What the academy calls it: program, course, lesson, quiz, question, project, criterion (rubric), video, company_context."),
      title: z.string(),
      data: z.record(z.string(), z.unknown()).optional().describe("Its data: body text, prompt and options of a question, URL of a video…"),
      [k("container_piece_id")]: pieceId("Id of the {w} that will contain it. Omit for a standalone {w}.").optional(),
    },
    (args) =>
      ok(view(platform.create(args.kind as string, args.title as string, args.data as Args | undefined, arg(args, "container_piece_id") as string | undefined))),
  );

  tool(
    "update_piece",
    "Change the title or the data of a {w} (body text, prompt and options of a question, URL…). Objects in data are merged: send only what changes.",
    {
      [k("piece_id")]: pieceId(),
      title: z.string().optional(),
      data: z.record(z.string(), z.unknown()).optional(),
    },
    (args) => ok(view(platform.update(arg(args, "piece_id") as string, args.title as string | undefined, args.data as Args | undefined))),
  );

  tool(
    "remove_piece",
    "Remove a {w}. A contained {w} is deleted with its data. A {w} that is composed or embedded somewhere must be detached first.",
    { [k("piece_id")]: pieceId() },
    (args) => {
      const p = platform.remove(arg(args, "piece_id") as string);
      return ok({ removed: ref(p) });
    },
  );

  tool(
    "add_item",
    "Compose a {w} into a program or course as an item, with its role (required or elective), its measure (credits, in this " +
      "academy) and its conditions. The child must have its own version line, or belong to the same unit.",
    {
      [k("piece_id")]: pieceId("Id of the program or course."),
      [k("child_piece_id")]: pieceId("Id of the {w} to place in it."),
      role: z.enum(["required", "elective"]),
      measure_value: z.number().optional().describe("Credits of this item."),
      conditions: z.array(z.string()).optional().describe("Prerequisites or unlock conditions, as text."),
    },
    (args) => {
      const parentId = arg(args, "piece_id") as string;
      const itemId = platform.addItem(parentId, arg(args, "child_piece_id") as string, args.role as "required" | "elective", (args.measure_value as number | undefined) ?? null, (args.conditions as string[] | undefined) ?? []);
      return ok({ item_id: itemId, parent: view(platform.get(parentId)) });
    },
  );

  tool(
    "update_item",
    "Change an item's role, measure or conditions. The item is the place of a {w} inside a program or course: changing it never changes the {w} itself.",
    {
      item_id: z.string(),
      role: z.enum(["required", "elective"]).optional(),
      measure_value: z.number().nullable().optional(),
      conditions: z.array(z.string()).optional(),
    },
    (args) => {
      const { parent } = platform.updateItem(args.item_id as string, {
        role: args.role as "required" | "elective" | undefined,
        measure: args.measure_value as number | null | undefined,
        conditions: args.conditions as string[] | undefined,
      });
      return ok({ updated: args.item_id, parent: view(parent) });
    },
  );

  tool(
    "add_embed",
    "Show a {w} inside the content of another {w} (a video in a lesson, a company context in a project). It carries only how it " +
      "is shown and whether it counts for completing the host. The embedded {w} must have its own version line, or belong to the same unit.",
    {
      [k("piece_id")]: pieceId("Id of the host {w}."),
      [k("embedded_piece_id")]: pieceId("Id of the {w} to show inside it."),
      display: z.enum(["inline", "link"]).optional(),
      counts_for_completion: z.boolean().optional(),
    },
    (args) => {
      const hostId = arg(args, "piece_id") as string;
      const embedId = platform.addEmbed(hostId, arg(args, "embedded_piece_id") as string, (args.display as "inline" | "link" | undefined) ?? "inline", (args.counts_for_completion as boolean | undefined) ?? false);
      return ok({ embed_id: embedId, host: view(platform.get(hostId)) });
    },
  );

  tool(
    "promote_piece",
    "Give a contained {w} its own version line, so it can be composed or embedded from other units. Its identity stays the same; " +
      "in its current container the relation changes from contain to embed (or item).",
    { [k("piece_id")]: pieceId() },
    (args) => {
      const { piece, placeId, relation } = platform.promote(arg(args, "piece_id") as string);
      return ok({ promoted: view(piece), now_in_former_container_as: { relation, place_id: placeId } });
    },
  );

  tool(
    "list_cohorts_following",
    "Cohorts that follow a {w}: as their root, or because their root includes it.",
    { [k("piece_id")]: pieceId() },
    (args) => ok(platform.cohortsFollowing(arg(args, "piece_id") as string).map(({ cohort, how }) => ({ cohort_id: cohort.id, name: cohort.name, starts: cohort.starts, how }))),
  );

  return mcp;
}
