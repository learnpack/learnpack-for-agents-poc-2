// The dev pages over Rigobot's transcripts: the list of conversations and one conversation, step by step. Plain
// server-rendered HTML, everything escaped, no scripts and no external assets; light or dark, as the system says.
import type { ConversationSummary, TranscriptStep, TurnRecord } from "./transcripts.js";

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const STYLE = `
:root { color-scheme: light dark; --bg: #fbfaf7; --fg: #1d1f23; --muted: #646a73; --rule: #dedbd3; --panel: #ffffff; --code: #f3f1ec; --accent: #5b4bd6; --bad: #b3261e; }
@media (prefers-color-scheme: dark) { :root { --bg: #15171a; --fg: #e7e8ea; --muted: #9aa0a8; --rule: #2e3237; --panel: #1c1f23; --code: #23272c; --accent: #a99cff; --bad: #ff8a80; } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--fg); font: 15px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
main { max-width: 980px; margin: 0 auto; padding: 24px 16px 64px; }
h1 { font-size: 1.35rem; margin: 0 0 4px; }
h2 { font-size: 1.05rem; margin: 0; }
a { color: var(--accent); }
.muted { color: var(--muted); }
.small { font-size: 0.85rem; }
.note { margin: 0 0 20px; }
.table-wrap { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; background: var(--panel); border: 1px solid var(--rule); border-radius: 8px; }
th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--rule); vertical-align: top; }
th { font-size: 0.8rem; font-weight: 600; color: var(--muted); }
td.num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.turn { background: var(--panel); border: 1px solid var(--rule); border-radius: 10px; padding: 14px 16px; margin: 0 0 16px; }
.turn header { display: flex; flex-wrap: wrap; gap: 4px 12px; align-items: baseline; margin: 0 0 10px; }
.bubble { white-space: pre-wrap; overflow-wrap: anywhere; margin: 6px 0 12px; padding: 8px 12px; border-radius: 8px; background: var(--code); }
.who { font-size: 0.8rem; font-weight: 600; color: var(--muted); margin: 0; }
details { border-top: 1px solid var(--rule); padding: 6px 0; }
summary { cursor: pointer; }
pre { margin: 6px 0; padding: 8px 10px; background: var(--code); border-radius: 6px; overflow-x: auto; font-size: 0.8rem; white-space: pre-wrap; overflow-wrap: anywhere; }
code { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; }
.error { color: var(--bad); }
`;

function page(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${STYLE}</style>
</head>
<body><main>${body}</main></body>
</html>`;
}

const who = (value: { id?: string; name?: string } | null | undefined) => (value ? [value.name, value.id && value.id !== value.name ? `(${value.id})` : ""].filter(Boolean).join(" ") : "—");

const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("en", { dateStyle: "short", timeStyle: "medium" });
};

const money = (cost: number | null | undefined) => (typeof cost === "number" ? `$${cost.toFixed(cost < 0.01 ? 5 : 4)}` : "—");

const tokens = (n: number | null | undefined) => (typeof n === "number" ? n.toLocaleString("en") : "—");

const short = (text: string, max = 90) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

const json = (value: unknown) => `<pre><code>${escapeHtml(JSON.stringify(value, null, 2))}</code></pre>`;

const DEV_NOTE = `<p class="note muted small">Development mode (<code>RIGOBOT_DEV_TRANSCRIPTS=1</code>). The conversations are Rigobot's and live in its own store (<code>data/rigobot/transcripts/</code>), never in LearnPack.</p>`;

/** `base`: where the list is served (e.g. /rigobot/dev/transcripts); links are absolute from it. */
export function transcriptListPage(conversations: ConversationSummary[], base: string): string {
  const rows = conversations
    .map(
      (c) => `<tr>
<td><a href="${escapeHtml(`${base}/${encodeURIComponent(c.id)}`)}">${escapeHtml(when(c.lastAt))}</a></td>
<td>${escapeHtml(who(c.learner))}</td>
<td>${escapeHtml(who(c.tenant))}</td>
<td><code>${escapeHtml(c.unit ?? "—")}</code></td>
<td class="num">${c.turns}</td>
<td>${escapeHtml(short(c.lastMessage))}${c.errors ? ` <span class="error small">(${c.errors} error${c.errors === 1 ? "" : "s"})</span>` : ""}</td>
<td class="num">${tokens(c.totalTokens)}</td>
<td class="num">${money(c.cost)}</td>
</tr>`,
    )
    .join("\n");
  const body = conversations.length
    ? `<div class="table-wrap"><table>
<thead><tr><th>Last message</th><th>Learner</th><th>Tenant</th><th>Unit</th><th>Turns</th><th>Message</th><th>Tokens</th><th>Cost</th></tr></thead>
<tbody>
${rows}
</tbody></table></div>`
    : `<p class="muted">No conversations yet. Write to Rigo from a lesson.</p>`;
  return page("Rigobot · transcripts", `<h1>Rigobot transcripts</h1>${DEV_NOTE}${body}`);
}

export function transcriptPage(id: string, turns: TurnRecord[], base: string): string {
  const first = turns[0];
  const totalTokens = turns.map((t) => t.usage?.totalTokens).filter((n): n is number => typeof n === "number");
  const costs = turns.map((t) => t.cost).filter((c): c is number => typeof c === "number");
  const head = `<p class="small"><a href="${escapeHtml(base)}">← All conversations</a></p>
<h1>Conversation <code>${escapeHtml(id)}</code></h1>
<p class="note muted small">${escapeHtml(who(first?.learner))} · ${escapeHtml(who(first?.tenant))} · unit <code>${escapeHtml(first?.unit ?? "—")}</code> · ${turns.length} turn${turns.length === 1 ? "" : "s"} · ${tokens(totalTokens.length ? totalTokens.reduce((a, b) => a + b, 0) : null)} tokens · ${money(costs.length ? costs.reduce((a, b) => a + b, 0) : null)}</p>`;
  return page(`Rigobot · ${id}`, `${head}${DEV_NOTE}${turns.map(turnHtml).join("\n")}`);
}

function turnHtml(turn: TurnRecord, index: number): string {
  const meta = [
    escapeHtml(when(turn.at)),
    turn.model ? `<code>${escapeHtml(turn.model)}</code>` : "",
    `${tokens(turn.usage?.totalTokens)} tokens${turn.usage ? ` (${tokens(turn.usage.inputTokens)} input, ${tokens(turn.usage.outputTokens)} output)` : ""}`,
    money(turn.cost),
    `${(turn.durationMs / 1000).toFixed(1)} s`,
  ].filter(Boolean);
  const context = turn.context?.length ? `<p class="who">On a card</p>${turn.context.map((c) => `<div class="bubble small">${escapeHtml(c)}</div>`).join("")}` : "";
  const read = turn.read?.length
    ? `<p class="muted small">Read before answering: ${turn.read.map((r) => `<code>${escapeHtml(r.tool)}</code> ${escapeHtml(r.unit)} (${escapeHtml(r.outcome)})`).join(", ")}</p>`
    : "";
  const errors = turn.errors?.length ? `<p class="error small">Errors: ${turn.errors.map((e) => `<code>${escapeHtml(e)}</code>`).join(", ")}</p>` : "";
  return `<section class="turn">
<header><h2>Turn ${index + 1}</h2><span class="muted small">${meta.join(" · ")}</span></header>
${context}
<p class="who">Learner</p><div class="bubble">${escapeHtml(turn.message)}</div>
${read}
<p class="who">Rigobot${turn.persona ? ` · ${escapeHtml(turn.persona.name)}` : ""}</p><div class="bubble">${turn.text ? escapeHtml(turn.text) : '<span class="muted">(no text)</span>'}</div>
${errors}
${turn.steps.map(stepHtml).join("\n")}
</section>`;
}

function stepHtml(step: TranscriptStep): string {
  const calls = step.toolCalls.map((c) => c.name);
  const label = [`Step ${step.step}`, calls.length ? calls.join(", ") : "text", step.finishReason ? `end: ${step.finishReason}` : "", step.usage?.totalTokens !== undefined ? `${tokens(step.usage.totalTokens)} tokens` : "", step.cost !== undefined ? money(step.cost) : ""]
    .filter(Boolean)
    .map(escapeHtml)
    .join(" · ");
  const callsHtml = step.toolCalls
    .map(
      (c) => `<details>
<summary><code>${escapeHtml(c.name)}</code>${c.outcome ? ` <span class="muted small">${escapeHtml(c.outcome)}</span>` : ""}${c.error ? ` <span class="error small">${escapeHtml(c.error)}</span>` : ""}</summary>
<p class="who">Input</p>${json(c.input)}
<p class="who">Result</p>${json(c.result ?? null)}
</details>`,
    )
    .join("\n");
  const text = step.text ? `<p class="who">Text</p><div class="bubble small">${escapeHtml(step.text)}</div>` : "";
  return `<details>
<summary>${label}</summary>
${text}
${callsHtml}
</details>`;
}

export function notFoundPage(base: string): string {
  return page("Rigobot · not found", `<p class="small"><a href="${escapeHtml(base)}">← All conversations</a></p><h1>There is no transcript with that id</h1><p class="muted">That conversation has no turns yet, or doesn't exist.</p>`);
}
