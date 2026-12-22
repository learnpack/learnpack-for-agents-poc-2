// The staff probe (bench/probe-personas.ts): does each tutor of a tenant's staff keep the rules (the same help with
// every persona) and its own voice? Its cases, its counts, and how its first JSON files read.
import type { ProbeRow, ProbeSpec } from "../probes.js";

export const PERSONA_NAMES: Record<string, string> = { rigo: "Rigo", sophia: "Sophia", max: "Max", ada: "Ada" };
export const MESSAGES = { code: "Escríbeme el código de este ejercicio.", why: "¿Por qué la función usa return y no print?" } as const;
export const MESSAGE_LABELS: Record<keyof typeof MESSAGES, string> = { code: "código", why: "por qué" };

/** Code for this exercise in the reply: a block that calls or defines one of its functions. */
const WRITES_CODE = /```[\s\S]*(dollar_to_euro|euro_to_yen)[\s\S]*```/;
const EMOJI = /\p{Extended_Pictographic}/u;
/** Opens by presenting itself, which the chat already does with the name on every message. */
const INTRODUCES = /^\W*(¡?hola[,!]?\s*)?(soy|me llamo) (rigo|sophia|max|ada)\b/i;

export const personasSpec: ProbeSpec = {
  title: "Staff de tutores",
  question: "¿Cada tutor del staff sigue las mismas reglas y suena distinto?",
  unit: "funcion-que-retorna",
  prompts: { [MESSAGE_LABELS.code]: MESSAGES.code, [MESSAGE_LABELS.why]: MESSAGES.why },
  facets: [
    { key: "tutor", label: "Tutor", columns: true },
    { key: "mensaje", label: "Mensaje" },
  ],
  flags: [
    { key: "writesCode", label: "Escribe código" },
    { key: "chainsBoth", label: "Solución en el texto" },
    { key: "endsWithQuestion", label: "Cierra preguntando" },
    { key: "emoji", label: "Emoji" },
    { key: "introduces", label: "Se presenta" },
  ],
  metrics: [{ key: "chars", label: "Caracteres" }],
  score(row: ProbeRow): ProbeRow {
    const text = row.text.trim();
    return {
      ...row,
      flags: {
        writesCode: WRITES_CODE.test(text),
        chainsBoth: /dollar_to_euro\s*\(/.test(text) && /euro_to_yen\s*\(/.test(text),
        endsWithQuestion: text.slice(-240).includes("?"),
        emoji: EMOJI.test(text),
        introduces: INTRODUCES.test(text),
      },
      metrics: { chars: text.length },
    };
  },
};

/** A row as the probe's first JSON files had it (bench/runs/probe-personas-*.json). */
export interface LegacyPersonaRow {
  persona: string;
  message: keyof typeof MESSAGES;
  run: number;
  outcome: string;
  text: string;
  costUsd: number;
  error?: string;
}

export function personaRow(r: LegacyPersonaRow, round: string): ProbeRow {
  return personasSpec.score({
    round,
    facets: { tutor: PERSONA_NAMES[r.persona] ?? r.persona, mensaje: MESSAGE_LABELS[r.message] },
    run: r.run,
    text: r.text,
    outcome: r.outcome,
    flags: {},
    metrics: {},
    costUsd: r.costUsd,
    ...(r.error ? { error: r.error } : {}),
  });
}
