// The study web as an MCP Apps host, for the cards its embedded tutor shows: each card in a sandboxed iframe, the
// way a chat app does (ported from the bench's host, bench/host/main.ts). What a card asks for goes to whoever
// embeds it: its tool calls to the tutor that showed it, its messages to the chat.
import { AppBridge, PostMessageTransport } from "@modelcontextprotocol/ext-apps/app-bridge";

/** A card as the tutor sends it: the tool's MCP App, with the call and its result. */
export interface CardData {
  id: string;
  tool: string;
  resourceUri: string;
  input: Record<string, unknown>;
  result: Record<string, unknown>;
}

export interface CardHandlers {
  /** The card calls a server tool (callServerTool). */
  callTool(name: string, args: Record<string, unknown>): Promise<Record<string, unknown>>;
  /** The card sends a message as the learner (sendMessage). */
  message(text: string): void;
  /** The card tells the tutor what happened inside it, for its next turn (updateModelContext). */
  modelContext(text: string): void;
  /** The card changed its height. */
  resized?(): void;
}

const textOf = (content: unknown): string =>
  Array.isArray(content) ? content.map((c: { type?: string; text?: string }) => (c.type === "text" ? (c.text ?? "") : "")).join("\n") : "";

const theme = (): "light" | "dark" => {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === "light" || chosen === "dark") return chosen;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
};

/** Mounts a card in `slot` and plays it the tool input and result. Resolves once the card has them. */
export async function mountCard(slot: HTMLElement, html: string, card: CardData, on: CardHandlers): Promise<void> {
  const iframe = document.createElement("iframe");
  iframe.setAttribute("sandbox", "allow-scripts");
  iframe.setAttribute("title", "Tutor card");
  iframe.srcdoc = html;
  slot.replaceChildren(iframe);

  const context = () => ({
    theme: theme(),
    platform: "web" as const,
    displayMode: "inline" as const,
    locale: document.documentElement.lang || "en",
    containerDimensions: { maxWidth: Math.max(slot.clientWidth, 240) },
    toolInfo: { tool: { name: card.tool, inputSchema: { type: "object" as const } } },
  });
  const bridge = new AppBridge(
    null,
    { name: "learnpack-study-web", version: "0.1.0" },
    { serverTools: {}, openLinks: {}, logging: {}, updateModelContext: { text: {} }, message: { text: {} } },
    { hostContext: context() },
  );
  bridge.oncalltool = async ({ name, arguments: args }) => (await on.callTool(name, args ?? {})) as never;
  bridge.onmessage = async ({ content }) => {
    const text = textOf(content);
    if (text) on.message(text);
    return {};
  };
  bridge.onupdatemodelcontext = async ({ content }) => {
    const text = textOf(content);
    if (text) on.modelContext(text);
    return {};
  };
  bridge.onopenlink = async ({ url }) => {
    if (/^https?:\/\//.test(url)) window.open(url, "_blank", "noopener");
    return {};
  };
  bridge.onsizechange = ({ height }) => {
    if (!height) return;
    iframe.style.height = `${Math.ceil(height)}px`;
    on.resized?.();
  };

  // The learner switches theme: the card follows. A card taken off the page (a redraw) stops listening.
  const scheme = matchMedia("(prefers-color-scheme: dark)");
  const follow = () => {
    if (iframe.isConnected) return bridge.setHostContext(context());
    observer.disconnect();
    scheme.removeEventListener("change", follow);
  };
  const observer = new MutationObserver(follow);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  scheme.addEventListener("change", follow);

  // Listen before the card's script runs: it says hello as soon as it loads.
  const initialized = new Promise<void>((resolve) => (bridge.oninitialized = () => resolve()));
  await bridge.connect(new PostMessageTransport(iframe.contentWindow!, iframe.contentWindow!));
  await initialized;
  await bridge.sendToolInput({ arguments: card.input });
  await bridge.sendToolResult(card.result as never);
}
