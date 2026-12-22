// Snapshots the 4Geeks sources the slice needs into imports/4geeks/: it runs the importer's readers over the
// original folders, recording what they read, and copies exactly that (plus the remote images they point at).
// Also writes SNAPSHOT.yaml (where each source came from) and AUDIT.md (what the readers found wrong).
//
//   npm run import:snapshot -- --from <folder with assets/, programs/, learnpack-packages/, sources/>
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml, stringify } from "yaml";
import { auditReport, collect4geeks, type Slice } from "../src/registry/import-4geeks.js";
import { RecordingFS } from "../src/registry/sources/fs.js";
import { sniffImage } from "../src/registry/sources/normalize.js";
import { treeDigest } from "../src/registry/write.js";

const OUT = fileURLToPath(new URL("../imports/4geeks/", import.meta.url));
const KEEP = new Set(["slice.yaml"]);

const fromArg = process.argv.indexOf("--from");
const from = fromArg > 0 ? process.argv[fromArg + 1] : undefined;
if (!from || !existsSync(from)) {
  console.error("usage: npm run import:snapshot -- --from <folder with the 4Geeks sources>");
  process.exit(1);
}

const slice = parseYaml(readFileSync(join(OUT, "slice.yaml"), "utf-8")) as Slice;
const fs = new RecordingFS(from);
const { findings } = collect4geeks(fs, slice);

for (const name of readdirSync(OUT)) if (!KEEP.has(name)) rmSync(join(OUT, name), { recursive: true, force: true, maxRetries: 5 });
const put = (rel: string, data: string | Buffer) => {
  const file = join(OUT, ...rel.split("/"));
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
};
for (const rel of [...fs.files].sort()) put(rel, readFileSync(join(from, ...rel.split("/"))));

// Remote images: downloaded once, named by their URL's hash; the readers find them through remote.yaml.
const remote: Record<string, string> = {};
for (const url of [...fs.urls].sort()) {
  try {
    const res = await fetch(url, { redirect: "follow" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const bytes = Buffer.from(await res.arrayBuffer());
    const ext = sniffImage(bytes);
    if (!ext) throw new Error("not png, jpg, gif or webp");
    const rel = `remote/${createHash("sha256").update(url).digest("hex").slice(0, 16)}.${ext}`;
    put(rel, bytes);
    remote[url] = rel;
  } catch (err) {
    console.warn(`  remote image not downloaded (kept as a link): ${url} (${(err as Error).message})`);
  }
}
if (Object.keys(remote).length) put("remote.yaml", stringify(remote, { lineWidth: 0 }));

// Where each source folder came from: its git remote and commit, when it is a clone.
const roots = new Set([...fs.files].map((f) => f.split("/").slice(0, 2).join("/")).filter((r) => r.includes("/")));
const sources = [...roots].sort().flatMap((path) => {
  const dir = join(from, ...path.split("/"));
  if (!existsSync(join(dir, ".git"))) return [];
  const git = (...args: string[]) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf-8", windowsHide: true }).trim();
  return [{ path, repo: git("remote", "get-url", "origin").replace(/\.git$/, ""), sha: git("rev-parse", "HEAD") }];
});
put("SNAPSHOT.yaml", stringify({ sources, files: fs.files.size, remote_images: Object.keys(remote).length }, { lineWidth: 0 }));
put("AUDIT.md", auditReport(findings));

const bytes = [...fs.files].reduce((n, rel) => n + readFileSync(join(OUT, ...rel.split("/"))).length, 0);
console.log(`snapshot: ${fs.files.size} files (${(bytes / 1e6).toFixed(1)} MB), ${Object.keys(remote).length} remote image(s), ${findings.length} finding(s)`);
console.log(`  digest ${treeDigest(OUT).slice(0, 12)}; review imports/4geeks/AUDIT.md`);
