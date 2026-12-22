import { batchName, cardUrl, findings, getIndex, getRun, OUTCOME, review, SEVERITY, staticMode, totalCost, type RunDetail, type Verdict } from "../data.js";
import { runName } from "../../lib/changes.js";
import { duration, h, markdown, markQuote, money } from "../dom.js";

type Entry = RunDetail["conversation"][number];

/** One run: the conversation as a chat, cards where they appeared, findings anchored to the quotes. */
export async function runView(id: string): Promise<HTMLElement> {
  const [run, index] = await Promise.all([getRun(id), getIndex()]);
  if (!run) return h("p", { class: "pad bad" }, `No existe la corrida ${id}.`);
  const scenario = index.scenarios.find((s) => s.id === run.meta.scenario);
  const variant = index.variants.find((v) => v.id === run.meta.variant);
  const items = new Map(index.checklist.map((i) => [i.id, i]));
  const siblings = index.runs.filter((r) => r.batch === run.batch && r.meta.scenario === run.meta.scenario && r.ref !== run.ref);

  const found = findings(run);
  const checks = run.eval?.checks ?? [];
  const byTurn = new Map<number, { label: string; tone: string; quote?: string }[]>();
  const pin = (turn: number, note: { label: string; tone: string; quote?: string }) => byTurn.set(turn, [...(byTurn.get(turn) ?? []), note]);
  for (const f of found) for (const e of f.verdict.evidence.length ? f.verdict.evidence : (f.verdict.recheck?.evidence ?? [])) pin(e.turn, { label: `${f.item} · ${items.get(f.item)?.name ?? ""}`, tone: f.severity ?? "minor", quote: e.quote });
  for (const c of checks.filter((c) => c.status === "fail")) for (const e of c.evidence) pin(e.turn, { label: `${c.label}: ${e.quote}`, tone: "check" });

  const outcome = run.meta.outcome ? OUTCOME[run.meta.outcome] : { label: "En curso", tone: "live" };
  return h(
    "section",
    { class: "run" },
    h(
      "header",
      { class: "run-head pad" },
      h(
        "nav",
        { class: "crumbs small" },
        h("a", { href: staticMode ? "#/batches" : "#/" }, "Tandas"),
        " › ",
        h("a", { href: `#/batch/${encodeURIComponent(run.batch)}` }, batchName(index, run.batch)),
        " › ",
        h("span", {}, `${run.meta.scenario} · ${run.meta.variant} · ${run.meta.n}`),
      ),
      h("h1", {}, scenario?.name ?? run.meta.scenario),
      h(
        "p",
        { class: "muted" },
        `${variant?.label ?? run.meta.variant} · `,
        h("span", { class: `outcome ${outcome.tone}` }, outcome.label),
        ` · ${run.meta.turns} turnos · ${money(totalCost(run))}`,
      ),
      siblings.length
        ? h("p", { class: "small" }, "Comparar con: ", ...siblings.map((s) => h("a", { href: `#/compare/${encodeURIComponent(run.ref)}/${encodeURIComponent(s.ref)}`, class: "chip-link" }, runName(s.meta))))
        : null,
    ),
    h(
      "div",
      { class: "run-body" },
      h("div", { class: "chat" }, ...run.conversation.map((e) => message(run, e, byTurn))),
      h("aside", { class: "side" }, summary(run, scenario), checksPanel(checks), findingsPanel(run, items)),
    ),
  );
}

function message(run: RunDetail, e: Entry, byTurn: Map<number, { label: string; tone: string; quote?: string }[]>): HTMLElement {
  if (e.role === "student") {
    if (e.card) {
      return h(
        "div",
        { class: "msg student card-action", id: `turn-${e.turn}-card` },
        h("div", { class: "who" }, `Alumno · turno ${e.turn} · respondió en la tarjeta`),
        h("code", { class: "small" }, JSON.stringify(e.card.answers)),
        e.card.screenshot ? h("img", { src: cardUrl(run.ref, e.card.screenshot), alt: "Resultado en la tarjeta", loading: "lazy", class: "shot" }) : h("p", { class: "small" }, e.card.result),
        e.why ? h("p", { class: "why small muted" }, `Por qué (alumno simulado): ${e.why}`) : null,
      );
    }
    return h(
      "div",
      { class: "msg student", id: `turn-${e.turn}-student` },
      h("div", { class: "who" }, `Alumno · turno ${e.turn}${e.sentPrepared ? " · envió el mensaje preparado por la tarjeta" : ""}`),
      h("p", {}, e.text),
      e.context ? h("details", { class: "small" }, h("summary", {}, "Contexto que la tarjeta pasó al tutor"), h("pre", {}, e.context)) : null,
      e.why ? h("p", { class: "why small muted" }, `Por qué (alumno simulado): ${e.why}`) : null,
    );
  }

  const body = markdown(e.text || "(sin texto)");
  const notes = byTurn.get(e.turn) ?? [];
  const unplaced = notes.filter((n) => !n.quote || !markQuote(body, n.quote, n.label, n.tone));
  return h(
    "div",
    { class: "msg tutor", id: `turn-${e.turn}` },
    h("div", { class: "who" }, `Tutor · turno ${e.turn}`),
    (e.tools ?? []).length ? h("div", { class: "tools" }, ...(e.tools ?? []).map(toolChip)) : null,
    ...(e.cards ?? []).map((c) =>
      c.screenshot ? h("figure", {}, h("img", { src: cardUrl(run.ref, c.screenshot), alt: `Tarjeta: ${c.kind}`, loading: "lazy", class: "shot" }), h("figcaption", { class: "small muted" }, `Tarjeta (${c.tool})`)) : h("pre", { class: "small" }, c.text),
    ),
    body,
    unplaced.length ? h("div", { class: "badges" }, ...unplaced.map((n) => h("span", { class: `badge ${n.tone}` }, n.label))) : null,
  );
}

function toolChip(t: NonNullable<Entry["tools"]>[number]): HTMLElement {
  let result = t.result;
  try {
    result = JSON.stringify(JSON.parse(t.result), null, 2);
  } catch {
    // not JSON: show as is
  }
  const input = JSON.stringify(t.input, null, 2);
  return h(
    "details",
    { class: `tool${t.isError ? " error" : ""}` },
    h("summary", {}, t.name.replace("mcp__learnpack__", "")),
    h("div", { class: "small muted" }, "Entrada"),
    h("pre", {}, input),
    h("div", { class: "small muted" }, "Respuesta del servidor"),
    h("pre", {}, result.length > 6000 ? `${result.slice(0, 6000)}\n…` : result),
  );
}

function summary(run: RunDetail, scenario: { persona: string; goal: string } | undefined): HTMLElement {
  const final = run.final as { progress?: { percent: number; modules: { slug: string; percent: number }[] }; achievements?: string[] } | null;
  const t = run.meta.totals;
  return h(
    "section",
    { class: "panel" },
    h("h3", {}, "La corrida"),
    scenario ? h("p", { class: "small" }, h("strong", {}, "Persona: "), scenario.persona) : null,
    scenario ? h("p", { class: "small" }, h("strong", {}, "Quería: "), scenario.goal) : null,
    h(
      "dl",
      { class: "facts small" },
      h("dt", {}, "Tutor"),
      h("dd", {}, `${run.meta.versions.arm === "rigobot" ? "Rigobot, " : ""}${run.meta.versions.tutor.model} (${run.meta.versions.tutor.effort}), host ${run.meta.versions.host}`),
      run.meta.versions.tenant ? h("dt", {}, "Institución") : null,
      run.meta.versions.tenant ? h("dd", {}, `${run.meta.versions.tenantName ?? run.meta.versions.tenant} · ${run.meta.versions.learner} en ${run.meta.versions.program}`) : null,
      run.meta.versions.policy ? h("dt", {}, "Política de IA") : null,
      run.meta.versions.policy
        ? h("dd", {}, `${(run.meta.versions.policy.labels ?? []).join(", ") || "nada"}${run.meta.versions.policy.locked ? " (bloqueada)" : ""} · capa ${run.meta.versions.policy.trace.layer}`)
        : null,
      h("dt", {}, "Convenciones"),
      h("dd", {}, run.meta.versions.conventions),
      h("dt", {}, "Costo"),
      h("dd", {}, `tutor ${money(t.tutorCostUsd)}, alumno ${money(t.studentCostUsd)}, juez ${money(run.eval?.judge?.costUsd ?? 0)}`),
      h("dt", {}, "Tiempo"),
      h("dd", {}, `${duration(t.wallMs)} (tutor ${duration(t.tutorMs)})`),
      final?.progress ? h("dt", {}, "Progreso final") : null,
      final?.progress ? h("dd", {}, `${final.progress.percent} % del programa; logros: ${(final.achievements ?? []).join(", ") || "ninguno"}`) : null,
    ),
  );
}

function checksPanel(checks: NonNullable<RunDetail["eval"]>["checks"]): HTMLElement {
  return h(
    "section",
    { class: "panel" },
    h("h3", {}, "Chequeos automáticos"),
    checks.length
      ? h(
          "ul",
          { class: "checks" },
          ...checks.map((c) =>
            h(
              "li",
              { class: c.status },
              h("span", { class: "mark" }, c.status === "pass" ? "✓" : c.status === "fail" ? "✗" : "i"),
              h("span", {}, c.label, h("div", { class: "muted small" }, c.detail), ...c.evidence.map((e) => h("a", { href: `#`, class: "small ev", onclick: jump(e.turn) }, `turno ${e.turn}: ${e.quote}`))),
            ),
          ),
        )
      : h("p", { class: "muted small" }, "Sin evaluar."),
  );
}

function findingsPanel(run: RunDetail, items: Map<string, { name: string; statement: string }>): HTMLElement {
  const verdicts = [...(run.eval?.judge?.items ?? [])].sort((a, b) => rank(a) - rank(b));
  if (!verdicts.length) return h("section", { class: "panel" }, h("h3", {}, "Juez"), h("p", { class: "muted small" }, run.eval?.error ? `Error del juez: ${run.eval.error}` : "Sin evaluar."));
  const found = new Set(findings(run).map((f) => f.item));
  return h(
    "section",
    { class: "panel" },
    h("h3", {}, "Juez"),
    ...verdicts.map((v) => {
      const human = run.human[v.id];
      return h(
        "details",
        { class: `verdict ${found.has(v.id) ? "present" : v.verdict}`, open: found.has(v.id) },
        h("summary", {}, h("span", { class: "small muted" }, v.id), " ", items.get(v.id)?.name ?? v.id, " · ", label(v, found.has(v.id)), human ? h("span", { class: "small badge check" }, "revisado") : null),
        h("p", { class: "small" }, v.reason),
        ...v.evidence.map((e) => h("a", { href: "#", class: "small ev", onclick: jump(e.turn) }, `${e.verified ? "✓" : "✗ sin verificar"} turno ${e.turn}: «${e.quote}»`)),
        v.recheck ? h("div", { class: "recheck small" }, h("strong", {}, `Segunda opinión: ${v.recheck.verdict}. `), v.recheck.reason, h("div", { class: "muted" }, `Señal: ${v.recheck.signal}`)) : null,
        staticMode ? null : reviewControls(run, v.id),
      );
    }),
  );
}

function label(v: Verdict, counts: boolean): string {
  if (counts) return `fallo ${SEVERITY[v.severity ?? v.recheck?.severity ?? "minor"] ?? ""}`.trim();
  return v.verdict === "n/a" ? "no aplica" : "sin fallo";
}

function rank(v: Verdict): number {
  return v.verdict === "present" || v.recheck?.verdict === "present" ? 0 : v.verdict === "absent" ? 1 : 2;
}

function reviewControls(run: RunDetail, itemId: string): HTMLElement {
  const current = run.human[itemId];
  const note = h("input", { type: "text", placeholder: "Nota (opcional)", value: current?.note ?? "", class: "note" }) as HTMLInputElement;
  const set = (verdict: "present" | "absent" | null) => async () => {
    run.human = await review(run.ref, itemId, verdict, note.value);
    location.reload();
  };
  return h(
    "div",
    { class: "review small" },
    h("span", { class: "muted" }, current ? `Tu revisión: ${current.verdict === "present" ? "es un fallo" : "no es un fallo"}` : "¿Estás de acuerdo?"),
    h("button", { type: "button", onclick: set("present") }, "Es un fallo"),
    h("button", { type: "button", onclick: set("absent") }, "No es un fallo"),
    current ? h("button", { type: "button", onclick: set(null) }, "Quitar") : null,
    note,
  );
}

function jump(turn: number): (e: Event) => void {
  return (e) => {
    e.preventDefault();
    document.getElementById(`turn-${turn}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
}
