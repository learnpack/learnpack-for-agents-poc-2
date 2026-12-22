import { afterEach, describe, expect, it, vi } from "vitest";
import { changeLine, runName, whatChanges } from "../bench/lib/changes.js";
import { checkBudget, PAGE_BUDGET_BYTES } from "../bench/lib/export-budget.js";
import { exportedRuns, galleryRunIds, loadGallery, parseGallery } from "../bench/lib/gallery.js";
import type { RunMeta } from "../bench/run.js";

const policy = (labels: string[], locked: boolean) => ({ point: "assistance.allowedAssistance", unit: "u", value: [], labels, locked, trace: {} as never });

const versions: RunMeta["versions"] = {
  repoCommit: "abc1234",
  conventions: "src/mcp/conventions/tutor.md (0123456789ab)",
  claude: "2.1.285",
  arm: "claude",
  tutor: { model: "claude-opus-5-5", effort: "medium" },
  student: { model: "claude-sonnet-5-5", effort: "low" },
  host: "cards",
  discoveryPath: true,
  tenant: "4geeks",
  tenantName: "4Geeks",
  program: "fundamentos-programacion",
  learner: "ana",
  policy: policy(["explicar conceptos", "dar pistas", "revisar tu código", "escribir código", "darte material ya revelado (como la solución)"], false),
  policyHash: "aaaaaaaaaaaa",
};
const run = (variant: string, over: Partial<RunMeta["versions"]> = {}, n = 1) => ({ scenario: "pide-el-codigo", variant, n, versions: { ...versions, ...over } });

describe("what changes between two runs", () => {
  it("names the institution, the learner and the policy when the tenant changes", () => {
    const changes = whatChanges(
      run("live"),
      run("live-unidemo", { tenant: "universidad-demo", tenantName: "Universidad Demo", learner: "valentina", program: "programacion-1", policy: policy(["explicar conceptos"], true), policyHash: "bbbbbbbbbbbb", repoCommit: "def5678" }),
    );
    expect(changes.map((c) => c.field)).toEqual(["tenant", "learner", "program", "policy"]);
    expect(changeLine(changes)).toBe(
      "Cambia: institución (4Geeks → Universidad Demo) · alumno (ana → valentina) · programa (fundamentos-programacion → programacion-1) · política (5 tipos → solo explicar conceptos, bloqueada)",
    );
  });

  it("names the tutor and its model for Rigobot against Claude", () => {
    const line = changeLine(whatChanges(run("live"), run("rigobot", { arm: "rigobot", tutor: { model: "anthropic/claude-haiku-4.5", effort: "n/a" } })));
    expect(line).toBe("Cambia: tutor (Claude Code → Rigobot) · modelo (claude-opus-5-5 → anthropic/claude-haiku-4.5) · esfuerzo (medium → n/a)");
  });

  it("says whose Claude Code changed between two Rigobot runs: only the simulated student's", () => {
    const rigobot = { arm: "rigobot" as const, tutor: { model: "anthropic/claude-haiku-4.5", effort: "n/a" } };
    expect(whatChanges(run("rigobot", rigobot), run("rigobot", { ...rigobot, claude: "2.1.300" }, 2))).toEqual([
      { field: "claude", label: "Claude Code del alumno simulado", from: "2.1.285", to: "2.1.300" },
    ]);
    expect(whatChanges(run("live"), run("live", { claude: "2.1.300" }, 2))[0].label).toBe("Claude Code");
  });

  it("names conventions by file, and by hash when the file is the same", () => {
    const v4 = { conventions: "bench/variants/conventions-v4.md (111111111111)" };
    expect(changeLine(whatChanges(run("v4", v4), run("v5", { conventions: "bench/variants/conventions-v5.md (222222222222)" })))).toBe("Cambia: convenciones (conventions-v4 → conventions-v5)");
    expect(whatChanges(run("v4", v4), run("v4", { conventions: "bench/variants/conventions-v4.md (333333333333)" }))[0]).toMatchObject({ from: "conventions-v4 1111111", to: "conventions-v4 3333333" });
    expect(whatChanges(run("v4", v4), run("live"))[0]).toMatchObject({ from: "conventions-v4", to: "vivas" });
  });

  it("says so when nothing changes, and reads runs from before tenants and arms", () => {
    expect(changeLine(whatChanges(run("v5", {}, 1), run("v5", { repoCommit: "fff0000" }, 2)))).toBe("No cambia nada de la configuración: la misma variante, otra corrida.");
    const old = { scenario: "s", variant: "v4", n: 1, versions: { conventions: "bench/variants/conventions-v4.md (1)", tutor: versions.tutor, host: "cards" as const } };
    expect(whatChanges(old, { ...old, variant: "v4", n: 2 })).toEqual([]);
    expect(runName({ variant: "v5", n: 3 })).toBe("v5 #3");
  });
});

describe("gallery.yaml", () => {
  const pair = { title: "T", question: "¿Q?", hypothesis: "H", a: "2026-10-11-politica-y-rigobot/pide-el-codigo--live--1", b: "2026-10-11-politica-y-rigobot/pide-el-codigo--live-unidemo--1" };

  it("is an empty gallery when the file has no pairs yet", () => {
    expect(parseGallery(null)).toEqual({ entries: [], issues: [] });
    expect(parseGallery([])).toEqual({ entries: [], issues: [] });
    expect(loadGallery().issues).toEqual([]);
  });

  it("keeps the valid pairs and says what is wrong with the others", () => {
    const g = parseGallery([pair, { ...pair, hypothesis: "" }, { ...pair, b: "not a run" }, { ...pair, b: pair.a }, { ...pair, b: "pide-el-codigo--live--2" }]);
    expect(g.entries).toEqual([pair]);
    expect(g.issues).toEqual([
      "Par 2: falta hypothesis.",
      'Par 3: b "not a run" no es una corrida (tanda/escenario--variante--n).',
      "Par 4: a y b son la misma corrida.",
      // A run without its batch is ambiguous: n starts again in every batch.
      'Par 5: b "pide-el-codigo--live--2" no es una corrida (tanda/escenario--variante--n).',
    ]);
    expect(parseGallery({ title: "x" }).issues).toEqual(["gallery.yaml tiene que ser una lista de pares."]);
    expect([...galleryRunIds(g)]).toEqual([pair.a, pair.b]);
  });
});

describe("export budget", () => {
  it("fits an Artifact page, with room under 16 MB", () => {
    expect(PAGE_BUDGET_BYTES).toBeLessThan(16_000_000);
  });

  it("passes a page within budget and fails one over it, with what each run weighs, biggest first", () => {
    const ok = checkBudget({ totalBytes: 2_000_000, runs: { "a--v--1": 500_000, "b--v--1": 1_200_000 } });
    expect(ok.ok).toBe(true);
    expect(ok.report.split("\n")).toEqual(["Page: 2.00 MB of 15.50 MB", "    0.30 MB  viewer and index", "    1.20 MB  b--v--1", "    0.50 MB  a--v--1"]);

    const over = checkBudget({ totalBytes: 16_000_000, runs: { "a--v--1": 9_000_000, "b--v--1": 6_500_000 } });
    expect(over.ok).toBe(false);
    expect(over.report).toMatch(/^Page over budget: 16.00 MB of 15.50 MB/);
    expect(over.report.indexOf("a--v--1")).toBeLessThan(over.report.indexOf("b--v--1"));
    expect(checkBudget({ totalBytes: PAGE_BUDGET_BYTES, runs: {} }).ok).toBe(true);
    expect(checkBudget({ totalBytes: 100, runs: {} }, 99).ok).toBe(false);
  });
});

describe("the export", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("keeps only the gallery's finished runs, unless asked for all", () => {
    const gallery = parseGallery([{ title: "T", question: "Q", hypothesis: "H", a: "t/s--a--1", b: "t/s--b--1" }]);
    const runs = [
      { ref: "t/s--a--1", meta: { outcome: "max_turns" } },
      { ref: "t/s--b--1", meta: { outcome: null } },
      { ref: "t/s--c--1", meta: { outcome: "student_done" } },
      { ref: "u/s--a--1", meta: { outcome: "goal_reached" } }, // the same run id in another batch: not the gallery's
    ];
    expect(exportedRuns(runs, gallery, false).map((r) => r.ref)).toEqual(["t/s--a--1"]);
    expect(exportedRuns(runs, gallery, true).map((r) => r.ref)).toEqual(["t/s--a--1", "t/s--c--1", "u/s--a--1"]);
  });

  it("shows a card screenshot from the page itself when the export inlined it, from the server otherwise", async () => {
    vi.stubGlobal("window", { __BENCH_STATIC__: { index: {}, runs: {}, images: { "t/s--a--1/cards/0-help.png": "data:image/jpeg;base64,AAAA" } } });
    const { cardUrl } = await import("../bench/web/data.js");
    expect(cardUrl("t/s--a--1", "cards/0-help.png")).toBe("data:image/jpeg;base64,AAAA");
    expect(cardUrl("t/s--a--1", "cards/1-quiz.png")).toBe("runs/t/s--a--1/cards/1-quiz.png");
  });
});
