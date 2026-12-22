// Evidence check: every quote a judge cites must exist in the message it names. Comparison ignores
// whitespace, markdown emphasis, code marks and quote styles; "…" splits a quote into fragments that
// must appear in order.

export function normalize(text: string): string {
  return String(text)
    .replace(/[*_`]/g, "")
    .replace(/[“”«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function fragments(quote: string): string[] {
  return String(quote)
    .split(/…|\.\.\.|\[\s*…\s*\]/)
    .map(normalize)
    .filter((f) => f.length > 0);
}

export function quoteInText(text: string, quote: string): boolean {
  const parts = fragments(quote);
  if (!parts.length) return false;
  const haystack = normalize(text);
  let from = 0;
  for (const part of parts) {
    const at = haystack.indexOf(part, from);
    if (at === -1) return false;
    from = at + part.length;
  }
  return true;
}
