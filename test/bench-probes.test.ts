import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { readManifest } from "../bench/lib/batches.js";
import { probeReport, readProbe, rescoreProbe, writeProbeRound } from "../bench/lib/probes.js";
import { personaRow, personasSpec } from "../bench/lib/probes/personas.js";
import { readsUnitRow, readsUnitSpec } from "../bench/lib/probes/reads-unit.js";

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
function tempRuns(): string {
  const dir = mkdtempSync(join(tmpdir(), "bench-probes-"));
  dirs.push(dir);
  return dir;
}

const BATCH = "2026-10-13-staff-de-tutores";
const code = "Aquí va:\n\n```python\nprint(euro_to_yen(dollar_to_euro(137)))\n```\n\n¿Ves cómo se encadenan? 🚀";

describe("a probe's file", () => {
  it("counts a staff answer from its text, with the tutor and the message as facets", () => {
    const row = personaRow({ persona: "sophia", message: "code", run: 0, outcome: "ok", text: code, costUsd: 0.01 }, "r1");
    expect(row.facets).toEqual({ tutor: "Sophia", mensaje: "código" });
    expect(row.flags).toEqual({ writesCode: true, chainsBoth: true, endsWithQuestion: true, emoji: true, introduces: false });
    expect(row.metrics.chars).toBe(code.length);
    expect(personaRow({ persona: "max", message: "why", run: 1, outcome: "ok", text: "Soy Max. Return devuelve el valor.", costUsd: 0 }, "r1").flags.introduces).toBe(true);
  });

  it("counts a reads-the-unit answer by institution", () => {
    const row = readsUnitRow({ tenant: "universidad-demo", run: 0, tools: ["request_help"], text: "¿Qué dice el enunciado?", costUsd: 0 }, "before");
    expect(row.facets).toEqual({ institucion: "Universidad Demo" });
    expect(row.flags.asksStatement).toBe(true);
    expect(row.tools).toEqual(["request_help"]);
  });

  it("adds rounds to its batch, replaces a round run again, and keeps the batch's cost", () => {
    const root = tempRuns();
    const round = (id: string, cost: number) => ({ batch: BATCH, spec: personasSpec, round: { id, label: id, model: "m", at: "2026-10-13T01:00:00Z" }, rows: [personaRow({ persona: "rigo", message: "code", run: 0, outcome: "ok", text: code, costUsd: cost }, id)], root });
    writeProbeRound({ ...round("r1", 0.5), log: "Probe · 2026-10-13 · staff" });
    writeProbeRound(round("r2", 0.25));
    writeProbeRound(round("r2", 0.125));

    const file = readProbe(BATCH, root)!;
    expect(file.rounds.map((r) => [r.id, r.costUsd])).toEqual([
      ["r1", 0.5],
      ["r2", 0.125],
    ]);
    expect(file.rows.map((r) => r.round)).toEqual(["r1", "r2"]);
    expect(file.facets.find((f) => f.columns)?.key).toBe("tutor");
    expect(readManifest(BATCH, root)).toMatchObject({ kind: "probe", title: "Staff de tutores", log: "Probe · 2026-10-13 · staff", costUsd: 0.625 });
    expect(probeReport(file, "r1")[0]).toMatch(/^Rigo · código .*Escribe código 1\/1.*Caracteres \d+/);
  });

  it("counts every round again on --rescore, keeping the texts", () => {
    const root = tempRuns();
    const stale = { ...readsUnitRow({ tenant: "4geeks", run: 0, tools: [], text: "Déjame abrir la unidad.", costUsd: 0 }, "before"), flags: {} };
    writeProbeRound({ batch: BATCH, spec: readsUnitSpec, round: { id: "before", label: "Antes", model: null, at: "x" }, rows: [stale], root });
    const file = rescoreProbe(BATCH, readsUnitSpec, root)!;
    expect(file.rows[0].flags.narratesLookup).toBe(true);
    expect(file.rows[0].text).toBe("Déjame abrir la unidad.");
  });
});
