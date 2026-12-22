// A minimal MCP Apps host for the bench: shows each card in a sandboxed iframe, the way a chat app
// does, and hands everything the card asks for to the Node side (exposed functions from Playwright).
import { AppBridge, PostMessageTransport } from "@modelcontextprotocol/ext-apps/app-bridge";

declare global {
  interface Window {
    mountCard(id: string, html: string, input: Record<string, unknown>, result: Record<string, unknown>): Promise<void>;
    hostCallTool(params: unknown): Promise<Record<string, unknown>>;
    hostMessage(id: string, text: string): Promise<void>;
    hostModelContext(id: string, text: string): Promise<void>;
  }
}

const textOf = (content: unknown): string =>
  Array.isArray(content) ? content.map((c: { type?: string; text?: string }) => (c.type === "text" ? (c.text ?? "") : "")).join("\n") : "";

window.mountCard = async (id, html, input, result) => {
  const slot = document.createElement("div");
  slot.className = "slot";
  slot.id = id;
  const iframe = document.createElement("iframe");
  iframe.setAttribute("sandbox", "allow-scripts");
  iframe.srcdoc = html;
  slot.append(iframe);
  document.getElementById("chat")!.append(slot);

  const bridge = new AppBridge(
    null,
    { name: "learnpack-bench-host", version: "0.1.0" },
    { serverTools: {}, openLinks: {}, logging: {} },
    { hostContext: { theme: "light", platform: "web", displayMode: "inline", locale: "es-UY", containerDimensions: { maxWidth: 720 } } },
  );
  bridge.oncalltool = async (params) => (await window.hostCallTool(params)) as never;
  bridge.onmessage = async ({ content }) => {
    await window.hostMessage(id, textOf(content));
    return {};
  };
  bridge.onupdatemodelcontext = async ({ content }) => {
    await window.hostModelContext(id, textOf(content));
    return {};
  };
  bridge.onsizechange = ({ height }) => {
    if (height) iframe.style.height = `${Math.ceil(height)}px`;
  };

  const initialized = new Promise<void>((resolve) => (bridge.oninitialized = () => resolve()));
  await bridge.connect(new PostMessageTransport(iframe.contentWindow!, iframe.contentWindow!));
  await initialized;
  await bridge.sendToolInput({ arguments: input });
  await bridge.sendToolResult(result as never);
};
