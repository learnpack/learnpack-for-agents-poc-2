// The tutor inside the lesson: a chat with the tutor the learner's institution embeds (Rigobot). An institution may
// offer a staff of tutors (Rigo, Sophia and Max in 4Geeks): the learner picks one and may switch between turns.
// Rigobot is an external system: the web only gives it the learner's session (an AgentGrant, from LearnPack's API)
// and talks to it at /rigobot. Its cards show inline, hosted here as MCP Apps. The conversation is Rigobot's: it
// lives in this page, never in LearnPack. The learner's own agent (Claude) stays one click away.
import { Marked } from "marked";
import { lineIcon } from "../ui/_shared/icons.js";
import { learner, post, type Body } from "./api.js";
import { mountCard, type CardData } from "./cards-host.js";
import { currentSection } from "./reading.js";
import { RIGOBOT_TURN_EVENT, rigobotTurn, type RigobotDone } from "./rigobot-turn.js";
import { caret, h, popover, tutorButton } from "./ui.js";

// What the tutor writes is markdown; raw HTML never reaches the page, nor links other than web or mail ones
// (a `javascript:` link would run on this origin). Images show their text only: no request leaves to a URL the
// model wrote.
const SAFE_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);
const md = new Marked({
  gfm: true,
  renderer: {
    html: () => "",
    link({ href, title, tokens }) {
      const text = this.parser.parseInline(tokens);
      const url = safeUrl(href);
      if (!url) return text;
      return `<a href="${escapeAttr(url)}"${title ? ` title="${escapeAttr(title)}"` : ""} target="_blank" rel="noopener noreferrer">${text}</a>`;
    },
    image: ({ text }) => escapeAttr(text),
  },
});

function safeUrl(href: string): string | null {
  try {
    const url = new URL(href, location.href);
    return SAFE_PROTOCOLS.has(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

type Part = { kind: "text"; text: string } | { kind: "card"; card: CardData };

/** One tutor of the institution's staff, as Rigobot lists it (a TutorPersona: Rigobot's, not LearnPack's). */
interface Persona {
  id: string;
  name: string;
  /** Its slogan; none when it is the institution's only tutor. */
  tagline?: string;
  greeting: string;
}

interface Entry {
  /** "switch": the learner changed tutor here; the conversation goes on with the new one. */
  role: "user" | "assistant" | "switch";
  parts: Part[];
  /** The tutor that wrote this answer, or the one switched to: each message shows who wrote it. */
  by?: Persona;
  /** What the tutor is doing while it answers, for the learner (never tool names). */
  working?: string;
  error?: string;
}

interface Chat {
  program: string;
  unit: string;
  /** This conversation's id, Rigobot's to file it under (its dev transcript, say). */
  conversation: string;
  session?: string;
  /** The tutor answering now, of the institution's staff. */
  tutor?: Persona & { institution: string; tenant?: string };
  /** The institution's staff in Rigobot: more than one, and the learner may pick. */
  staff: Persona[];
  /** Who said hello: the tutor at the first message (until then, whoever is picked). */
  greeter?: Persona;
  /** Whether Rigobot has a model to talk with; undefined until it says. */
  configured?: boolean;
  /** Rigobot keeps a dev transcript of its conversations (RIGOBOT_DEV_TRANSCRIPTS=1): the chat links to it. */
  devTranscripts?: boolean;
  failed?: string;
  entries: Entry[];
  /** What the learner did in a card since their last message, for the tutor's next turn. */
  context: string[];
  /** What the conversation cost so far, as Rigobot reported it turn by turn; null until a turn reports a cost. */
  spentUsd: number | null;
  busy: boolean;
  ready: Promise<void>;
  /** The panel showing this chat now: a redraw of the lesson makes a new one. */
  view?: View;
}

interface View {
  root: HTMLElement;
  log: HTMLElement;
  nodes: Map<Entry, HTMLElement>;
  refresh: () => void;
}

/** One conversation per lesson, kept while the page lives: a redraw of the lesson shows the same one. */
const chats = new Map<string, Chat>();

function chatFor(program: string, unit: string): Chat {
  const key = `${learner()}|${program}|${unit}`;
  let chat = chats.get(key);
  if (!chat) {
    const created: Chat = { program, unit, conversation: newConversationId(), staff: [], entries: [], context: [], spentUsd: null, busy: false, ready: Promise.resolve() };
    created.ready = connect(created);
    chats.set(key, created);
    chat = created;
  }
  return chat;
}

function newConversationId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** The learner lets the tutor act for them on this lesson (LearnPack gives the grant), and the tutor says who it is. */
async function connect(chat: Chat): Promise<void> {
  try {
    const grant = (await post("/agent-grants", { program: chat.program, unit: chat.unit })) as Body;
    chat.session = grant.session as string;
    const res = await fetch(`/rigobot/status?session=${encodeURIComponent(chat.session)}`);
    const status = (await res.json()) as Body;
    if (!res.ok) throw new Error(status.message ?? `Error ${res.status}`);
    chat.configured = status.configured === true;
    chat.devTranscripts = status.devTranscripts === true;
    chat.staff = Array.isArray(status.staff) ? (status.staff as Persona[]) : [];
    const tutor = status.tutor as Body | null;
    if (tutor) {
      const institution = { institution: String(tutor.institution ?? ""), tenant: tutor.tenant as string | undefined };
      // The tutor this learner last picked at this institution, if it is still on its staff; else Rigobot's default.
      const picked = chat.staff.find((p) => p.id === pickedTutor(institution.tenant));
      const given = chat.staff.find((p) => p.id === tutor.persona) ?? { id: String(tutor.persona), name: String(tutor.name), greeting: String(tutor.greeting ?? "") };
      chat.tutor = { ...(picked ?? given), ...institution };
    }
  } catch {
    chat.failed = "We couldn't connect to your tutor. Reload the page to try again.";
  }
  chat.view?.refresh();
}

/**
 * The learner's pick, kept in this browser by learner and institution: a new conversation starts with it, and two
 * tabs with two learners don't mix. In the POC Rigobot keeps nothing of its own (see notes: a-modelar, tema 3).
 */
const pickKey = (tenant: string) => `learnpack.tutor.${learner()}.${tenant}`;

function pickedTutor(tenant: string | undefined): string | null {
  if (!tenant) return null;
  try {
    return localStorage.getItem(pickKey(tenant));
  } catch {
    return null;
  }
}

function keepPick(tenant: string | undefined, persona: string): void {
  if (!tenant) return;
  try {
    localStorage.setItem(pickKey(tenant), persona);
  } catch {
    /* the pick lasts for this conversation only */
  }
}

/** The learner switches tutor, between turns: the conversation goes on with the new one. */
function switchTutor(chat: Chat, id: string): void {
  const next = chat.staff.find((p) => p.id === id);
  if (chat.busy || !chat.tutor || !next || next.id === chat.tutor.id) return;
  chat.tutor = { ...next, institution: chat.tutor.institution, tenant: chat.tutor.tenant };
  // Two switches in a row are one: the conversation goes on with the last one picked.
  const last = chat.entries.at(-1);
  if (last?.role === "switch") last.by = next;
  else if (last) chat.entries.push({ role: "switch", parts: [], by: next });
  keepPick(chat.tutor.tenant, next.id);
  chat.view?.refresh();
}

/** The name the tutor goes by here, once known (the panel's title). */
export function tutorNameFor(program: string, unit: string): string | undefined {
  return chats.get(`${learner()}|${program}|${unit}`)?.tutor?.name;
}

export interface TutorChatOptions {
  program: string;
  unit: string;
  /** Show "Write the code for me" (the unit has code to write). */
  codeAsk: boolean;
  /** What an AI may do here, from the institution (the line under the title). */
  policy: HTMLElement | null;
}

export function tutorChat(opts: TutorChatOptions): HTMLElement {
  const chat = chatFor(opts.program, opts.unit);
  const log = h("ol", { class: "chat-log", "aria-live": "polite", "aria-label": "Conversation with your tutor" });
  const notice = h("p", { class: "chat-notice small muted" });

  const input = h("textarea", { class: "chat-input", rows: 2, placeholder: "Type your question…", "aria-label": "Message for your tutor" }) as HTMLTextAreaElement;
  const sendButton = h("button", { class: "chat-send", type: "submit", "aria-label": "Send" }, sendIcon()) as HTMLButtonElement;
  const composer = h("form", { class: "chat-composer" }, input, sendButton) as HTMLFormElement;
  composer.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || chat.busy) return;
    input.value = "";
    void send(chat, text);
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      composer.requestSubmit();
    }
  });

  const ask = (label: string | Node, message: () => string) => {
    const b = h("button", { class: "chip-ask", type: "button" }, label) as HTMLButtonElement;
    b.addEventListener("click", () => void send(chat, message()));
    return b;
  };
  const asks = h(
    "div",
    { class: "chat-asks", role: "group", "aria-label": "Suggestions" },
    ask(h("span", {}, "Explain this section", h("span", { class: "ask-section" })), () => {
      const section = currentSection();
      return section ? `Explain the section «${section.title}» to me.` : "Explain this lesson to me.";
    }),
    opts.codeAsk ? ask("Write the code for me", () => "Write the code for this exercise for me.") : null,
    ask("Ask me review questions", () => "Ask me questions to review this lesson."),
  );

  // Dev only: Rigobot's transcript of this conversation (its own page, not LearnPack's).
  const transcript = h(
    "a",
    { class: "chat-transcript small", href: `/rigobot/dev/transcripts/${encodeURIComponent(chat.conversation)}`, target: "_blank", rel: "noopener noreferrer" },
    "See transcript",
  );
  const own = h(
    "div",
    { class: "chat-own small" },
    h("span", { class: "muted" }, "Prefer your own assistant?"),
    tutorButton("Open in Claude", { program: opts.program, unit: opts.unit }, "secondary"),
    transcript,
  );

  const root = h("div", { class: "tutor-chat" }, opts.policy ?? h("span"), log, h("div", { class: "chat-foot" }, notice, asks, composer, own));
  const view: View = {
    root,
    log,
    nodes: new Map(),
    refresh: () => {
      const name = chat.tutor?.name;
      if (name) root.closest(".lesson")?.querySelectorAll(".tutor-name").forEach((n) => (n.textContent = name));
      drawPicker(chat, root.closest(".lesson")?.querySelector<HTMLElement>(".tutor-top h2") ?? null);
      const off = chat.configured === false;
      notice.textContent = chat.failed ?? (off ? `${name ?? "Your tutor"} isn't configured. Meanwhile, you can study this lesson with your own assistant.` : chat.configured === undefined ? "Connecting to your tutor…" : "");
      notice.hidden = !notice.textContent;
      const usable = chat.configured === true && !chat.failed;
      asks.hidden = !usable;
      composer.hidden = !usable;
      transcript.hidden = !(chat.devTranscripts && chat.entries.length > 0);
      input.placeholder = name ? `Write to ${name}…` : "Type your question…";
      for (const b of asks.querySelectorAll("button")) (b as HTMLButtonElement).disabled = chat.busy;
      sendButton.disabled = chat.busy;
      if (chat.busy) root.dataset.busy = "1";
      else delete root.dataset.busy;
      drawLog(chat, view);
    },
  };
  chat.view = view;
  view.refresh();
  return root;
}

/**
 * With a staff of more than one, the panel's title is the tutor picker: each tutor with its name and its slogan. Built once per title (a redraw of the lesson makes a new one); kept current on every refresh.
 */
function drawPicker(chat: Chat, title: HTMLElement | null): void {
  if (!title || !chat.tutor || chat.staff.length < 2) return;
  let button = title.querySelector<HTMLButtonElement>(".tutor-pick");
  if (!button) {
    button = h("button", { class: "tutor-pick", type: "button" }) as HTMLButtonElement;
    const menu = () =>
      h(
        "div",
        { class: "who-menu tutor-menu" },
        h("p", { class: "pop-label small muted" }, "Choose your tutor"),
        ...chat.staff.map((p) => {
          const pick = h(
            "button",
            { class: "tutor-option", type: "button", "aria-current": p.id === chat.tutor?.id ? "true" : undefined },
            h("span", { class: "who-text" }, h("strong", {}, p.name), p.tagline ? slogan(p.tagline) : null),
            h("span", { class: "tutor-check", "aria-hidden": "true" }, p.id === chat.tutor?.id ? "✓" : ""),
          );
          pick.addEventListener("click", () => switchTutor(chat, p.id));
          return pick;
        }),
        h("p", { class: "tutor-menu-note small muted" }, "The style changes, not the rules: they all follow your institution's."),
      );
    // The title keeps the AI tag; the name and its sparkle go into the picker.
    title.replaceChildren(popover(button, menu), ...title.querySelectorAll(".ai-tag"));
  }
  const tutor = chat.tutor;
  if (button.dataset.persona !== tutor.id) {
    button.dataset.persona = tutor.id;
    button.replaceChildren(lineIcon("sparkle", 18), h("span", { class: "tutor-name" }, tutor.name), caret());
    button.setAttribute("aria-label", `Your tutor: ${tutor.name}. Switch tutor`);
  }
  // A switch happens between turns, never during one.
  button.disabled = chat.busy;
}

/** A tutor's slogan, said as its own words. */
function slogan(text: string): HTMLElement {
  return h("q", { class: "tutor-slogan" }, text);
}

/** The conversation, entry by entry: only what changed is redrawn, so a card already showing keeps running. */
function drawLog(chat: Chat, view: View): void {
  const stick = view.log.scrollHeight - view.log.scrollTop - view.log.clientHeight < 80;
  // Hello is said by whoever is picked until the first message; then by the one who was.
  const greeter = chat.greeter ?? chat.tutor;
  const hello = view.log.querySelector<HTMLElement>(".msg.hello");
  if (greeter && hello?.dataset.persona !== greeter.id) {
    const node = h(
      "li",
      { class: "msg tutor hello", "data-persona": greeter.id },
      speaker(greeter),
      // Rigobot's own words for this tutor; the AI tag next to the name already says it is an AI.
      h("div", { class: "chat-prose" }, h("p", {}, greeter.greeting || `Hi, I'm ${greeter.name}. How can I help you with this lesson?`)),
    );
    if (hello) hello.replaceWith(node);
    else view.log.prepend(node);
  }
  for (const entry of chat.entries) {
    let node = view.nodes.get(entry);
    if (!node) {
      node =
        entry.role === "switch"
          ? h("li", { class: "chat-switch small", role: "status" })
          : h("li", { class: `msg ${entry.role === "user" ? "user" : "tutor"}` }, entry.role === "assistant" ? speaker(entry.by) : null);
      view.nodes.set(entry, node);
      view.log.append(node);
    }
    if (entry.role === "switch") drawSwitch(entry, node);
    else drawEntry(chat, entry, node);
  }
  if (stick) view.log.scrollTop = view.log.scrollHeight;
}

/** Where the learner changed tutor: who goes on from here. */
function drawSwitch(entry: Entry, node: HTMLElement): void {
  const by = entry.by;
  if (!by || node.dataset.persona === by.id) return;
  node.dataset.persona = by.id;
  node.replaceChildren(h("span", {}, "Now with you: ", h("strong", {}, by.name), by.tagline ? " · " : "", by.tagline ? slogan(by.tagline) : ""));
}

function speaker(by: Persona | undefined): HTMLElement {
  return h("p", { class: "speaker small" }, lineIcon("sparkle", 14), h("span", {}, by?.name ?? "Your tutor"), h("span", { class: "ai-tag", title: "Artificial intelligence" }, "AI"));
}

/** One entry's parts in order (text and cards), then what the tutor is doing or what went wrong. */
function drawEntry(chat: Chat, entry: Entry, node: HTMLElement): void {
  const parts = [...node.querySelectorAll<HTMLElement>(":scope > [data-part]")];
  entry.parts.forEach((part, i) => {
    let el = parts[i];
    if (part.kind === "text") {
      if (!el) {
        el = h("div", { class: entry.role === "user" ? "bubble" : "chat-prose", "data-part": "text" });
        node.append(el);
      }
      if (el.dataset.text !== part.text) {
        el.dataset.text = part.text;
        if (entry.role === "user") el.textContent = part.text;
        else el.innerHTML = md.parse(part.text, { async: false }) as string;
      }
    } else if (!el) {
      el = h("div", { class: "card-slot", "data-part": "card" });
      node.append(el);
      void showCard(chat, part.card, el);
    }
  });
  node.querySelector(":scope > .working")?.remove();
  node.querySelector(":scope > .chat-error")?.remove();
  if (entry.working) node.append(h("p", { class: "working small muted" }, h("span", { class: "dots", "aria-hidden": "true" }), entry.working));
  if (entry.error) node.append(h("p", { class: "chat-error small" }, entry.error));
}

const cardHtml = new Map<string, Promise<string>>();

async function showCard(chat: Chat, card: CardData, slot: HTMLElement): Promise<void> {
  try {
    if (!cardHtml.has(card.resourceUri)) {
      cardHtml.set(
        card.resourceUri,
        fetch(`/rigobot/resources?uri=${encodeURIComponent(card.resourceUri)}`).then(async (r) => {
          if (!r.ok) throw new Error(`card ${r.status}`);
          return ((await r.json()) as Body).text as string;
        }),
      );
    }
    const html = await cardHtml.get(card.resourceUri)!;
    await mountCard(slot, html, card, {
      callTool: async (name, args) => {
        const res = await fetch("/rigobot/tools/call", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, arguments: args }) });
        return (await res.json()) as Record<string, unknown>;
      },
      message: (text) => {
        if (chat.busy) {
          const input = chat.view?.root.querySelector<HTMLTextAreaElement>(".chat-input");
          if (input) input.value = text;
        } else void send(chat, text);
      },
      modelContext: (text) => chat.context.push(text),
      // A card in the last answer grows once it renders: keep it in view.
      resized: () => {
        const log = slot.closest<HTMLElement>(".chat-log");
        if (log && slot.closest(".msg") === log.lastElementChild) log.scrollTop = log.scrollHeight;
      },
    });
  } catch {
    cardHtml.delete(card.resourceUri);
    slot.replaceChildren(h("p", { class: "small muted" }, "Couldn't show this card."));
  }
}

const ERRORS: Record<string, string> = {
  model_out_of_credit: "Your tutor's AI service ran out of credit. Let your institution know.",
  model_rate_limited: "Many people are asking at once. Try again in a moment.",
  model_unauthorized: "Your tutor can't reach its AI service right now. Let your institution know.",
  "fail:expired_session_token": "Your session with the tutor expired. Reload the page to go on.",
  "fail:invalid_session_token": "Your session with the tutor is no longer valid. Reload the page to go on.",
};

const textOf = (entry: Entry) =>
  entry.parts
    .filter((p): p is Extract<Part, { kind: "text" }> => p.kind === "text")
    .map((p) => p.text)
    .join("\n\n")
    .trim();

/** One message to the tutor: the answer streams in, with its cards where they came. */
async function send(chat: Chat, text: string): Promise<void> {
  await chat.ready;
  if (chat.busy || !chat.session || !chat.configured) return;
  const reply: Entry = { role: "assistant", parts: [], working: "Thinking…", by: chat.tutor };
  chat.greeter ??= chat.tutor;
  chat.entries.push({ role: "user", parts: [{ kind: "text", text }] }, reply);
  // The whole thread, with who wrote each answer: a switch of tutor keeps the conversation.
  const messages = chat.entries
    .filter((e) => e !== reply && e.role !== "switch")
    .map((e) => ({ role: e.role, content: textOf(e), ...(e.role === "assistant" && e.by ? { persona: e.by.id } : {}) }))
    .filter((m) => m.content);
  chat.busy = true;
  chat.view?.refresh();
  const redraw = () => chat.view?.refresh();

  try {
    const res = await fetch("/rigobot/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ session: chat.session, conversation: chat.conversation, unit: chat.unit, persona: chat.tutor?.id, messages, context: chat.context.splice(0) }),
    });
    if (res.status === 503) {
      chat.configured = false;
      throw new Error(`${chat.tutor?.name ?? "Your tutor"} isn't configured.`);
    }
    if (!res.ok || !res.body) throw new Error("I couldn't answer just now. Try again in a moment.");
    for await (const event of serverEvents(res.body)) {
      if (event.type === "tutor") {
        // Rigobot says which tutor answered (the one picked, unless it is no longer on the staff).
        const by = chat.staff.find((p) => p.id === event.persona);
        if (by) reply.by = by;
      } else if (event.type === "text") {
        const last = reply.parts.at(-1);
        if (last?.kind === "text") last.text += event.delta;
        else reply.parts.push({ kind: "text", text: String(event.delta).trimStart() });
        reply.working = undefined;
      } else if (event.type === "tool_call") {
        reply.working = "Checking your course…";
      } else if (event.type === "tool_result") {
        reply.working = "Thinking…";
      } else if (event.type === "card") {
        reply.parts.push({ kind: "card", card: event.card as CardData });
      } else if (event.type === "error") {
        reply.error = ERRORS[event.message] ?? "I couldn't answer just now. Try again in a moment.";
      } else if (event.type === "done") {
        // What the turn used, for "Behind the scenes": from Rigobot's own answer, never through LearnPack.
        const turn = rigobotTurn(event as RigobotDone, chat.spentUsd, { learner: learner(), tutor: reply.by?.name ?? "Rigobot" });
        chat.spentUsd = turn.conversationUsd;
        window.dispatchEvent(new CustomEvent(RIGOBOT_TURN_EVENT, { detail: turn }));
      }
      redraw();
    }
  } catch (err) {
    reply.error = (err as Error).message;
  } finally {
    reply.working = undefined;
    if (!reply.parts.length && !reply.error) reply.error = "I couldn't answer just now. Try again in a moment.";
    chat.busy = false;
    redraw();
  }
}

/** Server-sent events from a fetch body (EventSource can't POST). */
async function* serverEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<Body> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let end: number;
    while ((end = buffer.indexOf("\n\n")) >= 0) {
      const block = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      const data = block
        .split("\n")
        .filter((l) => l.startsWith("data: "))
        .map((l) => l.slice(6))
        .join("\n");
      if (data) yield JSON.parse(data) as Body;
    }
  }
}

function sendIcon(): HTMLElement {
  const span = h("span", { class: "icon", "aria-hidden": "true" });
  span.innerHTML = '<svg viewBox="0 0 20 20" width="18" height="18"><path d="M10 16V4M5 9l5-5 5 5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  return span;
}
