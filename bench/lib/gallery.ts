// The gallery: curated pairs of runs (bench/gallery.yaml), each with the question it answers and the hypothesis
// written before running. The export's front page; a tab in the live viewer.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { RUN_REF } from "./batches.js";
import { loadYaml, paths } from "./config.js";

export interface GalleryEntry {
  title: string;
  question: string;
  hypothesis: string;
  /** Run refs (<batch>/<scenario>--<variant>--<n>): the left and the right of the comparison. */
  a: string;
  b: string;
}

export interface Gallery {
  entries: GalleryEntry[];
  /** What is wrong in the file, entry by entry (in the viewer's words): those entries are left out, the rest still show. */
  issues: string[];
}

const FIELDS = ["title", "question", "hypothesis", "a", "b"] as const;

/** The file's content, checked. An empty file (or only comments) is an empty gallery, not an error. */
export function parseGallery(raw: unknown): Gallery {
  if (raw === null || raw === undefined) return { entries: [], issues: [] };
  if (!Array.isArray(raw)) return { entries: [], issues: ["gallery.yaml tiene que ser una lista de pares."] };
  const entries: GalleryEntry[] = [];
  const issues: string[] = [];
  raw.forEach((item, i) => {
    const e = (item ?? {}) as Record<string, unknown>;
    const missing = FIELDS.filter((f) => typeof e[f] !== "string" || !(e[f] as string).trim());
    if (missing.length) return issues.push(`Par ${i + 1}: falta ${missing.join(", ")}.`);
    const bad = (["a", "b"] as const).filter((f) => !RUN_REF.test(e[f] as string));
    if (bad.length) return issues.push(`Par ${i + 1}: ${bad.map((f) => `${f} "${e[f]}"`).join(", ")} no es una corrida (tanda/escenario--variante--n).`);
    if (e.a === e.b) return issues.push(`Par ${i + 1}: a y b son la misma corrida.`);
    entries.push(Object.fromEntries(FIELDS.map((f) => [f, (e[f] as string).trim()])) as unknown as GalleryEntry);
  });
  return { entries, issues };
}

export function loadGallery(file = join(paths.benchDir, "gallery.yaml")): Gallery {
  if (!existsSync(file)) return { entries: [], issues: [] };
  try {
    return parseGallery(loadYaml<unknown>(file));
  } catch (err) {
    return { entries: [], issues: [`gallery.yaml: ${err instanceof Error ? err.message : String(err)}`] };
  }
}

/** The runs the gallery shows: what the export keeps by default. */
export function galleryRunIds(gallery: Gallery): Set<string> {
  return new Set(gallery.entries.flatMap((e) => [e.a, e.b]));
}

/** The runs an export keeps: the finished ones, and of those only the gallery's unless `all`. */
export function exportedRuns<R extends { ref: string; meta: { outcome: string | null } }>(runs: R[], gallery: Gallery, all: boolean): R[] {
  const keep = all ? null : galleryRunIds(gallery);
  return runs.filter((r) => r.meta.outcome && (!keep || keep.has(r.ref)));
}
