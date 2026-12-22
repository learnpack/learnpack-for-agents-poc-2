import { beforeAll, describe, expect, it } from "vitest";
import { LearningCore } from "../src/core/learning.js";
import { allUnits } from "../src/domain/content.js";
import { contentDocs, queryTerms } from "../src/domain/search.js";
import { seed } from "../src/store/seed.js";
import { Store } from "../src/store/store.js";
import { NOW, PROGRAM, testContent } from "./helpers.js";

let core: LearningCore;

beforeAll(async () => {
  const content = testContent();
  core = new LearningCore(new Store(":memory:"), content, () => NOW);
  const slugs = await content.listPrograms();
  await core.load(slugs);
  seed(core, slugs.map((s) => core.program(s)), NOW);
});

const text = (r: { snippet: { text: string }[] }) => r.snippet.map((s) => s.text).join("");

describe("search terms", () => {
  it("ignores case and accents and reads Spanish and English plurals", () => {
    expect(queryTerms("Funciones BOOLEANAS, ¿bucles?")).toEqual(["funcion", "booleana", "bucl"]);
    expect(queryTerms("listas arrays")).toEqual(["lista", "array"]);
    expect(queryTerms("dictionaries classes boxes loops")).toEqual(["dictionar", "class", "box", "loop"]);
    expect(queryTerms("a y")).toEqual([]);
  });
});

describe("search", () => {
  it("finds a lesson section whatever the accents, case or plural, and points to its anchor", () => {
    const [first] = core.search("ana", "BOOLEANS");
    expect(first).toMatchObject({ kind: "content", program: { slug: PROGRAM }, unit: { slug: "tipos-de-datos" } });
    const withSection = core.search("ana", "sügar").find((r) => r.section);
    const unit = core.unit(PROGRAM, "tipos-de-datos");
    expect(unit.sections.map((s) => s.id)).toContain(withSection?.section?.id);
    expect(text(withSection!)).toMatch(/sugar/i);
    expect(withSection!.snippet.some((s) => s.hit && /sugar/i.test(s.text))).toBe(true);
  });

  it("ranks the part that talks about it over a section that only belongs to a lesson with that name", () => {
    const [first] = core.search("ana", "anonymous");
    expect(first).toMatchObject({ unit: { slug: "funciones-anonimas" }, section: null });
    expect(first.snippet.some((s) => s.hit && /anonymous/i.test(s.text))).toBe(true);
  });

  it("weighs a title over a mention in the body", () => {
    const [first] = core.search("ana", "lambda");
    expect(first.unit?.title).toMatch(/lambda/i);
  });

  it("never indexes an answer key: no options, no rubrics, no right-answer examples", () => {
    for (const slug of core.programsOf("ana")) {
      const program = core.program(slug);
      const indexed = contentDocs(program)
        .map((d) => `${d.title}\n${d.context}\n${d.body}`)
        .join("\n");
      expect(indexed).not.toMatch(/- \[[ xX]\]|CORRECT:|INCORRECT:/);
      for (const unit of allUnits(program)) for (const open of unit.open) if (open.rubric) expect(indexed).not.toContain(open.rubric);
    }
  });

  it("shows a step shared by two programs once, in the main program, and says where else it is", () => {
    // The Python step is in the bootcamp and in "Functions in Python"; JavaScript has its own package.
    const python = core.search("ana", "superduper").filter((r) => r.program.slug === PROGRAM || r.program.slug === "python-funciones");
    expect(python).toHaveLength(1);
    expect(python[0]).toMatchObject({ program: { slug: PROGRAM }, unit: { slug: "que-es-una-funcion" }, also_in: [{ slug: "python-funciones" }] });
  });

  it("only returns what the learner has access to", () => {
    expect(core.search("ana", "fizzbuzz").length).toBeGreaterThan(0);
    expect(core.search("leo", "fizzbuzz")).toEqual([]);
    expect(core.search("leo", "superduper")).toMatchObject([{ program: { slug: PROGRAM }, also_in: [] }]);
    expect(() => core.search("leo", "lambda", { program: "python-funciones" })).toThrow(/Not enrolled/);
  });

  it("filters by what the learner has seen, by program and by kind", () => {
    const seen = core.search("ana", "types", { seen: "seen" });
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((r) => r.status !== "not_started")).toBe(true);
    expect(core.search("ana", "loop", { seen: "unseen" }).every((r) => r.status === "not_started")).toBe(true);
    expect(core.search("ana", "array", { program: "python-listas" }).every((r) => r.program.slug === "python-listas")).toBe(true);
    expect(core.search("ana", "shipment", { kind: "notes" }).every((r) => r.kind === "note")).toBe(true);
  });

  it("finds the learner's own notes, only theirs, and only once saved", () => {
    expect(core.search("ana", "shipment").find((r) => r.kind === "note")).toMatchObject({ title: "Your note", unit: { slug: "tipos-de-datos" }, note: { source: "web" } });
    expect(core.search("leo", "shipment").filter((r) => r.kind === "note")).toEqual([]);

    const proposal = core.addNote("ana", PROGRAM, { unit: "variables", text: "Zanahoria: una caja con etiqueta." }, "tutor");
    expect(core.search("ana", "zanahoria")).toEqual([]);
    core.decideNote("ana", proposal.id, "save");
    expect(core.search("ana", "zanahoria")).toMatchObject([{ kind: "note", note: { id: proposal.id, source: "tutor" } }]);
    core.editNote("ana", proposal.id, "Remolacha: una caja con etiqueta.");
    expect(core.search("ana", "zanahoria")).toEqual([]);
    core.deleteNote("ana", proposal.id);
    expect(core.search("ana", "remolacha")).toEqual([]);
  });
});
