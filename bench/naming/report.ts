// The naming batch's report: failures per model and arm, per task, and every failure with what the
// agent did, so each one can be read and classified (misreading of the term, or another cause).
//   npx tsx bench/naming/report.ts --batch naming-2026-10-09
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { paths, readJson } from "../lib/config.js";
import { ARMS } from "./catalog.js";
import type { RunResult } from "./run.js";

export function loadResults(batchDir: string): RunResult[] {
  if (!existsSync(batchDir)) return [];
  return readdirSync(batchDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => readJson<RunResult | null>(join(batchDir, d.name, "result.json"), null))
    .filter((r): r is RunResult => r !== null);
}

const cell = (rs: RunResult[]) => {
  const graded = rs.filter((r) => r.grade);
  const failed = graded.filter((r) => !r.grade!.pass).length;
  const infra = rs.length - graded.length;
  return `${failed}/${graded.length}${infra ? ` (+${infra} sin resultado)` : ""}`;
};

/** Writes report.md in the batch directory and returns it. */
export function writeReport(batchDir: string): string {
  const results = loadResults(batchDir);
  const models = [...new Set(results.map((r) => r.model))];
  const tasks = [...new Set(results.map((r) => r.task))].sort();
  const lines: string[] = [`# Naming batch: ${batchDir.split(/[\\/]/).pop()}`, ""];

  lines.push("## Fallas por modelo y versión", "", `| Modelo | ${ARMS.join(" | ")} |`, `|---|${ARMS.map(() => "---").join("|")}|`);
  for (const m of models) lines.push(`| ${m} | ${ARMS.map((a) => cell(results.filter((r) => r.model === m && r.arm === a))).join(" | ")} |`);

  const columns = models.flatMap((m) => ARMS.map((a) => ({ m, a })));
  lines.push("", "## Fallas por tarea", "", `| Tarea | ${columns.map((c) => `${c.m} ${c.a}`).join(" | ")} |`, `|---|${columns.map(() => "---").join("|")}|`);
  for (const t of tasks) lines.push(`| ${t} | ${columns.map((c) => cell(results.filter((r) => r.task === t && r.model === c.m && r.arm === c.a))).join(" | ")} |`);

  const odd = results.filter((r) => r.inventory || r.outcome !== "ok");
  if (odd.length) {
    lines.push("", "## Corridas sin resultado o con herramientas distintas", "");
    for (const r of odd) lines.push(`- \`${r.id}\`: ${r.outcome}${r.error ? ` (${r.error.slice(0, 200)})` : ""}${r.inventory ? ` inventario ${JSON.stringify(r.inventory)}` : ""}`);
  }

  lines.push("", "## Cada falla", "");
  for (const r of results.filter((x) => x.grade && !x.grade.pass).sort((a, b) => a.id.localeCompare(b.id))) {
    lines.push(`### ${r.id}`, "", ...r.grade!.reasons.map((reason) => `- ${reason}`), "", "Llamadas:", "");
    for (const c of r.calls) lines.push(`- \`${c.name}\`${c.isError ? " (error)" : ""} ${JSON.stringify(c.input).slice(0, 300)}`);
    lines.push("", `Respuesta: ${r.answer.replace(/\s+/g, " ").slice(0, 400)}`, "");
  }

  const cost = results.reduce((n, r) => n + r.costUsd, 0);
  lines.push("", `${results.length} corridas, US$${cost.toFixed(2)}.`);
  const report = lines.join("\n");
  writeFileSync(join(batchDir, "report.md"), `${report}\n`);
  return report;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({ options: { batch: { type: "string" } } });
  if (!values.batch) throw new Error("--batch <date>-nombres is required");
  console.log(writeReport(join(paths.runsDir, values.batch)));
}
