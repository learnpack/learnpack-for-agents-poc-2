// DOM helpers: elements without innerHTML (model output is never parsed as HTML), and a small
// markdown renderer for the tutor's messages and bench/LOG.md's sections.

type Child = Node | string | null | undefined | false;

export function h(tag: string, attrs: Record<string, string | number | boolean | undefined | ((e: Event) => void)> = {}, ...children: (Child | Child[])[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (typeof v === "function") el.addEventListener(k.replace(/^on/, ""), v);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    el.append(typeof child === "string" ? document.createTextNode(child) : child);
  }
  return el;
}

function inline(text: string): DocumentFragment {
  const frag = document.createDocumentFragment();
  for (const part of text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g)) {
    if (!part) continue;
    if (part.startsWith("`") && part.endsWith("`")) frag.append(h("code", {}, part.slice(1, -1)));
    else if (part.startsWith("**") && part.endsWith("**")) frag.append(h("strong", {}, part.slice(2, -2)));
    else if (part.startsWith("*") && part.endsWith("*") && part.length > 2) frag.append(h("em", {}, part.slice(1, -1)));
    else frag.append(part);
  }
  return frag;
}

/** A markdown table's cells: "| a | b |" → ["a", "b"]. */
function cells(line: string): string[] {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
}

/** Paragraphs, headings, lists, tables, fenced code and inline emphasis: chat messages and the bench's log. */
export function markdown(text: string): HTMLElement {
  const root = h("div", { class: "md" });
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  let list: HTMLElement | null = null;
  let para: string[] = [];
  const flush = () => {
    if (para.length) root.append(h("p", {}, inline(para.join(" "))));
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith("```")) {
      flush();
      list = null;
      const code: string[] = [];
      while (++i < lines.length && !lines[i].startsWith("```")) code.push(lines[i]);
      root.append(h("pre", {}, h("code", {}, code.join("\n"))));
      continue;
    }
    if (/^\s*\|/.test(line)) {
      flush();
      list = null;
      const rows: string[] = [];
      for (; i < lines.length && /^\s*\|/.test(lines[i]); i++) rows.push(lines[i]);
      i--;
      const [head, ...body] = rows.filter((r) => !/^\s*\|[\s:|-]+\|\s*$/.test(r));
      root.append(
        h(
          "div",
          { class: "scroll" },
          h("table", { class: "md-table" }, h("thead", {}, h("tr", {}, ...cells(head).map((c) => h("th", {}, inline(c))))), h("tbody", {}, ...body.map((r) => h("tr", {}, ...cells(r).map((c) => h("td", {}, inline(c))))))),
        ),
      );
      continue;
    }
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    const bullet = /^\s*(?:[-*]|\d+[.)])\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      list = null;
      root.append(h("h4", {}, inline(heading[2])));
    } else if (bullet) {
      flush();
      if (!list) root.append((list = h(/^\s*\d/.test(line) ? "ol" : "ul")));
      list.append(h("li", {}, inline(bullet[1])));
    } else if (!line.trim()) {
      flush();
      list = null;
    } else {
      list = null;
      para.push(line.trim());
    }
  }
  flush();
  return root;
}

/**
 * Marks the first fragment of a judge's quote inside a rendered message: its first words, matched
 * across any whitespace and case. Quotes can span formatting; when the words aren't inside one text
 * node, the finding still shows as a badge on the message.
 */
export function markQuote(root: HTMLElement, quote: string, label: string, tone: string): boolean {
  const words = quote
    .split(/…|\.\.\./)[0]
    .replace(/[*`]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 12);
  if (words.join(" ").length < 6) return false;
  const pattern = new RegExp(words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+"), "i");
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const m = pattern.exec(node.data);
    if (!m) continue;
    const range = document.createRange();
    range.setStart(node, m.index);
    range.setEnd(node, m.index + m[0].length);
    range.surroundContents(h("mark", { class: `q ${tone}`, title: label }));
    return true;
  }
  return false;
}

export function money(n: number): string {
  return `US$${n.toFixed(2)}`;
}

export function duration(ms: number): string {
  const s = Math.round(ms / 1000);
  return s < 90 ? `${s} s` : `${Math.round(s / 60)} min`;
}
