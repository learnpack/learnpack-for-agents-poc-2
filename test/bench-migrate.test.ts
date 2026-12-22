import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { batchRunIds, listBatches, readManifest } from "../bench/lib/batches.js";
import { readProbe } from "../bench/lib/probes.js";
import { migrate } from "../bench/migrate-batches.js";

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function oldLayout(): string {
  const root = mkdtempSync(join(tmpdir(), "bench-migrate-"));
  dirs.push(root);
  const run = (scenario: string, variant: string, n: number, startedAt: string) => {
    const id = `${scenario}--${variant}--${n}`;
    mkdirSync(join(root, id));
    const meta = { id, scenario, variant, n, outcome: "goal_reached", startedAt, turns: 3, versions: { repoCommit: "abc1234" }, totals: { tutorCostUsd: 0.25, studentCostUsd: 0.125, tutorMs: 0, studentMs: 0, wallMs: 0 } };
    writeFileSync(join(root, id, "meta.json"), JSON.stringify(meta));
    writeFileSync(join(root, id, "human.json"), JSON.stringify({ tut_01: { verdict: "absent" } }));
  };
  run("retomar-quiz", "v4", 1, "2026-09-29T23:57:00Z");
  run("sin-justificar", "v5", 2, "2026-09-30T01:05:00Z");
  run("retomar-quiz", "v5", 1, "2026-09-30T16:05:00Z"); // the afternoon rerun: loose
  run("pide-el-codigo", "rigobot", 2, "2026-10-11T23:48:00Z");
  mkdirSync(join(root, "naming-2026-10-10", "t01-option--piece--haiku--1"), { recursive: true });
  writeFileSync(join(root, "naming-2026-10-10", "report.md"), "# Nombres");
  writeFileSync(join(root, "naming-batch.log"), "log");
  const persona = { persona: "max", message: "code", run: 0, outcome: "ok", text: "```python\nprint(euro_to_yen(dollar_to_euro(137)))\n```", costUsd: 0.02 };
  writeFileSync(join(root, "probe-personas-staff-1.json"), JSON.stringify({ model: "anthropic/claude-haiku-4.5", rows: [persona] }));
  writeFileSync(join(root, "probe-personas-staff-2-max.json"), JSON.stringify({ model: "anthropic/claude-haiku-4.5", rows: [persona, persona] }));
  return root;
}

describe("moving the old bench/runs/ into batches", () => {
  it("copies everything first, then puts each run in the batch bench/LOG.md tells, keeping its reviews", () => {
    const root = oldLayout();
    const backup = `${root}-backup`;
    dirs.push(backup);

    const report = migrate(root, { backupTo: backup });

    expect(existsSync(join(backup, "retomar-quiz--v4--1", "meta.json"))).toBe(true);
    expect(batchRunIds("2026-09-29-v3-frente-a-v4", root)).toEqual(["retomar-quiz--v4--1"]);
    expect(batchRunIds("2026-09-29-v5-y-arreglos", root)).toEqual(["sin-justificar--v5--2"]);
    expect(batchRunIds("sueltas", root)).toEqual(["retomar-quiz--v5--1"]);
    expect(batchRunIds("2026-10-11-politica-y-rigobot", root)).toEqual(["pide-el-codigo--rigobot--2"]);
    const moved = join(root, "2026-10-11-politica-y-rigobot", "pide-el-codigo--rigobot--2");
    expect(JSON.parse(readFileSync(join(moved, "meta.json"), "utf-8")).batch).toBe("2026-10-11-politica-y-rigobot");
    expect(JSON.parse(readFileSync(join(moved, "human.json"), "utf-8"))).toEqual({ tut_01: { verdict: "absent" } });
    expect(readManifest("2026-10-11-politica-y-rigobot", root)).toMatchObject({ kind: "runs", variants: ["rigobot"], n: 2, costUsd: 0.375, commit: "abc1234", log: expect.stringMatching(/^Batch 3/) });
    expect(readManifest("sueltas", root)).toMatchObject({ kind: "loose", note: expect.stringMatching(/retomar-quiz--v5--1/) });
    expect(report.moved.length).toBe(4 + 1 + 1 + 2);
  });

  it("renames the naming batch's folder and turns each probe file into a round of its batch", () => {
    const root = oldLayout();
    migrate(root, { backupTo: null });

    expect(readManifest("2026-10-09-nombres", root)).toMatchObject({ kind: "naming" });
    expect(existsSync(join(root, "2026-10-09-nombres", "report.md"))).toBe(true);
    expect(existsSync(join(root, "2026-10-09-nombres", "batch.log"))).toBe(true);
    const probe = readProbe("2026-10-13-staff-de-tutores", root)!;
    expect(probe.rounds.map((r) => [r.id, r.label])).toEqual([
      ["staff-1", "Ronda 1 · todos"],
      ["max-2", "Ronda 2 · Max, con su texto ajustado"],
    ]);
    expect(probe.rows).toHaveLength(3);
    expect(probe.rows[0]).toMatchObject({ facets: { tutor: "Max", mensaje: "código" }, flags: { writesCode: true } });
    expect(readManifest("2026-10-13-staff-de-tutores", root)).toMatchObject({ kind: "probe", verdict: { status: "partly" }, costUsd: 0.06 });
    expect(existsSync(join(root, "2026-10-13-staff-de-tutores", "legacy", "probe-personas-staff-1.json"))).toBe(true);
  });

  it("leaves what is already in a batch where it is, and moves nothing on a dry run", () => {
    const root = oldLayout();
    expect(migrate(root, { backupTo: null, dryRun: true }).moved.length).toBe(8);
    expect(existsSync(join(root, "retomar-quiz--v4--1"))).toBe(true);
    migrate(root, { backupTo: null });
    const batches = listBatches(root).map((b) => b.id);
    expect(migrate(root, { backupTo: null }).moved).toEqual([]);
    expect(listBatches(root).map((b) => b.id)).toEqual(batches);
  });
});
