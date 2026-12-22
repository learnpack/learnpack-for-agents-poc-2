// Builds every ui/<name>/index.html into a single self-contained dist/ui/<name>.html,
// because an MCP App resource must be one HTML document (vite-plugin-singlefile can't do multi-entry).
import { build } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { readdir, rename, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../ui/", import.meta.url));
const outDir = fileURLToPath(new URL("../dist/ui/", import.meta.url));

const views = (await readdir(root, { withFileTypes: true }).catch(() => []))
  .filter((d) => d.isDirectory() && !d.name.startsWith("_"))
  .map((d) => d.name);

for (const view of views) {
  await build({
    root: root + view,
    logLevel: "warn",
    plugins: [viteSingleFile()],
    build: { outDir: outDir + view, emptyOutDir: true },
  });
  await rename(`${outDir}${view}/index.html`, `${outDir}${view}.html`);
  await rm(outDir + view, { recursive: true });
  console.log(`ui: ${view}.html`);
}

// The 4Geeks study UI (web/): one self-contained page too, served by src/server.ts at /.
const web = fileURLToPath(new URL("../web/", import.meta.url));
await build({ root: web, logLevel: "warn", plugins: [viteSingleFile()], build: { outDir: outDir + "../web", emptyOutDir: true } });
await rename(`${outDir}../web/index.html`, `${outDir}../web.html`);
await rm(`${outDir}../web`, { recursive: true });
console.log("web: web.html");
