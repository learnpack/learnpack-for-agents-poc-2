import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { batchRunIds, listBatches, logSection, newBatchId, parseRunRef, readManifest, runDirOf, writeManifest, type BatchManifest } from "../bench/lib/batches.js";

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
function tempRuns(): string {
  const dir = mkdtempSync(join(tmpdir(), "bench-batches-"));
  dirs.push(dir);
  return dir;
}

const manifest = (id: string, extra: Partial<BatchManifest> = {}): BatchManifest => ({ id, kind: "runs", date: id.slice(0, 10), title: id, question: "¿?", ...extra });

describe("a batch", () => {
  it("is named by the day and a short name", () => {
    expect(newBatchId("Política y Rigobot", new Date("2026-10-11T23:40:00Z"))).toBe("2026-10-11-politica-y-rigobot");
    expect(() => newBatchId("  ¿? ")).toThrow(/needs a name/);
  });

  it("holds its runs by ref, so the same run id in two batches are two runs", () => {
    const root = tempRuns();
    expect(parseRunRef("2026-10-11-politica-y-rigobot/pide-el-codigo--live--1")).toEqual({ batch: "2026-10-11-politica-y-rigobot", run: "pide-el-codigo--live--1" });
    expect(parseRunRef("pide-el-codigo--live--1")).toBeNull();
    expect(runDirOf("a/s--v--1", root)).not.toBe(runDirOf("b/s--v--1", root));
    expect(() => runDirOf("s--v--1", root)).toThrow(/not a run ref/);
  });

  it("lists the batches that have a manifest, newest first, with the runs that have a meta", () => {
    const root = tempRuns();
    writeManifest(manifest("2026-09-29-v3-frente-a-v4"), root);
    writeManifest(manifest("2026-10-11-politica-y-rigobot", { startedAt: "2026-10-11T23:40:00Z" }), root);
    mkdirSync(join(root, "2026-10-11-politica-y-rigobot", "pide-el-codigo--live--1"), { recursive: true });
    writeFileSync(join(root, "2026-10-11-politica-y-rigobot", "pide-el-codigo--live--1", "meta.json"), "{}");
    mkdirSync(join(root, "2026-10-11-politica-y-rigobot", "pide-el-codigo--live--2")); // started, nothing written yet
    mkdirSync(join(root, "no-manifest"));

    expect(listBatches(root).map((b) => b.id)).toEqual(["2026-10-11-politica-y-rigobot", "2026-09-29-v3-frente-a-v4"]);
    expect(batchRunIds("2026-10-11-politica-y-rigobot", root)).toEqual(["pide-el-codigo--live--1"]);
    expect(readManifest("2026-09-29-v3-frente-a-v4", root)?.kind).toBe("runs");
    expect(readManifest("no-manifest", root)).toBeNull();
  });

  it("finds its section in bench/LOG.md by heading, up to the next one", () => {
    const log = "# Log\n\n## Batch 1 · 2026-09-29\n\n**Question.** ¿A?\n\n### Results\nok\n\n## Batch 2 · 2026-09-30\n\n**Question.** ¿B?\n";
    expect(logSection("Batch 1 · 2026-09-29", log)).toBe("**Question.** ¿A?\n\n### Results\nok");
    expect(logSection("Batch 2 · 2026-09-30", log)).toBe("**Question.** ¿B?");
    expect(logSection("Batch 9", log)).toBeNull();
  });
});
