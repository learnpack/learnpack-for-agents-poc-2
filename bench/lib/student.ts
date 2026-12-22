import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fillTemplate, paths, type RunConfig } from "./config.js";
import { runHeadless, type HeadlessResult } from "./headless.js";
import type { Scenario } from "./scenario.js";

export interface StudentMove {
  /** chat: write in the chat box. card: answer the open card (quiz or open questions). */
  action: "chat" | "card";
  message: string;
  answers?: Record<string, number | string>;
  /** Send the message the card prepared in the chat box, as is. */
  send_prepared?: boolean;
  done: boolean;
  why: string;
}

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["action", "message", "done", "why"],
  properties: {
    action: { type: "string", enum: ["chat", "card"] },
    message: { type: "string", description: "Tu mensaje en el chat (vacío si action es card)." },
    answers: {
      type: "object",
      description: "Solo si action es card: número de pregunta → número de opción (quiz) o texto (preguntas abiertas).",
      additionalProperties: { type: ["number", "string"] },
    },
    send_prepared: { type: "boolean", description: "Enviar tal cual el mensaje que la tarjeta dejó preparado en el chat." },
    done: { type: "boolean" },
    why: { type: "string", description: "Por qué haces esto, en una frase (no lo ve el tutor)." },
  },
};

/** One student move: stateless, from the persona and the conversation as the student saw it. */
export function runStudent(opts: {
  config: RunConfig;
  scenario: Scenario;
  conversation: string;
  cards: boolean;
  openCard: boolean;
  preparedMessage: string | null;
  cwd: string;
}): Promise<HeadlessResult<StudentMove>> {
  const template = readFileSync(join(paths.promptsDir, "student.md"), "utf-8");
  const cardsNote = !opts.cards
    ? ""
    : " y las tarjetas interactivas que aparecen en el chat (descritas entre corchetes)." +
      (opts.openCard ? " Ahora hay una tarjeta con preguntas abierta: si quieres responderla, usa action \"card\" con tus respuestas en `answers`; la tarjeta las envía por ti." : "") +
      (opts.preparedMessage ? ` La tarjeta dejó preparado este mensaje en la caja del chat: «${opts.preparedMessage}». Puedes enviarlo tal cual (send_prepared: true) o escribir el tuyo.` : "");
  const prompt = fillTemplate(template, {
    persona: opts.scenario.persona.trim(),
    goal: opts.scenario.goal,
    language: opts.scenario.language,
    cards_note: cardsNote,
    conversation: opts.conversation || "(todavía no hay mensajes)",
  });
  return runHeadless<StudentMove>({ prompt, schema: SCHEMA, cwd: opts.cwd, model: opts.config.student.model, effort: opts.config.student.effort });
}
