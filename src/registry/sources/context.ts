// What every 4Geeks reader shares: the sources, the findings, and where each source came from.
import { parse as parseYaml } from "yaml";
import type { Finding, FindingCode } from "../audit.js";
import type { SourceFS } from "./fs.js";

export interface SnapshotSource {
  /** Folder in the snapshot, relative to its root. */
  path: string;
  repo: string;
  sha: string;
}

export interface Ctx {
  fs: SourceFS;
  findings: Finding[];
  find(code: FindingCode, path: string, message: string): void;
  /** The repository and commit a source path was snapshotted from (SNAPSHOT.yaml), with the path inside that repo. */
  origin(path: string): { repo: string; path: string; sha: string } | undefined;
}

export function createCtx(fs: SourceFS): Ctx {
  const sources: SnapshotSource[] = fs.exists("SNAPSHOT.yaml") ? ((parseYaml(fs.read("SNAPSHOT.yaml")) as { sources?: SnapshotSource[] }).sources ?? []) : [];
  const findings: Finding[] = [];
  const seen = new Set<string>();
  return {
    fs,
    findings,
    find(code, path, message) {
      const id = `${code}\0${path}\0${message}`;
      if (seen.has(id)) return;
      seen.add(id);
      findings.push({ code, path, message });
    },
    origin(path) {
      const s = sources.find((src) => path === src.path || path.startsWith(`${src.path}/`));
      return s ? { repo: s.repo, path: path.slice(s.path.length).replace(/^\//, ""), sha: s.sha } : undefined;
    },
  };
}

export function json<T = Record<string, unknown>>(fs: SourceFS, rel: string): T {
  return JSON.parse(fs.read(rel)) as T;
}
