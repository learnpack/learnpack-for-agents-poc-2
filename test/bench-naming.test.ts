import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { ARMS, TOOL_NAMES, ident, render, toPieceArm, type Arm } from "../bench/naming/catalog.js";
import { loadYaml } from "../bench/lib/config.js";
import { createFixture } from "../bench/naming/fixture.js";
import { grade, matches, type Task } from "../bench/naming/grade.js";
import { TASKS_FILE } from "../bench/naming/run.js";
import { createNamingServer } from "../bench/naming/server.js";

type Body = Record<string, any>;

async function connect(arm: Arm): Promise<Client> {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await createNamingServer(arm).connect(serverSide);
  const client = new Client({ name: "test", version: "0" });
  await client.connect(clientSide);
  return client;
}

async function call(client: Client, arm: Arm, name: string, args: Body): Promise<{ body: any; isError: boolean }> {
  const renamed = Object.fromEntries(Object.entries(args).map(([key, value]) => [ident(key, arm), value]));
  const res = await client.callTool({ name: ident(name, arm), arguments: renamed });
  const text = (res.content as { text: string }[])[0].text;
  return { body: res.isError ? text : JSON.parse(text), isError: Boolean(res.isError) };
}

/** Everything the agent reads before calling anything: instructions and tool definitions. */
async function surface(arm: Arm): Promise<string> {
  const client = await connect(arm);
  const { tools } = await client.listTools();
  return JSON.stringify({ instructions: client.getInstructions(), tools }, null, 1);
}

describe("naming arms", () => {
  it("renders the term and nothing else", () => {
    expect(render("get_{p}: a {w}, two {ws}, one {P}", "content_piece")).toBe("get_content_piece: a content piece, two content pieces, one ContentPiece");
    expect(ident("search_pieces", "content_piece")).toBe("search_content_pieces");
    expect(ident("add_item", "content_piece")).toBe("add_item");
  });

  it("shows the agent the same surface in both arms, except for the term", async () => {
    const piece = await surface("piece");
    const content = await surface("content_piece");
    expect(piece).not.toMatch(/content[ _]?piece/i);
    expect(content).not.toMatch(/(?<!content[ _]?)piece/i);
    expect(toPieceArm(content)).toBe(piece);
  });

  it("registers the same tools in each arm", async () => {
    for (const arm of ARMS) {
      const { tools } = await (await connect(arm)).listTools();
      expect(tools.map((t) => t.name).sort()).toEqual(TOOL_NAMES.map((n) => ident(n, arm)).sort());
    }
  });

  it("answers the same calls with the same results, except for the term", async () => {
    const run = async (arm: Arm) => {
      const client = await connect(arm);
      const out = [];
      out.push(await call(client, arm, "get_piece", { piece_id: "c0330" }));
      out.push(await call(client, arm, "add_embed", { piece_id: "c0420", embedded_piece_id: "c0311" }));
      out.push(await call(client, arm, "promote_piece", { piece_id: "c0311" }));
      return JSON.stringify(out);
    };
    expect(toPieceArm(await run("content_piece"))).toBe(await run("piece"));
  });
});

describe("naming stub platform", () => {
  const arm: Arm = "piece";

  it("keeps a contained piece inside its unit until it is promoted", async () => {
    const client = await connect(arm);
    const refused = await call(client, arm, "add_embed", { piece_id: "c0420", embedded_piece_id: "c0311" });
    expect(refused.isError).toBe(true);
    expect(refused.body).toMatch(/promote_piece/);
    const promoted = await call(client, arm, "promote_piece", { piece_id: "c0311" });
    expect(promoted.body.promoted.version_line).toEqual({ version: "1.0" });
    expect(promoted.body.now_in_former_container_as.relation).toBe("embed");
    const embedded = await call(client, arm, "add_embed", { piece_id: "c0420", embedded_piece_id: "c0311" });
    expect(embedded.isError).toBe(false);
    expect(embedded.body.host.embeds.map((e: Body) => e.piece_id)).toContain("c0311");
  });

  it("creates contained pieces where the type allows it", async () => {
    const client = await connect(arm);
    const question = await call(client, arm, "create_piece", { kind: "question", title: "¿Qué es null?", container_piece_id: "c0330", data: { options: { A: "x" } } });
    expect(question.body.version_line).toBeNull();
    expect(question.body.contained_in.piece_id).toBe("c0330");
    const wrong = await call(client, arm, "create_piece", { kind: "question", title: "x", container_piece_id: "c0310" });
    expect(wrong.isError).toBe(true);
  });

  it("merges data, so changing one option keeps the others", async () => {
    const client = await connect(arm);
    const { body } = await call(client, arm, "update_piece", { piece_id: "c0333", data: { options: { B: "const no permite reasignar la variable" } } });
    expect(body.data.options).toMatchObject({ A: "const crea una copia profunda del objeto", B: "const no permite reasignar la variable" });
  });

  it("changes the place in the program without touching the course", async () => {
    const client = await connect(arm);
    const { body } = await call(client, arm, "update_item", { item_id: "i0103", role: "elective" });
    expect(body.parent.items.find((i: Body) => i.item_id === "i0103").role).toBe("elective");
    const added = await call(client, arm, "add_item", { piece_id: "c0100", child_piece_id: "c0500", role: "elective", measure_value: 6 });
    expect(added.isError).toBe(false);
  });

  it("refuses to remove what is used elsewhere, and removes contained pieces", async () => {
    const client = await connect(arm);
    expect((await call(client, arm, "remove_piece", { piece_id: "c0600" })).isError).toBe(true);
    expect((await call(client, arm, "remove_piece", { piece_id: "c0343" })).isError).toBe(false);
    const { body } = await call(client, arm, "get_piece", { piece_id: "c0340" });
    expect(body.contains.map((c: Body) => c.piece_id)).toEqual(["c0341", "c0342", "c0344"]);
  });

  it("lists the cohorts that follow a piece, as root or through it", async () => {
    const client = await connect(arm);
    const root = await call(client, arm, "list_cohorts_following", { piece_id: "c0100" });
    expect(root.body.map((c: Body) => c.name)).toEqual(["fs-2026-03-manana", "fs-2026-05-noche"]);
    const inside = await call(client, arm, "list_cohorts_following", { piece_id: "c0330" });
    expect(inside.body.every((c: Body) => c.how === "inside root")).toBe(true);
  });
});

describe("naming grader", () => {
  const task: Task = {
    id: "t",
    trap: "piece vs data",
    prompt: "",
    expect: [{ tool: "update_piece", args: { piece_id: "c0333", "data.options.B": "re:no permite" } }],
    forbid: [{ tool: "create_piece" }, { tool: "create_piece", args: { container_piece_id: "absent" } }],
    answer: { all: ["opción B"], none: ["c0999"] },
  };

  it("passes when the expected call succeeded and nothing forbidden was tried", () => {
    const calls = [{ name: "update_content_piece", input: { content_piece_id: "c0333", data: { options: { B: "const no permite reasignar" } } }, isError: false }];
    expect(grade(task, "content_piece", calls, "Corregí la opción B.")).toEqual({ pass: true, reasons: [] });
  });

  it("fails on a forbidden attempt even if it errored, and on an expected call that errored", () => {
    const calls = [
      { name: "create_piece", input: { kind: "question", title: "x" }, isError: true },
      { name: "update_piece", input: { piece_id: "c0333", data: { options: { B: "const no permite reasignar" } } }, isError: true },
    ];
    const { pass, reasons } = grade(task, "piece", calls, "Listo");
    expect(pass).toBe(false);
    expect(reasons.filter((r) => r.startsWith("forbidden"))).toHaveLength(2);
    expect(reasons.some((r) => r.startsWith("missing"))).toBe(true);
    expect(reasons.some((r) => r.startsWith("answer lacks"))).toBe(true);
  });

  it("matches tool names of the other arm only through the translation", () => {
    const call = { name: "update_piece", input: { piece_id: "c0333" }, isError: false };
    expect(matches(call, { tool: "update_piece" }, "content_piece")).toBe(false);
    expect(matches(call, { tool: "update_piece" }, "piece")).toBe(true);
  });
});

describe("naming tasks", () => {
  it("uses only tools, arguments and ids that exist", async () => {
    const tasks = loadYaml<Task[]>(TASKS_FILE);
    expect(new Set(tasks.map((t) => t.id)).size).toBe(tasks.length);
    const { tools } = await (await connect("piece")).listTools();
    const schemas = new Map(tools.map((t) => [t.name, Object.keys((t.inputSchema as Body).properties ?? {})]));
    const fixture = createFixture();
    for (const task of tasks) {
      for (const spec of [...(task.expect ?? []), ...(task.forbid ?? [])]) {
        expect(schemas.has(spec.tool), `${task.id}: ${spec.tool}`).toBe(true);
        for (const [key, value] of Object.entries(spec.args ?? {})) {
          expect(schemas.get(spec.tool), `${task.id}: ${spec.tool}.${key}`).toContain(key.split(".")[0]);
          if (typeof value === "string" && /^c\d{4}$/.test(value)) expect(fixture.pieces[value], `${task.id}: ${value}`).toBeDefined();
        }
      }
    }
  });
});
