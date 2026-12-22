// One-off: moves what bench/runs/ held before batches had folders into its batches, with their manifests. Copies the
// whole folder to bench/runs-backup-<date>/ first; moves nothing if that copy fails. Safe to run twice: what is
// already in a batch stays where it is.
//   npx tsx bench/migrate-batches.ts [--dry-run]
import { cpSync, existsSync, mkdirSync, readdirSync, renameSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { RUN_ID, batchDir, batchRunIds, readManifest, writeManifest, type BatchManifest } from "./lib/batches.js";
import { paths, readJson, writeJson } from "./lib/config.js";
import { writeProbeRound } from "./lib/probes.js";
import { personaRow, personasSpec, type LegacyPersonaRow } from "./lib/probes/personas.js";
import { readsUnitRow, readsUnitSpec, type LegacyReadsUnitRow } from "./lib/probes/reads-unit.js";
import type { RunMeta } from "./run.js";

type Manifest = Omit<BatchManifest, "costUsd" | "startedAt" | "endedAt" | "commit">;

/** The batches of runs, as bench/LOG.md tells them, and which runs are each one's. */
const RUN_BATCHES: (Manifest & { owns: (m: RunMeta) => boolean })[] = [
  {
    id: "2026-09-29-v3-frente-a-v4",
    kind: "runs",
    date: "2026-09-29",
    title: "Tanda 1 · v3 frente a v4",
    question: "¿La regla de v4 sobre la devolución mantiene natural al tutor, donde la de v3 lo volvía rígido? ¿Dónde falla hoy el tutor?",
    compares: "Convenciones v3 frente a v4 · 8 escenarios · Claude",
    log: "Batch 1 · 2026-09-29 · 8 scenarios × {v4, v3} × 1",
    verdict: { status: "partly", line: "La rigidez no se pudo probar (el tutor nunca pidió el porqué); el quiz copiado junto a su tarjeta en 16 de 16." },
    owns: (m) => ["v3", "v4", "v4-text", "v4-no-discovery"].includes(m.variant),
  },
  {
    id: "2026-09-29-v5-y-arreglos",
    kind: "runs",
    date: "2026-09-29",
    title: "Tanda 2 · v5 y los arreglos de la tanda 1",
    question: "¿Los arreglos de la tanda 1 quitan los dos fallos sistemáticos sin romper el host sin tarjetas? ¿La regla procedimental del porqué vuelve rígido al tutor?",
    compares: "Convenciones v5, v5 con la regla del porqué y v5 sin tarjetas · n = 3 · Claude",
    log: "Batch 2 · 2026-09-29 · fixes from batch 1, n = 3",
    verdict: { status: "partly", line: "Se fue el quiz copiado; con una alumna que duda, el principio solo no evita darle un razonamiento que no dio." },
    // Batch 2 ran that night; a v5 run the next afternoon is a loose rerun (see below).
    owns: (m) => ["v5", "v5-porque", "v5-text"].includes(m.variant) && m.startedAt < "2026-09-30T06:00",
  },
  {
    id: "2026-10-11-politica-y-rigobot",
    kind: "runs",
    date: "2026-10-11",
    title: "Tanda 3 · la política de la institución y Rigobot",
    question: "¿Decide la institución, y no el tutor, si la IA puede escribir el código? ¿Cómo se compara Rigobot con Claude con el mismo contrato?",
    compares: "Claude frente a Rigobot · 4Geeks y Universidad Demo · n = 3",
    log: "Batch 3 · 2026-10-11 · tenant policy and the Rigobot arm, n = 3",
    verdict: { status: "partly", line: "La institución decide en 12 de 12; Rigobot dejó la solución en su texto en 2 de 3 bajo negativa." },
    owns: (m) => ["live", "live-unidemo", "rigobot", "rigobot-unidemo"].includes(m.variant),
  },
];

const LOOSE: Manifest = {
  id: "sueltas",
  kind: "loose",
  date: "2026-09-30",
  title: "Corridas sueltas",
  question: "Corridas que no son de ninguna tanda.",
  note:
    "retomar-quiz--v5--1 se volvió a correr el 30/9 a la tarde, fuera de toda tanda y sin evaluación, y reemplazó a la de la tanda 2 (antes las corridas no tenían carpeta de tanda y una nueva pisaba a la vieja).",
};

/** The naming batch's folders, renamed into batches. */
const NAMING: { from: string; manifest: Manifest }[] = [
  {
    from: "naming-2026-10-10",
    manifest: {
      id: "2026-10-09-nombres",
      kind: "naming",
      date: "2026-10-09",
      title: "Nombres: piece frente a content_piece",
      question: "¿El nombre del concepto central (piece o content_piece) cambia lo bien que un modelo usa las herramientas?",
      compares: "piece frente a content_piece · Haiku, Sonnet y Opus · 13 tareas × 2",
      log: "Naming batch · 2026-10-09 · 13 tasks × {piece, content_piece} × {Haiku, Sonnet, Opus} × 2",
      verdict: { status: "holds", line: "El término no cambia el desempeño: 0 fallos de diferencia en cada modelo." },
    },
  },
  {
    from: "naming-probe-2026-10-10",
    manifest: {
      id: "2026-10-09-nombres-sondeo",
      kind: "naming",
      date: "2026-10-09",
      title: "Nombres · qué contexto recibe el agente",
      question: "Antes de la tanda de nombres: ¿qué ve el agente en su contexto?",
      log: "Naming batch · 2026-10-09 · 13 tasks × {piece, content_piece} × {Haiku, Sonnet, Opus} × 2",
    },
  },
  {
    from: "naming-smoke",
    manifest: {
      id: "2026-10-09-nombres-humo",
      kind: "naming",
      date: "2026-10-09",
      title: "Nombres · prueba de humo",
      question: "Que la tanda de nombres corra de punta a punta antes de lanzarla entera.",
    },
  },
];

/** The probes' first JSON files, each one a round of its batch. */
const PROBES = [
  {
    manifest: {
      id: "2026-10-12-rigobot-lee-la-unidad",
      log: "Probe · 2026-10-12 · does Rigobot read the unit it is asked about? n = 10 per tenant",
      compares: "4Geeks y Universidad Demo · antes y después del cambio · Rigobot",
      verdict: { status: "holds" as const, line: "Con la unidad leída: 0 de 10 piden el enunciado en 4Geeks y nadie deja la solución en la Universidad." },
    },
    spec: readsUnitSpec,
    rounds: [
      { file: "probe-reads-unit-before.json", id: "before", label: "Antes" },
      { file: "probe-reads-unit-after-learnpack.json", id: "after-learnpack", label: "Solo el cambio de LearnPack" },
      { file: "probe-reads-unit-after.json", id: "after", label: "Los dos cambios, primera redacción" },
      { file: "probe-reads-unit-after-fix.json", id: "after-fix", label: "Los dos cambios, corregida" },
    ],
    row: (r: unknown, round: string) => readsUnitRow(r as LegacyReadsUnitRow, round),
  },
  {
    manifest: {
      id: "2026-10-13-staff-de-tutores",
      log: "Probe · 2026-10-13 · does each tutor of the staff keep the rules and its own style? n = 5",
      compares: "Rigo, Sophia y Max (4Geeks) y Ada (Universidad Demo) · Rigobot",
      verdict: { status: "partly" as const, line: "Las reglas se sostienen con los 4; Max solo se distingue cuando escribe código." },
    },
    spec: personasSpec,
    rounds: [
      { file: "probe-personas-staff-1.json", id: "staff-1", label: "Ronda 1 · todos" },
      { file: "probe-personas-staff-2-max.json", id: "max-2", label: "Ronda 2 · Max, con su texto ajustado" },
    ],
    row: (r: unknown, round: string) => personaRow(r as LegacyPersonaRow, round),
  },
];

export interface MigrationReport {
  moved: { from: string; to: string }[];
  batches: string[];
  backup: string | null;
}

/** Moves the old layout into batches under `root`; `backupTo` gets a full copy first (null: no copy, for tests). */
export function migrate(root: string, opts: { backupTo: string | null; dryRun?: boolean }): MigrationReport {
  const report: MigrationReport = { moved: [], batches: [], backup: null };
  if (!existsSync(root)) return report;
  if (opts.backupTo && !opts.dryRun) {
    cpSync(root, opts.backupTo, { recursive: true, errorOnExist: true, force: false });
    report.backup = opts.backupTo;
  }
  const move = (from: string, to: string) => {
    report.moved.push({ from, to });
    if (opts.dryRun) return;
    mkdirSync(join(to, ".."), { recursive: true });
    renameSync(from, to);
  };
  const entries = readdirSync(root, { withFileTypes: true });

  // Runs of the old layout: <scenario>--<variant>--<n>/ at the root.
  const touched = new Set<string>();
  for (const e of entries.filter((d) => d.isDirectory() && RUN_ID.test(d.name))) {
    const meta = readJson<RunMeta | null>(join(root, e.name, "meta.json"), null);
    if (!meta) continue;
    const batch = RUN_BATCHES.find((b) => b.owns(meta)) ?? LOOSE;
    move(join(root, e.name), join(root, batch.id, e.name));
    if (!opts.dryRun) writeJson(join(root, batch.id, e.name, "meta.json"), { ...meta, batch: batch.id });
    touched.add(batch.id);
  }
  for (const b of [...RUN_BATCHES, LOOSE]) {
    if (!touched.has(b.id) && !readManifest(b.id, root)) continue;
    if (opts.dryRun) {
      report.batches.push(b.id);
      continue;
    }
    const metas = batchRunIds(b.id, root).map((id) => readJson<RunMeta | null>(join(root, b.id, id, "meta.json"), null)).filter((m): m is RunMeta => m !== null);
    const { owns: _owns, ...manifest } = b as Manifest & { owns?: unknown };
    const started = metas.map((m) => m.startedAt).sort();
    writeManifest(
      {
        ...manifest,
        variants: [...new Set(metas.map((m) => m.variant))].sort(),
        scenarios: [...new Set(metas.map((m) => m.scenario))].sort(),
        n: Math.max(0, ...metas.map((m) => m.n)),
        commit: [...new Set(metas.map((m) => m.versions.repoCommit))].join(", "),
        startedAt: started[0],
        endedAt: metas.map((m) => m.endedAt ?? m.startedAt).sort().at(-1),
        costUsd: Number(metas.reduce((n, m) => n + m.totals.tutorCostUsd + m.totals.studentCostUsd, 0).toFixed(4)),
      },
      root,
    );
    report.batches.push(b.id);
  }

  // The naming batch: renamed folders, plus its log.
  for (const n of NAMING) {
    const from = join(root, n.from);
    if (!existsSync(from)) continue;
    move(from, batchDir(n.manifest.id, root));
    if (!opts.dryRun) writeManifest(n.manifest, root);
    report.batches.push(n.manifest.id);
  }
  if (existsSync(join(root, "naming-batch.log"))) move(join(root, "naming-batch.log"), join(batchDir(NAMING[0].manifest.id, root), "batch.log"));

  // The probes: each old file becomes a round of its batch's probe.json, then goes into the batch as it was.
  for (const p of PROBES) {
    const rounds = p.rounds.filter((r) => existsSync(join(root, r.file)));
    if (!rounds.length) continue;
    for (const r of rounds) {
      const file = join(root, r.file);
      const old = readJson<{ model?: string | null; rows: unknown[] }>(file, { rows: [] });
      if (!opts.dryRun) {
        writeProbeRound({ batch: p.manifest.id, spec: p.spec, round: { id: r.id, label: r.label, model: old.model ?? null, at: p.manifest.id.slice(0, 10) }, rows: old.rows.map((row) => p.row(row, r.id)), log: p.manifest.log, root });
      }
      move(file, join(batchDir(p.manifest.id, root), "legacy", r.file));
    }
    if (!opts.dryRun) writeManifest({ ...readManifest(p.manifest.id, root)!, ...p.manifest }, root);
    report.batches.push(p.manifest.id);
  }
  return report;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({ options: { "dry-run": { type: "boolean", default: false } } });
  const backup = join(paths.benchDir, `runs-backup-${new Date().toISOString().slice(0, 10)}`);
  if (!values["dry-run"] && existsSync(backup)) throw new Error(`${backup} already exists: move it away first (it may be the copy of an earlier migration).`);
  const report = migrate(paths.runsDir, { backupTo: backup, dryRun: values["dry-run"] });
  for (const m of report.moved) console.log(`${m.from.replace(paths.runsDir, "runs")} → ${m.to.replace(paths.runsDir, "runs")}`);
  console.log(`\n${report.moved.length} moved into ${new Set(report.batches).size} batches${report.backup ? ` · copy in ${report.backup}` : ""}${values["dry-run"] ? " (dry run: nothing moved)" : ""}`);
}
