import { DatabaseSync } from "node:sqlite";
import { ftsExpression, queryTerms, segments, type SearchDoc, type SearchHit, type SearchIndex } from "../domain/search.js";

/**
 * The search index on SQLite FTS5, in memory: content is rebuilt from files on every start, and notes
 * are reloaded from the database, so nothing here needs to last. Accents and case don't matter; every
 * term is a prefix. Title weighs 8, context 3, body 1.
 */
export class SqliteSearchIndex implements SearchIndex {
  private readonly db = new DatabaseSync(":memory:");

  constructor() {
    this.db.exec(`
      CREATE VIRTUAL TABLE docs USING fts5(
        title, context, body,
        key UNINDEXED, kind UNINDEXED, package UNINDEXED, step UNINDEXED, section UNINDEXED,
        learner UNINDEXED, program UNINDEXED,
        tokenize = 'unicode61 remove_diacritics 2', prefix = '2 3'
      );
    `);
  }

  put(docs: SearchDoc[]): void {
    const del = this.db.prepare("DELETE FROM docs WHERE key = ?");
    const ins = this.db.prepare("INSERT INTO docs (title, context, body, key, kind, package, step, section, learner, program) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
    this.db.exec("BEGIN");
    for (const d of docs) {
      del.run(d.key);
      ins.run(d.title, d.context, d.body, d.key, d.kind, d.package, d.step, d.section, d.learner, d.program);
    }
    this.db.exec("COMMIT");
  }

  drop(key: string): void {
    this.db.prepare("DELETE FROM docs WHERE key = ?").run(key);
  }

  search(query: string, opts: { learner: string; limit: number; kinds?: SearchDoc["kind"][] }): SearchHit[] {
    const terms = queryTerms(query);
    if (!terms.length) return [];
    const kinds = opts.kinds?.length ? opts.kinds : ["content", "note"];
    const run = (mode: "all" | "any") =>
      this.db
        .prepare(
          `SELECT key, kind, package, step, section, learner, program, title,
                  bm25(docs, 8.0, 3.0, 1.0) AS rank,
                  snippet(docs, 2, char(1), char(2), '…', 16) AS snip
           FROM docs
           WHERE docs MATCH ? AND kind IN (${kinds.map(() => "?").join(", ")}) AND (kind = 'content' OR learner = ?)
           ORDER BY rank LIMIT ?`,
        )
        .all(ftsExpression(terms, mode), ...kinds, opts.learner, opts.limit);
    // Every term first; if that finds nothing, any of them.
    let rows = run("all");
    if (!rows.length && terms.length > 1) rows = run("any");
    return rows.map((r) => ({
      key: String(r.key),
      kind: r.kind as SearchDoc["kind"],
      package: (r.package as string | null) ?? null,
      step: (r.step as string | null) ?? null,
      section: (r.section as string | null) ?? null,
      learner: (r.learner as string | null) ?? null,
      program: (r.program as string | null) ?? null,
      title: String(r.title),
      rank: Number(r.rank),
      snippet: segments(String(r.snip ?? "")),
    }));
  }
}
