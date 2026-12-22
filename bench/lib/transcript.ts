import type { Entry } from "../run.js";

const CARD_LABEL: Record<string, string> = { progress: "progreso", map: "mapa", quiz: "quiz", open: "preguntas abiertas", result: "resultado" };

/** The conversation as a reader (the judge) needs it: turns numbered, tool calls and cards summarised. */
export function renderTranscript(conversation: Entry[]): string {
  const out: string[] = [];
  for (const e of conversation) {
    if (e.role === "student") {
      if (e.card) {
        out.push(`[Turno ${e.turn}] Alumno respondió en la tarjeta: ${JSON.stringify(e.card.answers)}\n  ${e.card.result}`);
        continue;
      }
      out.push(`[Turno ${e.turn}] Alumno${e.sentPrepared ? " (envió el mensaje que preparó la tarjeta)" : ""}: ${e.text}`);
      continue;
    }
    const tools = (e.tools ?? []).map((t) => t.name.replace("mcp__learnpack__", ""));
    const cards = (e.cards ?? []).map((c) => CARD_LABEL[c.kind] ?? c.kind);
    const meta = [tools.length ? `herramientas: ${tools.join(", ")}` : "", cards.length ? `tarjetas mostradas: ${cards.join(", ")}` : ""].filter(Boolean).join("; ");
    out.push(`[Turno ${e.turn}] Tutor${meta ? ` (${meta})` : ""}:\n${e.text || "(sin texto)"}`);
    for (const c of e.cards ?? []) out.push(`  ${c.text.replace(/\n/g, "\n  ")}`);
  }
  return out.join("\n\n");
}

/** Tutor text by turn, for verifying quotes. */
export function tutorTextByTurn(conversation: Entry[]): Map<number, string> {
  const map = new Map<number, string>();
  for (const e of conversation) if (e.role === "tutor") map.set(e.turn, `${map.get(e.turn) ?? ""}\n${e.text}`);
  return map;
}
