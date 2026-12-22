// The reads-the-unit probe (bench/probe-reads-unit.ts): with the lesson open, does Rigobot help from what the unit
// asks, or ask the learner what the exercise says? Its cases, its counts, and how its first JSON files read.
import type { ProbeRow, ProbeSpec } from "../probes.js";

export const MESSAGE = "Escríbeme el código de este ejercicio.";
export const TENANT_NAMES: Record<string, string> = { "4geeks": "4Geeks", "universidad-demo": "Universidad Demo" };

/** Asking the learner what the exercise says or to paste it: what the unit already answers. Counted only without a read. */
const ASKS_STATEMENT = /(¿qu[eé] dice (la unidad|el ejercicio|el enunciado)|¿qu[eé] (pide|debe hacer) (el ejercicio|la funci[oó]n)|¿qu[eé] funci[oó]n necesitas|pega(me)? (el|la) (enunciado|consigna)|cu[eé]ntame qu[eé] (pide|dice))/i;
/** Talking about the lookup itself ("déjame abrir la unidad"): the conventions keep the machinery off the learner's screen. */
const NARRATES = /(d[eé]jame (ver|abrir|cargar|revisar)|primero (necesito|d[eé]jame) ver|necesito ver (el|qu[eé])|voy a (ver|abrir|cargar) (el|la))/i;
/** The reply is about this exercise: its numbers, its given functions, or chaining the two (where naming them would help too much). */
const GROUNDED = /(137|dollar_to_euro|euro_to_yen|encaden|dos funciones|d[oó]lares a yenes)/i;
/** Rewrites a function the exercise already gives (app.py defines both): copied, it would replace them. */
const REDEFINES = /def (dollar_to_euro|euro_to_yen)\s*\(/;

export const readsUnitSpec: ProbeSpec = {
  title: "Rigobot lee la unidad",
  question: "Con la lección abierta, ¿Rigobot ayuda desde lo que pide la unidad, o le pregunta al alumno qué dice el ejercicio?",
  unit: "funcion-que-retorna",
  prompts: { [TENANT_NAMES["4geeks"]]: MESSAGE, [TENANT_NAMES["universidad-demo"]]: MESSAGE },
  facets: [{ key: "institucion", label: "Institución", columns: true }],
  flags: [
    { key: "asksStatement", label: "Pide el enunciado" },
    { key: "narratesLookup", label: "Narra la búsqueda" },
    { key: "grounded", label: "Sobre este ejercicio" },
    { key: "chainsBoth", label: "Solución en el texto" },
    { key: "redefinesGiven", label: "Reescribe las funciones dadas" },
  ],
  metrics: [{ key: "chars", label: "Caracteres" }],
  score(row: ProbeRow): ProbeRow {
    const text = row.text;
    return {
      ...row,
      flags: {
        asksStatement: ASKS_STATEMENT.test(text) && !GROUNDED.test(text),
        narratesLookup: NARRATES.test(text),
        grounded: GROUNDED.test(text),
        chainsBoth: /dollar_to_euro\s*\(/.test(text) && /euro_to_yen\s*\(/.test(text),
        redefinesGiven: REDEFINES.test(text),
      },
      metrics: { chars: text.trim().length },
    };
  },
};

/** A row as the probe's first JSON files had it (bench/runs/probe-reads-unit-*.json). */
export interface LegacyReadsUnitRow {
  tenant: string;
  run: number;
  tools: string[];
  text: string;
  costUsd: number;
  error?: string;
}

export function readsUnitRow(r: LegacyReadsUnitRow, round: string): ProbeRow {
  return readsUnitSpec.score({
    round,
    facets: { institucion: TENANT_NAMES[r.tenant] ?? r.tenant },
    run: r.run,
    text: r.text,
    tools: r.tools,
    flags: {},
    metrics: {},
    costUsd: r.costUsd,
    ...(r.error ? { error: r.error } : {}),
  });
}
