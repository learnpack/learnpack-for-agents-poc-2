// AI Engineering's planning CSV: per day, a "Skill:" row (what the day is for) followed by content rows with the
// pedagogy columns (How to think, Best practices, Patterns, Anti pattern, Limitaciones). Week and Day number the
// rows; "### NAME ###" rows open a module.
import type { Ctx } from "./context.js";

export interface PlanningDay {
  week: string;
  day: number;
  skill: string;
  pedagogy: { how_to_think: string[]; best_practices: string[]; patterns: string[]; anti_patterns: string[]; limitations: string[] };
}

const SKILL = /^\s*Skills?(?:\s+x)?\s*:\s*/i;

export function planningDays(ctx: Ctx, file: string): Map<number, PlanningDay> {
  const rows = parseCsv(ctx.fs.read(file));
  const days = new Map<number, PlanningDay>();
  let current: PlanningDay | null = null;
  for (const [week = "", dayCell = "", content = "", how = "", best = "", patterns = "", anti = "", limits = ""] of rows.slice(1)) {
    const text = content.trim();
    if (/^###.*###$/.test(text) || text.startsWith("---")) {
      current = null;
      continue;
    }
    const day = Number(dayCell);
    if (week.trim() && Number.isInteger(day) && day > 0 && SKILL.test(text)) {
      const label = text.match(SKILL)![0].trim();
      if (!/^Skill:$/i.test(label)) ctx.find("csv_skill_label", file, `day ${day}: "${label}"`);
      current = {
        week: week.trim(),
        day,
        skill: text.replace(SKILL, "").trim(),
        pedagogy: { how_to_think: [], best_practices: [], patterns: [], anti_patterns: [], limitations: [] },
      };
      days.set(day, current);
      continue;
    }
    if (!current || week.trim()) continue; // milestones (HITO) and other numbered rows close nothing but add nothing
    const add = (list: string[], cell: string) => cell.trim() && list.push(cell.trim());
    add(current.pedagogy.how_to_think, how);
    add(current.pedagogy.best_practices, best);
    add(current.pedagogy.patterns, patterns);
    add(current.pedagogy.anti_patterns, anti);
    add(current.pedagogy.limitations, limits);
  }
  return days;
}

/** RFC 4180: quoted cells may hold commas, quotes ("") and line breaks. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (c !== "\r") cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}
