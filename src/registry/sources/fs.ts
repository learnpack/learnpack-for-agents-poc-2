// How the 4Geeks readers see their sources: paths relative to one root, forward slashes. The snapshot script runs
// the same readers over a recording view of the original folders and copies exactly what they read, so the slice
// in imports/4geeks/ is, by construction, what the importer consumes.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";

export interface SourceFS {
  readonly root: string;
  exists(rel: string): boolean;
  isDir(rel: string): boolean;
  /** Names in a folder, sorted; [] when it doesn't exist. */
  list(rel: string): string[];
  /** Text: UTF-8, without a byte-order mark, with LF line ends. */
  read(rel: string): string;
  bytes(rel: string): Buffer;
  /** A remote image downloaded into the snapshot (`remote.yaml`), as a path under the root; null if it wasn't. */
  remote(url: string): string | null;
}

export class DiskFS implements SourceFS {
  private remotes: Record<string, string> | null = null;

  constructor(readonly root: string) {}

  exists(rel: string): boolean {
    return existsSync(this.full(rel));
  }

  isDir(rel: string): boolean {
    return this.exists(rel) && statSync(this.full(rel)).isDirectory();
  }

  list(rel: string): string[] {
    return this.isDir(rel) ? readdirSync(this.full(rel)).sort() : [];
  }

  read(rel: string): string {
    return this.bytes(rel).toString("utf-8").replace(/^﻿/, "").replace(/\r\n/g, "\n");
  }

  bytes(rel: string): Buffer {
    return readFileSync(this.full(rel));
  }

  remote(url: string): string | null {
    this.remotes ??= this.exists("remote.yaml") ? (parseYaml(this.read("remote.yaml")) as Record<string, string>) : {};
    return this.remotes[url] ?? null;
  }

  protected full(rel: string): string {
    return join(this.root, ...rel.split("/").filter(Boolean));
  }
}

/** Remembers every file read and every remote image asked for: what the snapshot must contain. */
export class RecordingFS extends DiskFS {
  readonly files = new Set<string>();
  readonly urls = new Set<string>();

  override bytes(rel: string): Buffer {
    this.files.add(rel);
    return super.bytes(rel);
  }

  override remote(url: string): string | null {
    this.urls.add(url);
    return null;
  }
}
