// BreatheCode syllabus JSON: days with lessons, replits (packages) and assignments (projects). A macro syllabus
// composes module syllabi under keys like "9:models-training-rag.v2" whose `days` patch the module's days by
// position: `{}` keeps a day, items are added, `{status: "DELETED"}` removes one.
import { json, type Ctx } from "./context.js";

export interface SyllabusItem {
  type: "lesson" | "replit" | "assignment";
  id?: number;
  slug: string;
  title: string;
  mandatory: boolean;
  slugs: Record<string, string>;
  /** Its title by language, as the syllabus has it. */
  titles: Record<string, string>;
}

export interface SyllabusDay {
  position: number;
  label: Record<string, string>;
  description: Record<string, string>;
  teacher: string | null;
  items: SyllabusItem[];
}

interface RawItem {
  id?: number;
  slug: string;
  title?: string;
  mandatory?: boolean;
  status?: string;
  translations?: Record<string, { slug: string; title?: string } | string>;
}
type RawDay = { position?: number; label?: Record<string, string>; description?: Record<string, string>; teacher_instructions?: string | Record<string, string> } & Partial<
  Record<"lessons" | "replits" | "assignments", RawItem[]>
>;

const TYPES = [
  ["lessons", "lesson"],
  ["replits", "replit"],
  ["assignments", "assignment"],
] as const;

/** A day of a syllabus, with a macro syllabus' patch applied when given. */
export function syllabusDay(ctx: Ctx, file: string, position: number, overlay?: { file: string; module: string }): SyllabusDay {
  const syllabus = json<{ days: RawDay[] }>(ctx.fs, file);
  const day = syllabus.days.find((d) => d.position === position);
  if (!day) throw new Error(`${file}: no day at position ${position}`);
  const items: SyllabusItem[] = [];
  for (const [field, type] of TYPES) for (const raw of day[field] ?? []) items.push(item(type, raw));

  if (overlay) {
    const macro = json<Record<string, { days?: RawDay[] }>>(ctx.fs, overlay.file);
    const patch = macro[overlay.module]?.days?.[position - 1];
    if (!macro[overlay.module]) throw new Error(`${overlay.file}: no module "${overlay.module}"`);
    for (const [field, type] of TYPES) {
      (patch?.[field] ?? []).forEach((raw, i) => {
        const ofType = items.filter((it) => it.type === type);
        if (raw.status === "DELETED") {
          if (ofType[i]) items.splice(items.indexOf(ofType[i]), 1);
        } else if (raw.slug && !items.some((it) => it.slug === raw.slug)) items.push(item(type, raw));
      });
    }
  }

  const ti = day.teacher_instructions;
  const teacher = typeof ti === "string" ? ti : ti ? (ti.es ?? ti.us ?? ti.en ?? null) : null;
  return {
    position,
    label: lang(day.label ?? {}),
    description: lang(day.description ?? {}),
    teacher: teacher?.trim() || null,
    items,
  };
}

function item(type: SyllabusItem["type"], raw: RawItem): SyllabusItem {
  const slugs: Record<string, string> = {};
  const titles: Record<string, string> = raw.title ? { en: raw.title } : {};
  for (const [l, t] of Object.entries(raw.translations ?? {})) {
    const lang = l === "us" ? "en" : l;
    slugs[lang] = typeof t === "string" ? t : t.slug;
    if (typeof t !== "string" && t.title) titles[lang] = t.title;
  }
  return { type, id: raw.id, slug: raw.slug, title: raw.title ?? raw.slug, mandatory: raw.mandatory !== false, slugs, titles };
}

function lang(m: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(m).map(([l, t]) => [l === "us" ? "en" : l, t]));
}
