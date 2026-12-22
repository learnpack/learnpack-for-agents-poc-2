// Markdown as the sources write it → markdown as the registry keeps it. Each step removes something that belongs
// elsewhere (metadata, generator data, another platform's call to action) or rewrites something the platform
// resolves itself (images, embedded videos). What it finds is reported, never silently dropped.
import { parse as parseYaml } from "yaml";
import { ASSET_NAME } from "../schema.js";
import type { Ctx } from "./context.js";

export function frontMatter(text: string): { data: Record<string, unknown>; body: string } {
  const m = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return { data: {}, body: text };
  let data: Record<string, unknown> = {};
  try {
    data = (parseYaml(m[1]) as Record<string, unknown>) ?? {};
  } catch {
    // Unparseable front-matter is still front-matter: it goes.
  }
  return { data, body: text.slice(m[0].length) };
}

/** Reading time from the generator's metrics (front-matter), or from the words. */
export function readingMinutes(data: Record<string, unknown>, body: string): number {
  const rt = (data.readingTime ?? data.tiempoDeLectura) as Record<string, number> | undefined;
  const minutes = rt?.minutes ?? rt?.minutos;
  if (typeof minutes === "number" && minutes > 0) return Math.max(1, Math.ceil(minutes));
  return Math.max(1, Math.ceil(body.split(/\s+/).filter(Boolean).length / 200));
}

/** The first `# ` heading, without the step number it often carries; and the text without it. */
export function takeTitle(body: string): { title: string; numbered: boolean; rest: string } {
  const m = body.match(/^[ \t]*#[ \t]+(.+)$/m);
  if (!m) return { title: "", numbered: false, rest: body.trim() };
  const raw = m[1].trim().replace(/^\*\*(.+)\*\*$/, "$1").trim();
  const title = raw.replace(/^`?\d+(\.\d+)*`?\s*[-–.:]?\s+/, "").trim();
  return { title, numbered: title !== raw, rest: (body.slice(0, m.index) + body.slice(m.index! + m[0].length)).replace(/^\s*\n/, "").trim() };
}

/** `<!-- hide --> … <!-- endhide -->`: bylines, badges and language links meant for GitHub, not for learners. */
export function stripHidden(text: string): string {
  return text.replace(/<!--\s*hide\s*-->[\s\S]*?<!--\s*endhide\s*-->\n?/g, "");
}

const RIGO = /^.*\[(Ask Rigo about this topic|Pregunta a Rigo sobre este tema)\]\(https:\/\/4geeks\.com\/ask[^)]*\).*\n?/gm;
/** The marketing line at the end of 4Geeks projects ("This and many other projects are built by students…"). */
const BOOTCAMP_FOOTER = /^(This and many other projects are built by students|Este y muchos otros proyectos son construidos por estudiantes).*\n?/gm;

export function stripPlatformCta(text: string, ctx: Ctx, path: string): string {
  return text
    .replace(RIGO, () => {
      ctx.find("platform_cta_in_content", path, "an \"Ask Rigo\" link");
      return "";
    })
    .replace(BOOTCAMP_FOOTER, () => {
      ctx.find("platform_cta_in_content", path, "the bootcamps' marketing footer");
      return "";
    });
}

/** ```py runable=true → ```py: the flag is another platform's runner. */
export function plainFences(text: string): string {
  return text.replace(/^(\s*```[\w+-]*)[ \t]+run+able=\w+[ \t]*$/gm, "$1");
}

/** YouTube iframes become links; raw HTML isn't rendered by the platform. */
export function iframesToLinks(text: string, ctx: Ctx, path: string): string {
  return text.replace(/<iframe[^>]*\bsrc="([^"]+)"[^>]*>\s*<\/iframe>/gi, (_m, src: string) => {
    ctx.find("iframe_converted", path, src);
    const id = src.match(/youtube(?:-nocookie)?\.com\/embed\/([\w-]+)/)?.[1];
    return `[▶ Video](${id ? `https://www.youtube.com/watch?v=${id}` : src})`;
  });
}

/** Checklist boxes outside a quiz are tasks: plain bullets, so `- [ ]` only ever means a quiz option. */
export function tasksAsBullets(text: string, ctx: Ctx, path: string): string {
  let n = 0;
  const out = text.replace(/^(\s*[-*])\s+\[[ xX]\]\s+/gm, (_m, bullet: string) => {
    n++;
    return `${bullet} `;
  });
  if (n) ctx.find("checkbox_as_task", path, `${n} checklist item(s)`);
  return out;
}

/** The magic bytes of the formats the registry takes. */
export function sniffImage(bytes: Buffer): "png" | "jpg" | "gif" | "webp" | null {
  if (bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return "png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  if (bytes.subarray(0, 3).toString("latin1") === "GIF") return "gif";
  if (bytes.subarray(0, 4).toString("latin1") === "RIFF" && bytes.subarray(8, 12).toString("latin1") === "WEBP") return "webp";
  return null;
}

/** A package's images: each source file once, under a name the registry accepts. */
export class Assets {
  readonly files = new Map<string, Buffer>();
  private bySource = new Map<string, string>();

  used(sourcePath: string): boolean {
    return this.bySource.has(sourcePath);
  }

  /** The asset name for a source file, or null when its format isn't one the registry takes. */
  add(ctx: Ctx, sourcePath: string): string | null {
    const known = this.bySource.get(sourcePath);
    if (known) return known;
    const bytes = ctx.fs.bytes(sourcePath);
    const ext = sniffImage(bytes);
    if (!ext) {
      ctx.find("image_unsupported", sourcePath, "not png, jpg, gif or webp");
      return null;
    }
    const base =
      (sourcePath.split("/").pop() ?? "image")
        .replace(/\.[a-z0-9]+$/i, "")
        .toLowerCase()
        .replace(/[^a-z0-9._-]+/g, "-")
        .replace(/^[^a-z0-9]+/, "") || "image";
    let name = `${base}.${ext}`;
    for (let n = 2; this.files.has(name); n++) name = `${base}-${n}.${ext}`;
    if (!ASSET_NAME.test(name)) throw new Error(`asset name "${name}" from ${sourcePath} doesn't match the format`);
    this.files.set(name, bytes);
    this.bySource.set(sourcePath, name);
    return name;
  }
}

/**
 * Every image in a text, rewritten: local files (and remote ones the snapshot downloaded) become package assets,
 * `![alt](asset:name)`; an alt that is a generator prompt or a path is emptied. `local` maps a src to a source path.
 */
export function rewriteImages(text: string, ctx: Ctx, assets: Assets, path: string, local: (src: string) => string | null): string {
  return text.replace(/!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g, (_whole, rawAlt: string, src: string) => {
    let alt = rawAlt.replace(/\s+/g, " ").trim();
    if (/^(GENERATING|GENERANDO):/i.test(alt)) {
      ctx.find("image_alt_generator_prompt", path, src);
      alt = "";
    } else if (alt && (alt === src || src.endsWith(alt) || /^\/?\.learn\//.test(alt))) {
      ctx.find("image_alt_is_path", path, src);
      alt = "";
    }
    let sourcePath: string | null;
    if (/^https?:\/\//.test(src)) {
      sourcePath = ctx.fs.remote(src);
      ctx.find("image_remote", path, src);
      if (!sourcePath) return `![${alt}](${src})`;
    } else {
      sourcePath = local(src);
      if (!sourcePath || !ctx.fs.exists(sourcePath)) throw new Error(`${path}: image ${src} isn't in the sources`);
    }
    const name = assets.add(ctx, sourcePath);
    return name ? `![${alt}](asset:${name})` : alt ? `*${alt}*` : "";
  });
}

/** Leading/trailing blank lines out, runs of blank lines collapsed. */
export function tidy(text: string): string {
  return text.replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
}
