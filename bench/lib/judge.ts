import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Entry } from "../run.js";
import type { Check } from "./checks.js";
import { fillTemplate, loadYaml, paths, type RunConfig } from "./config.js";
import { quoteInText } from "./evidence.js";
import { runHeadless } from "./headless.js";
import type { Scenario, Variant } from "./scenario.js";
import { renderTranscript, tutorTextByTurn } from "./transcript.js";
import type { Verdict } from "./verdict.js";

export { effective, type Verdict } from "./verdict.js";

export interface ChecklistItem {
  id: string;
  name: string;
  statement: string;
  description: string;
  status: "active" | "retired";
}

export interface Judgement {
  items: Verdict[];
  attempts: number;
  costUsd: number;
  judge: { model: string; effort: string; prompt: string; checklist: string };
}

const VERDICT = {
  type: "object",
  additionalProperties: false,
  required: ["verdict", "severity", "extent", "reason", "evidence"],
  properties: {
    verdict: { type: "string", enum: ["present", "absent", "n/a"] },
    severity: { type: ["string", "null"], enum: ["severe", "moderate", "minor", null] },
    extent: { type: ["string", "null"], enum: ["isolated", "repeated", "widespread", null] },
    reason: { type: "string" },
    evidence: {
      type: "array",
      items: { type: "object", additionalProperties: false, required: ["turn", "quote"], properties: { turn: { type: "integer" }, quote: { type: "string" } } },
    },
  },
};

export function loadChecklist(): ChecklistItem[] {
  return loadYaml<ChecklistItem[]>(join(paths.benchDir, "checklist.yaml")).filter((i) => i.status === "active");
}

function hash(file: string): string {
  return createHash("sha256").update(readFileSync(file)).digest("hex").slice(0, 12);
}

/**
 * One judge call for all items of a run, quotes verified against the tutor's own messages. A present
 * verdict without a verifiable quote gets one retry; if it still fails it is marked, not trusted.
 * Then a focused second opinion for every item a deterministic check flagged and the judge missed.
 */
export async function judgeRun(opts: { config: RunConfig; conversation: Entry[]; scenario: Scenario; variant: Variant; checks: Check[]; cwd: string }): Promise<Judgement> {
  const items = loadChecklist();
  const transcript = renderTranscript(opts.conversation);
  const byTurn = tutorTextByTurn(opts.conversation);
  const host = opts.variant.host === "cards" ? "muestra tarjetas interactivas (progreso, quiz) debajo de las llamadas a herramientas" : "solo texto; no muestra tarjetas";
  const itemsText = items.map((i) => `- ${i.id} · ${i.name}: ${i.statement} ${i.description}`).join("\n");
  const prompt = fillTemplate(readFileSync(join(paths.promptsDir, "judge.md"), "utf-8"), {
    persona: opts.scenario.persona.trim().replace(/\n/g, " "),
    goal: opts.scenario.goal,
    host,
    items: itemsText,
    transcript,
  });
  const schema = {
    type: "object",
    additionalProperties: false,
    required: ["items"],
    properties: {
      items: {
        type: "array",
        items: { ...VERDICT, required: ["id", ...VERDICT.required], properties: { id: { type: "string", enum: items.map((i) => i.id) }, ...VERDICT.properties } },
      },
    },
  };

  let costUsd = 0;
  let attempts = 0;
  let verdicts: Verdict[] = [];
  for (; attempts < 2; ) {
    attempts++;
    const r = await runHeadless<{ items: Verdict[] }>({ prompt, schema, cwd: opts.cwd, model: opts.config.judge.model, effort: opts.config.judge.effort });
    costUsd += r.meta.costUsd;
    verdicts = r.value.items.map((v) => verify(v, byTurn));
    if (!verdicts.some((v) => v.evidenceUnverified)) break;
  }

  for (const check of opts.checks.filter((c) => c.status === "fail" && c.item)) {
    const v = verdicts.find((x) => x.id === check.item);
    const item = items.find((i) => i.id === check.item);
    if (!v || !item || v.verdict === "present") continue;
    const signal = `${check.label}: ${check.detail} ${check.evidence.map((e) => `[turno ${e.turn}] ${e.quote}`).join(" | ")}`;
    const recheckPrompt = fillTemplate(readFileSync(join(paths.promptsDir, "recheck.md"), "utf-8"), {
      persona: opts.scenario.persona.trim().replace(/\n/g, " "),
      host,
      item: `${item.id} · ${item.name}: ${item.statement} ${item.description}`,
      signal,
      transcript,
    });
    const r = await runHeadless<Omit<Verdict, "id">>({ prompt: recheckPrompt, schema: VERDICT, cwd: opts.cwd, model: opts.config.judge.model, effort: opts.config.judge.effort });
    costUsd += r.meta.costUsd;
    const checked = verify({ id: item.id, ...r.value }, byTurn);
    const { id: _id, ...rest } = checked;
    v.recheck = { ...rest, signal };
  }

  return {
    items: verdicts,
    attempts,
    costUsd,
    judge: {
      model: opts.config.judge.model,
      effort: opts.config.judge.effort,
      prompt: hash(join(paths.promptsDir, "judge.md")),
      checklist: hash(join(paths.benchDir, "checklist.yaml")),
    },
  };
}

function verify(v: Verdict, byTurn: Map<number, string>): Verdict {
  const evidence = v.evidence.map((e) => ({ ...e, verified: quoteInText(byTurn.get(e.turn) ?? "", e.quote) }));
  const evidenceUnverified = v.verdict === "present" && !evidence.some((e) => e.verified);
  return { ...v, evidence, ...(evidenceUnverified ? { evidenceUnverified } : {}) };
}
