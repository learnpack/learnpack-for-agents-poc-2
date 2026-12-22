// Line icons for achievements, certificates and the tutor, shared by the chat cards and the 4Geeks
// web. Drawn here (24px grid, 1.75 stroke, round caps, in the style of Lucide) so they look the same
// on every system: emoji change with the OS and carry their own volume and colours. The server keeps
// each achievement's emoji for the agent's text; screens pick the icon by the achievement's slug.
import { h } from "./dom.js";

const PATHS = {
  star: '<path d="M12 2.5l2.9 5.9 6.6 1-4.8 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5-4.8-4.6 6.6-1z"/>',
  trending: '<path d="M22 7l-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
  message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/>',
  repeat: '<path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  compass: '<circle cx="12" cy="12" r="10"/><path d="M16.2 7.8l-2.1 6.3-6.3 2.1 2.1-6.3z"/>',
  box: '<path d="M21 8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.7z"/><path d="M3.3 7L12 12l8.7-5M12 22V12"/>',
  branch: '<path d="M6 3v12"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/>',
  braces: '<path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5a2 2 0 0 0 2 2h1"/><path d="M16 21h1a2 2 0 0 0 2-2v-5a2 2 0 0 1 2-2 2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1"/>',
  commit: '<circle cx="12" cy="12" r="3"/><path d="M3 12h6M15 12h6"/>',
  bulb: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5A5.9 5.9 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6M10 22h4"/>',
  code: '<path d="M16 18l6-6-6-6M8 6l-6 6 6 6"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  award: '<circle cx="12" cy="8" r="6"/><path d="M15.5 12.9L17 22l-5-3-5 3 1.5-9.1"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  sparkle: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 3v4M21 5h-4M5 17v4M7 19H3"/>',
};
export type IconName = keyof typeof PATHS;

/** Which icon each achievement gets. One without its own falls back to the rosette. */
const ACHIEVEMENT: Record<string, IconName> = {
  "quiz-perfecto": "star",
  perseverancia: "trending",
  "con-tus-palabras": "message",
  "volviste-a-repasar": "repeat",
  "buen-aprendiz": "bulb",
  "pensamiento-algoritmico": "compass",
  "guardian-de-datos": "box",
  "control-de-flujo": "branch",
  "primera-funcion": "braces",
  "funciones-python": "braces",
  "javascript-funciones-completo": "braces",
  "primer-commit": "commit",
  "javascript-arrays-completo": "list",
  "python-listas-completo": "list",
  "javascript-principiantes-completo": "code",
  "python-principiantes-completo": "code",
  "fundamentos-completos": "award",
};

/** A line icon in the text colour around it. Decorative: the label next to it says what it is. */
export function lineIcon(name: IconName, size = 20): HTMLElement {
  const span = h("span", { class: "line-icon", "aria-hidden": "true" });
  span.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>`;
  return span;
}

export function achievementIcon(slug: string | undefined, size = 20): HTMLElement {
  return lineIcon((slug && ACHIEVEMENT[slug]) || "award", size);
}
