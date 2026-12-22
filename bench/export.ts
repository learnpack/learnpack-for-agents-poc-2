// A read-only copy of the viewer with all its data inline, to publish (e.g. as a claude.ai Artifact): one page,
// the card screenshots inside it as JPEG data: URIs. By default only the gallery's runs (bench/gallery.yaml), the
// page's front; --all keeps every finished run. Leaves out raw streams, databases and local paths. Fails, with what
// each run weighs, when the page would not fit in an Artifact.
//   npx tsx bench/export.ts [--all] [--out bench/site]
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "playwright-core";
import { findBrowser } from "./lib/browser-host.js";
import { paths } from "./lib/config.js";
import { checkBudget } from "./lib/export-budget.js";
import { exportedRuns } from "./lib/gallery.js";
import { benchIndex, runDetail, type RunDetail } from "./lib/report.js";
import { buildViewer } from "./lib/viewer-build.js";

/** Screenshots are taken at 2x: drawn at 1x, as JPEG, they keep what a reader needs at a fraction of the size. */
const JPEG_QUALITY = 0.75;
const SCALE = 0.5;

const { values } = parseArgs({ options: { out: { type: "string", default: join(paths.benchDir, "site") }, all: { type: "boolean", default: false } } });
const out = resolve(values.out);

const index = benchIndex();
index.runs = exportedRuns(index.runs, index.gallery, values.all);
if (!values.all && !index.runs.length) console.warn("The gallery has no finished runs yet (bench/gallery.yaml): the page will only say so. --all exports every run.");
const runs: Record<string, RunDetail> = {};
for (const r of index.runs) {
  const detail = runDetail(r.ref);
  if (detail) runs[r.ref] = detail;
}
// The batches its runs come from (and, with --all, every batch: probes and naming carry no runs to weigh).
const kept = new Set(index.runs.map((r) => r.batch));
index.batches = values.all ? index.batches : index.batches.filter((b) => kept.has(b.id)).map((b) => ({ ...b, runs: b.runs.filter((ref) => ref in runs) }));

const images = await inlineScreenshots(runs);

// "<" escaped so no string in the data can close the script tag.
const data = JSON.stringify({ index, runs, images }).replace(/</g, "\\u003c");
const page = asArtifactPage(await buildViewer(), `<script>window.__BENCH_STATIC__ = ${data};</script>`);

const perRun = Object.fromEntries(
  Object.entries(runs).map(([id, detail]) => {
    const own = Object.entries(images).filter(([key]) => key.startsWith(`${id}/`));
    return [id, Buffer.byteLength(JSON.stringify(detail)) + own.reduce((n, [key, uri]) => n + key.length + uri.length, 0)];
  }),
);
const budget = checkBudget({ totalBytes: Buffer.byteLength(page), runs: perRun });
if (!budget.ok) {
  console.error(budget.report);
  console.error(values.all ? "Export fewer runs: without --all only the gallery's go." : "Take pairs out of bench/gallery.yaml.");
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "index.html"), page);
console.log(budget.report);
console.log(`site: ${join(out, "index.html")} (${Object.keys(runs).length} runs, ${Object.keys(images).length} card screenshots as JPEG)`);

/**
 * Every screenshot the kept runs show, re-encoded as JPEG in a headless browser (playwright-core, already the card
 * host's): a canvas at 1x on white, `toDataURL`. Keyed `<batch>/<run>/<path>`, as the viewer's cardUrl looks them up. The
 * PNGs on disk stay as they are, for the live viewer.
 */
async function inlineScreenshots(runs: Record<string, RunDetail>): Promise<Record<string, string>> {
  const wanted = Object.entries(runs).flatMap(([id, run]) =>
    run.conversation.flatMap((e) => [...(e.cards ?? []).map((c) => c.screenshot), e.card?.screenshot]).flatMap((p) => (p ? [`${id}/${p}`] : [])),
  );
  const files = [...new Set(wanted)].filter((key) => existsSync(join(paths.runsDir, ...key.split("/"))));
  if (!files.length) return {};
  const browser = await chromium.launch({ executablePath: findBrowser(), headless: true });
  try {
    const tab = await browser.newPage();
    const images: Record<string, string> = {};
    for (const key of files) {
      const png = `data:image/png;base64,${readFileSync(join(paths.runsDir, ...key.split("/"))).toString("base64")}`;
      images[key] = await tab.evaluate(
        async ({ src, scale, quality }) => {
          const img = new Image();
          img.src = src;
          await img.decode();
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
          const ctx = canvas.getContext("2d")!;
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          return canvas.toDataURL("image/jpeg", quality);
        },
        { src: png, scale: SCALE, quality: JPEG_QUALITY },
      );
    }
    return images;
  } finally {
    await browser.close();
  }
}

/**
 * The shape an Artifact page takes: the platform adds doctype, html, head, body and the meta tags, so
 * the file is the title first (it is read from the first 8 KB), then styles and scripts, then the data,
 * then the body's content.
 */
function asArtifactPage(html: string, dataScript: string): string {
  const head = /<head>([\s\S]*?)<\/head>/.exec(html)?.[1] ?? "";
  const body = /<body>([\s\S]*?)<\/body>/.exec(html)?.[1] ?? "";
  const title = /<title>[\s\S]*?<\/title>/.exec(head)?.[0] ?? "<title>Banco del tutor</title>";
  const rest = head.replace(title, "").replace(/<meta[^>]*>\s*/g, "");
  return `${title}\n${rest.trim()}\n${dataScript}\n${body.trim()}\n`;
}
