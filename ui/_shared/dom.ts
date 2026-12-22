// DOM helpers shared by the chat cards and the 4Geeks web. No host (MCP Apps) dependency here.

/** Tiny element helper: h("div", { class: "x" }, child, "text"). */
export function h(tag: string, attrs: Record<string, string | number | boolean | undefined> = {}, ...children: (Node | string | null | undefined | false)[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    el.append(typeof child === "string" ? document.createTextNode(child) : child);
  }
  return el;
}

/** Inline `code` and **bold** in content strings become elements; everything else stays text (no HTML injection). */
export function rich(text: string): DocumentFragment {
  const frag = document.createDocumentFragment();
  text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).forEach((part) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length > 1) frag.append(h("code", {}, part.slice(1, -1)));
    else if (part.startsWith("**") && part.endsWith("**") && part.length > 4) frag.append(h("strong", {}, part.slice(2, -2)));
    else if (part) frag.append(part);
  });
  return frag;
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
