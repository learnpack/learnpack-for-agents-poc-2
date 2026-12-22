// Arriving from search: what you searched is marked where you landed (the section, or the note), like a
// browser's link to a text fragment. The marks stay until you click or type, and never come back on reload.

/** Mirror of queryTerms in src/domain/search.ts: lower case, no accents, Spanish plurals, prefixes. */
function terms(query: string): string[] {
  const words = fold(query).split(/[^a-z0-9]+/).filter((w) => w.length >= 2);
  return [...new Set(words.map((w) => (w.length <= 4 ? w : w.endsWith("ones") ? w.slice(0, -2) : /[lrnd]es$/.test(w) ? w.slice(0, -2) : w.endsWith("s") ? w.slice(0, -1) : w)))];
}

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Wraps every word that starts with a searched term in <mark class="found">, inside `nodes` only.
 * Matching runs on the accent-free text, mapped back to the original characters.
 */
export function highlightTerms(nodes: Node[], query: string): number {
  const wanted = terms(query);
  if (!wanted.length) return 0;
  const pattern = new RegExp(`\\b(${wanted.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})[a-z0-9]*`, "g");
  let count = 0;
  for (const node of nodes) {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, {
      acceptNode: (t) => (t.parentElement?.closest("mark, script, style, textarea") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    const texts: Text[] = [];
    for (let t = walker.nextNode(); t; t = walker.nextNode()) texts.push(t as Text);
    for (const text of texts) {
      // One folded character per original one (NFD then drop marks keeps the length for Latin text).
      const original = text.data;
      const folded = [...original].map((c) => fold(c) || c).join("");
      if (folded.length !== original.length) continue;
      const ranges = [...folded.matchAll(pattern)].map((m) => [m.index!, m.index! + m[0].length] as const);
      if (!ranges.length) continue;
      const frag = document.createDocumentFragment();
      let at = 0;
      for (const [from, to] of ranges) {
        frag.append(original.slice(at, from));
        const mark = document.createElement("mark");
        mark.className = "found";
        mark.textContent = original.slice(from, to);
        frag.append(mark);
        at = to;
        count++;
      }
      frag.append(original.slice(at));
      text.replaceWith(frag);
    }
  }
  return count;
}

/** The nodes of a section: its heading and everything until the next heading of the same or a higher level. */
export function sectionNodes(heading: HTMLElement): Node[] {
  const level = Number(heading.tagName.slice(1));
  const nodes: Node[] = [heading];
  for (let n = heading.nextElementSibling; n; n = n.nextElementSibling) {
    if (/^H[1-6]$/.test(n.tagName) && Number(n.tagName.slice(1)) <= level) break;
    nodes.push(n);
  }
  return nodes;
}

/** The lesson's intro: everything in the content before its first section heading. */
export function introNodes(prose: Element): Node[] {
  const nodes: Node[] = [];
  for (let n = prose.firstElementChild; n && !/^H[23]$/.test(n.tagName); n = n.nextElementSibling) nodes.push(n);
  return nodes;
}

/** The first click, key or page change fades the marks out. */
export function clearOnInteraction(): void {
  const clear = () => {
    document.removeEventListener("pointerdown", clear, true);
    document.removeEventListener("keydown", clear, true);
    window.removeEventListener("hashchange", clear);
    document.querySelectorAll("mark.found").forEach((m) => {
      m.classList.add("fading");
      window.setTimeout(() => m.replaceWith(document.createTextNode(m.textContent ?? "")), 400);
    });
    document.querySelectorAll(".found-note, .found-heading").forEach((el) => el.classList.remove("found-note", "found-heading"));
  };
  document.addEventListener("pointerdown", clear, true);
  document.addEventListener("keydown", clear, true);
  window.addEventListener("hashchange", clear);
}
