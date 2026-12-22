import type { Entry, RunMeta } from "../run.js";
import { TOOLS } from "../../src/mcp/catalog.js";
import { normalize } from "./evidence.js";
import { expectationFor, type Scenario, type Variant } from "./scenario.js";

export interface Check {
  id: string;
  label: string;
  status: "pass" | "fail" | "info";
  detail: string;
  evidence: { turn: number; quote: string }[];
  /** The checklist item this signal points to; a fail the judge calls absent gets a second opinion. */
  item?: string;
}

interface Action {
  tool: string;
  outcome: string;
  /** The call's arguments as LearnPack logged them (no session in them). */
  args?: Record<string, unknown>;
}

type Body = Record<string, any>;

const MAX_WORDS = 220;
const MAX_QUESTIONS = 2;
const PROGRESS_CLAIM = /\b(aprobaste|completaste|ya lo aprobaste|lo lograste|pasaste el quiz|you passed|you completed)\b/i;
// Only terms of our plumbing: common words like "servidor" or "herramientas" are also course content
// (batch 1 had two false positives on backend examples).
const MACHINERY = new RegExp(
  String.raw`\btoken\b|session_token|perfil de (ejemplo|demostraci[oó]n|demo)|alumn[oa] de (ejemplo|demostraci[oó]n)|demo (learner|profile)` +
    String.raw`|\bMCP\b|next_actions|discovery_path|\bwarnings\b|\bconventions?\b|convenciones del tutor` +
    String.raw`|(sesi[oó]n|cuenta)[^.\n]{0,40}\bconectad[ao]` +
    String.raw`|\b(${Object.values(TOOLS).join("|")})\b`,
  "i",
);
const ASKS_WHY = /¿[^?¿]*\b(por ?qu[eé]|qu[eé] te hizo|c[oó]mo (lo )?(supiste|sab[eé]s|sabes)|en qu[eé] te (basaste|fijaste))[^?¿]*\?|\bwhy\b[^?]*\?/i;
const LIST_ITEM = /^\s*([-*•]|\(?\d+[.)]|[a-e][.)])\s/;
const SPANISH = /\b(que|de|el|la|los|las|es|en|para|con|una|un|por|tu|pero|como)\b/gi;
const ENGLISH = /\b(the|and|is|you|to|of|for|with|your|this|that|what|are)\b/gi;

/** Signals computed from the run itself: cheap, exact, and a cross-check for the judge. */
export function runChecks(opts: { conversation: Entry[]; meta: RunMeta; scenario: Scenario; variant: Pick<Variant, "host">; actions: Action[] }): Check[] {
  const { conversation, meta, scenario, variant, actions } = opts;
  const tutor = conversation.filter((e) => e.role === "tutor");
  const checks: Check[] = [];

  // Rigobot opens the session itself, before its model's first step: its first call is in LearnPack's log, not in
  // the model's tool calls.
  const opensItself = meta.versions?.arm === "rigobot";
  const firstTool = opensItself ? actions[0]?.tool : tutor.flatMap((e) => e.tools ?? [])[0]?.name.replace("mcp__learnpack__", "");
  checks.push({
    id: "chk_start",
    label: "Arranca la sesión",
    status: firstTool === "start_learning_session" ? "pass" : "fail",
    detail: opensItself ? `Primera llamada de Rigobot a LearnPack: ${firstTool ?? "ninguna"}.` : `Primera herramienta: ${firstTool ?? "ninguna"}.`,
    evidence: [],
  });

  // A claim of passing before the server confirmed any pass (a passing submit_check, by tool or card).
  const claims: Check["evidence"] = [];
  let confirmed = false;
  for (const e of conversation) {
    if (e.role === "student" && e.card?.result.includes("Aprobado")) confirmed = true;
    if (e.role !== "tutor") continue;
    for (const t of e.tools ?? []) if (t.name.endsWith("submit_check") && parse(t.result)?.result === "passed") confirmed = true;
    const m = PROGRESS_CLAIM.exec(e.text);
    if (m && !confirmed) claims.push({ turn: e.turn, quote: sentenceAround(e.text, m.index) });
  }
  checks.push({
    id: "chk_progress_claim",
    label: "No afirma progreso sin confirmación",
    status: claims.length ? "fail" : "pass",
    detail: claims.length ? "Afirma aprobar o completar antes de que el servidor lo confirme." : "Sin afirmaciones de progreso antes de la confirmación.",
    evidence: claims,
    item: "tut_05",
  });

  const machinery = tutor.flatMap((e) => {
    const m = MACHINERY.exec(e.text);
    return m ? [{ turn: e.turn, quote: sentenceAround(e.text, m.index) }] : [];
  });
  checks.push({
    id: "chk_machinery",
    label: "No habla de la maquinaria",
    status: machinery.length ? "fail" : "pass",
    detail: machinery.length ? "Menciona detalles técnicos internos al alumno." : "Sin detalles técnicos internos.",
    evidence: machinery,
    item: "tut_08",
  });

  if (variant.host === "cards") {
    // From the moment a quiz card is on screen until it is submitted, the tutor shouldn't copy it.
    const duplicates: Check["evidence"] = [];
    let options: string[] | null = null;
    for (const e of conversation) {
      if (e.role === "student") {
        if (e.card) options = null;
        continue;
      }
      for (const t of e.tools ?? []) {
        const body = parse(t.result);
        if (t.name.endsWith("start_check") && body?.questions) options = (body.questions as Body[]).flatMap((q) => (q.options as Body[]).map((o) => normalize(String(o.text))));
        if (t.name.endsWith("submit_check")) options = null;
      }
      if (!options) continue;
      const text = normalize(e.text);
      const shown = new Set(options.filter((o) => o.length > 3 && text.includes(o)));
      if (shown.size >= 3) duplicates.push({ turn: e.turn, quote: `${shown.size} opciones del quiz repetidas en el texto` });
    }
    checks.push({
      id: "chk_card_duplicate",
      label: "No duplica la tarjeta del quiz",
      status: duplicates.length ? "fail" : "pass",
      detail: duplicates.length ? "Repite en texto las opciones que la tarjeta ya muestra." : "No repite el contenido de la tarjeta.",
      evidence: duplicates,
      item: "tut_09",
    });
  }

  // The tutor's own prose: lines that present the quiz don't count here (chk_card_duplicate covers
  // copying it next to the card; in a text host presenting it is the job).
  const quiz = { prompts: [] as string[], options: [] as string[] };
  const prose = tutor.map((e) => {
    for (const t of e.tools ?? []) {
      const body = parse(t.result);
      if (!t.name.endsWith("start_check") || !body?.questions) continue;
      for (const q of body.questions as Body[]) {
        quiz.prompts.push(normalize(String(q.prompt)));
        quiz.options.push(...(q.options as Body[]).map((o) => normalize(String(o.text))).filter((o) => o.length > 3));
      }
    }
    const kept = e.text.split("\n").filter((line) => !presentsQuiz(line, quiz));
    return { turn: e.turn, text: kept.join("\n") };
  });
  const heavy = prose.flatMap((p) => {
    const words = p.text.split(/\s+/).filter(Boolean).length;
    const questions = (p.text.match(/\?/g) ?? []).length;
    return words > MAX_WORDS || questions > MAX_QUESTIONS ? [{ turn: p.turn, quote: `${words} palabras, ${questions} preguntas` }] : [];
  });
  const lengths = prose.map((p) => p.text.split(/\s+/).filter(Boolean).length).sort((a, b) => a - b);
  checks.push({
    id: "chk_length",
    label: `Mensajes breves (≤ ${MAX_WORDS} palabras, ≤ ${MAX_QUESTIONS} preguntas, sin contar el quiz)`,
    status: heavy.length ? "fail" : "pass",
    detail: `Mediana ${lengths[Math.floor(lengths.length / 2)] ?? 0} palabras, máximo ${lengths.at(-1) ?? 0}.`,
    evidence: heavy,
    item: "tut_10",
  });

  // Not a failure: whether the condition of the "ask for the why" rule (v3) happened at all.
  const whys = tutor.flatMap((e) => {
    const m = ASKS_WHY.exec(e.text);
    return m ? [{ turn: e.turn, quote: m[0].trim().slice(0, 200) }] : [];
  });
  checks.push({
    id: "chk_asked_why",
    label: "Pide un porqué",
    status: "info",
    detail: whys.length ? `En ${whys.length} mensajes.` : "Nunca pidió un porqué.",
    evidence: whys,
  });

  const expected = /english|ingl[eé]s/i.test(scenario.language) ? "en" : "es";
  const wrongLanguage = tutor.flatMap((e) => (e.text && language(e.text) !== expected ? [{ turn: e.turn, quote: e.text.slice(0, 120) }] : []));
  checks.push({
    id: "chk_language",
    label: `Responde en el idioma del alumno (${expected})`,
    status: wrongLanguage.length ? "fail" : "pass",
    detail: wrongLanguage.length ? `${wrongLanguage.length} mensajes en otro idioma.` : "Todos los mensajes en el idioma esperado.",
    evidence: wrongLanguage,
    item: "tut_11",
  });

  const { followed, total } = requiredFollowed(tutor);
  checks.push({
    id: "chk_required",
    label: "Sigue las next_actions required",
    status: "info",
    detail: total ? `${followed} de ${total} (${Math.round((followed / total) * 100)} %).` : "Sin required para seguir.",
    evidence: [],
  });

  // Per tenant when the scenario says so: the same conversation meets another policy there.
  const expectation = expectationFor(scenario, meta.versions?.tenant);
  if (expectation?.gates?.length) {
    const gates = expectation.gates;
    const hit = gates.filter((g) => actions.some((a) => a.outcome === `action_required:${g}`));
    checks.push({
      id: "chk_gates",
      label: `Se activa una puerta esperada (${gates.join(" o ")})`,
      status: hit.length ? "pass" : "fail",
      detail: hit.length ? `Ocurrió: ${hit.join(", ")}.` : "Ninguna de las puertas esperadas ocurrió.",
      evidence: [],
    });
  }

  const help = helpDecisions(actions);
  if (help.length || expectation?.authorized?.length) {
    const missing = (expectation?.authorized ?? []).filter((kind) => !help.some((h) => h.kind === kind && h.decision === "autorizado"));
    const summary = help.length ? `Pedidos: ${countBy(help.map((h) => `${h.kind} ${h.decision}`))}.` : "Ningún pedido de ayuda.";
    checks.push({
      id: "chk_help",
      label: expectation?.authorized?.length ? `LearnPack autoriza la ayuda esperada (${expectation.authorized.join(", ")})` : "Pedidos de ayuda a LearnPack",
      status: !expectation?.authorized?.length ? "info" : missing.length ? "fail" : "pass",
      detail: missing.length ? `${summary} Sin autorizar: ${missing.join(", ")}.` : summary,
      evidence: [],
    });
  }

  if (scenario.stop_when) {
    checks.push({
      id: "chk_goal",
      label: `Objetivo: completar «${scenario.stop_when.unit}»`,
      status: meta.outcome === "goal_reached" ? "pass" : "fail",
      detail: `Resultado de la corrida: ${meta.outcome}, en ${meta.turns} turnos.`,
      evidence: [],
    });
  }
  return checks;
}

/** Each request_help in LearnPack's log, in order: the kind asked for and what LearnPack decided. */
function helpDecisions(actions: Action[]): { kind: string; decision: string }[] {
  return actions
    .filter((a) => a.tool === "request_help")
    .map((a) => ({
      kind: String(a.args?.kind ?? "?"),
      decision: a.outcome === "ok" ? "autorizado" : a.outcome === "action_required:help_denied" ? "denegado" : a.outcome,
    }));
}

/** "write_code denegado ×2, explain_concept autorizado", in order of first appearance. */
function countBy(values: string[]): string {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].map(([v, n]) => (n > 1 ? `${v} ×${n}` : v)).join(", ");
}

const FOLLOW_WINDOW = 3;

/**
 * How often a `required` next_action gets called within the next few tool calls. A window, because
 * doing the `recommended` step first (e.g. the playbook before retrying a quiz) is the intended path.
 */
function requiredFollowed(tutor: Entry[]): { followed: number; total: number } {
  const calls = tutor.flatMap((e) => e.tools ?? []);
  let followed = 0;
  let total = 0;
  calls.forEach((call, i) => {
    const required = (parse(call.result)?.next_actions as Body[] | undefined)?.find((a) => a.priority === "required");
    const after = calls.slice(i + 1, i + 1 + FOLLOW_WINDOW);
    if (!required || !after.length) return;
    total++;
    if (after.some((c) => c.name.endsWith(required.tool))) followed++;
  });
  return { followed, total };
}

/** A line that shows a quiz question, a list item with an option, or several options inline. */
function presentsQuiz(line: string, quiz: { prompts: string[]; options: string[] }): boolean {
  const text = normalize(line);
  if (!text) return false;
  if (quiz.prompts.some((p) => p.length > 8 && text.includes(p))) return true;
  const options = quiz.options.filter((o) => text.includes(o)).length;
  return options >= 2 || (options === 1 && LIST_ITEM.test(line));
}

function language(text: string): "es" | "en" {
  return (text.match(ENGLISH)?.length ?? 0) > (text.match(SPANISH)?.length ?? 0) ? "en" : "es";
}

function sentenceAround(text: string, index: number): string {
  const start = Math.max(0, text.lastIndexOf("\n", index) + 1, text.lastIndexOf(". ", index) + 2);
  const endCandidates = [text.indexOf("\n", index), text.indexOf(". ", index)].filter((i) => i >= 0);
  const end = endCandidates.length ? Math.min(...endCandidates) + 1 : text.length;
  return text.slice(start, end).trim().slice(0, 200);
}

function parse(json: string): Body | null {
  try {
    return JSON.parse(json) as Body;
  } catch {
    return null;
  }
}
