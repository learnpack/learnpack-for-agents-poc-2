// The registry's write path: the only one besides the importers. A proposal is a branch (`proposal/<id>`) built in
// a temporary worktree, so the tree the server reads never changes while it is open. Accepting it merges it into
// main with the activity's next minor and its provenance, validates the result and tags it
// `v/<package>/<activity>/<major>.<minor>`. Commits carry the person's or the agent's
// address, never an importer's: ensure.ts keeps a registry someone committed to.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parse as parseYaml, stringify } from "yaml";
import { ContentWriteError, type ContentPublisher, type ContentSource, type PublishedVersion, type QuizEdit, type StagedChange } from "../domain/content.js";
import { formatIssue } from "./issues.js";
import { RegistryRepo } from "./repo.js";
import type { ActivityFile, CheckFile, CheckKeyFile, PackageFile } from "./schema.js";
import { RegistryContentSource } from "./source.js";
import type { RegistryModel } from "./read.js";
import { validateRegistry } from "./validate.js";
import { provenance } from "./write.js";

const YAML = { lineWidth: 0, aliasDuplicateObjects: false } as const;

export class RegistryPublisher implements ContentPublisher {
  private readonly repo: RegistryRepo;
  /** The registry as the last publish validated it, and the commit it is at: the next source reads it from here. */
  private validated: { model: RegistryModel; rev: string } | null = null;

  constructor(readonly root: string) {
    this.repo = new RegistryRepo(root);
  }

  head(): string {
    return this.repo.rev();
  }

  /**
   * A source over what is published now. Asked for the commit a publish just made, it reuses the registry that
   * publish validated, so accepting validates the registry once; for any other commit, or none named, it
   * reads and validates it again (a model kept from an earlier publish is never served for another tree).
   */
  source(expectedRev?: string): ContentSource {
    const validated = this.validated;
    this.validated = null;
    const reuse = validated && expectedRev !== undefined && validated.rev === expectedRev ? validated : undefined;
    return new RegistryContentSource(this.root, reuse);
  }

  stage(input: { proposal: string; edit: QuizEdit; author: { name: string; email: string }; message: string; date: string }): StagedChange {
    const base = this.repo.rev();
    const branch = `proposal/${input.proposal}`;
    const dir = mkdtempSync(join(tmpdir(), "lp-proposal-"));
    let created = false;
    let staged = false;
    try {
      const worktree = this.repo.addWorktree(dir, branch, base);
      created = true;
      applyEdit(dir, input.edit);
      const result = validateRegistry(dir);
      const errors = result.issues.filter((i) => i.severity === "error");
      if (errors.length) {
        throw new ContentWriteError("invalid_change", `The change doesn't validate: ${errors.map(formatIssue).join("; ")}`, { issues: errors.map(formatIssue) });
      }
      const rev = worktree.commitAll(input.message, input.author, input.date);
      const warnings = [...new Set(result.issues.filter((i) => i.severity === "warning" && i.path.startsWith(activityPath(input.edit))).map((i) => i.code))];
      staged = true;
      return { branch, base_rev: base, rev, warnings };
    } finally {
      // The folder goes even when the worktree was never made; a branch is deleted only if this call made it.
      this.repo.removeWorktree(dir);
      if (created && !staged) this.deleteBranch(branch);
    }
  }

  /**
   * Publishes an accepted proposal as the activity's next minor. Every precondition is checked before main moves
   * (the piece unchanged since the proposal, its branch there, the new tag free); after that, anything that fails
   * puts main, the index and the working tree back where they were, so the server never reads a half-published
   * version. A requirement_change is a major, and the POC publishes minors only.
   */
  publish(input: Parameters<ContentPublisher["publish"]>[0]): PublishedVersion {
    if (input.change_class === "requirement_change") {
      throw new ContentWriteError("major_not_supported", "A requirement_change is a major version: the POC publishes minors only.", { change_class: input.change_class });
    }
    const path = `packages/${input.package}/activities/${input.activity}`;
    const head = this.repo.rev();
    let moved: boolean;
    try {
      moved = head !== input.base_rev && this.repo.changed(input.base_rev, head, path);
    } catch {
      throw new ContentWriteError("stale_proposal", "The proposal's base is no longer in the content repository: propose again on the current version.", { base_rev: input.base_rev, head });
    }
    if (moved) throw new ContentWriteError("stale_proposal", "The piece changed after this proposal was made: propose again on the current version.", { base_rev: input.base_rev, head });

    const activityFile = join(this.root, ...path.split("/"), "activity.yaml");
    const current = (parseYaml(readFileSync(activityFile, "utf-8")) as ActivityFile).version;
    const [major, minor] = current.split(".").map(Number);
    const version = `${major}.${minor + 1}.0`;
    const tag = `v/${input.package}/${input.activity}/${major}.${minor + 1}`;
    const baseTag = `v/${input.package}/${input.activity}/${major}.${minor}`;
    if (this.repo.hasTag(tag)) throw new ContentWriteError("stale_proposal", `${tag} is already published: propose again on the current version.`, { tag, head });

    try {
      this.repo.mergeNoCommit(input.branch);
    } catch {
      this.restore(head, `packages/${input.package}`, []);
      throw new ContentWriteError("stale_proposal", "The proposal no longer merges into the published content: propose again on the current version.", { base_rev: input.base_rev, head });
    }
    const tagged: string[] = [];
    try {
      const activity = parseYaml(readFileSync(activityFile, "utf-8")) as ActivityFile;
      activity.version = version;
      activity.provenance = provenance({ ...activity.provenance, ...input.provenance });
      writeFileSync(activityFile, stringify(activity, YAML));

      const result = validateRegistry(this.root);
      const errors = result.issues.filter((i) => i.severity === "error");
      if (errors.length) throw new ContentWriteError("invalid_change", `The accepted change doesn't validate: ${errors.map(formatIssue).join("; ")}`, { issues: errors.map(formatIssue) });
      // The version it replaces keeps an address too: evidence judged on it can always be read again.
      const tagBase = !this.repo.hasTag(baseTag);
      if (tagBase) {
        this.repo.tag(baseTag, head);
        tagged.push(baseTag);
      }
      const rev = this.repo.commitAll(input.message, input.author, input.date);
      this.repo.tag(tag);
      tagged.push(tag);
      const pkg = parseYaml(readFileSync(join(this.root, "packages", input.package, "package.yaml"), "utf-8")) as PackageFile;
      const warnings = [...new Set(result.issues.filter((i) => i.severity === "warning" && i.path.startsWith(path)).map((i) => i.code))];
      this.validated = { model: result.model, rev };
      return { rev, version, content_ref: `${input.package}@${pkg.version}/${input.activity}@${version}`, tag, previous_rev: head, base_tag: tagBase ? baseTag : null, warnings };
    } catch (err) {
      this.validated = null;
      this.restore(head, `packages/${input.package}`, tagged);
      throw err;
    }
  }

  unpublish(version: PublishedVersion): void {
    this.validated = null;
    if (this.repo.rev() !== version.rev) return; // something else was published on top: never undo it
    this.restore(version.previous_rev, null, [version.tag, ...(version.base_tag ? [version.base_tag] : [])]);
  }

  /** main, the index and the working tree back at `rev`, and the tags just made deleted. */
  private restore(rev: string, path: string | null, tags: string[]): void {
    this.repo.resetHard(rev, path ?? undefined);
    for (const t of tags) {
      try {
        this.repo.deleteTag(t);
      } catch {
        // Never made.
      }
    }
  }

  private deleteBranch(branch: string): void {
    try {
      this.repo.deleteBranch(branch);
    } catch {
      // Never created.
    }
  }
}

function activityPath(edit: QuizEdit): string {
  return `packages/${edit.package}/activities/${edit.activity}`;
}

/**
 * Writes a quiz edit: the questions in their language's file (check.yaml for the package's own language,
 * check.<lang>.yaml for a translation) and the keys in check.key.yaml. A key keeps the package's own right options
 * that still count and puts the rest in `also_accept`.
 */
function applyEdit(root: string, edit: QuizEdit): void {
  const dir = join(root, ...activityPath(edit).split("/"));
  const pkg = parseYaml(readFileSync(join(root, "packages", edit.package, "package.yaml"), "utf-8")) as PackageFile;
  const read = <T>(file: string): T => {
    try {
      return parseYaml(readFileSync(join(dir, file), "utf-8")) as T;
    } catch {
      throw new ContentWriteError("invalid_change", `${edit.package}/${edit.activity} has no ${file}.`, { file });
    }
  };

  if (edit.questions.length) {
    const file = edit.language === pkg.source_language ? "check.yaml" : `check.${edit.language}.yaml`;
    const check = read<CheckFile>(file);
    for (const q of edit.questions) {
      const target = check.quiz.find((x) => x.id === q.id);
      if (!target) throw new ContentWriteError("invalid_change", `Question "${q.id}" is not in ${file}.`, { question: q.id });
      target.prompt = q.prompt;
      target.options = q.options;
    }
    writeFileSync(join(dir, file), stringify(check, YAML));
  }

  if (edit.keys.length) {
    const keys = read<CheckKeyFile>("check.key.yaml");
    for (const k of edit.keys) {
      const key = keys.quiz[k.id];
      if (!key) throw new ContentWriteError("invalid_change", `Question "${k.id}" has no key.`, { question: k.id });
      const accepted = [...new Set(k.accepted)].sort((a, b) => a - b);
      const kept = key.correct.filter((n) => accepted.includes(n));
      key.correct = kept.length ? kept : accepted;
      const also = accepted.filter((n) => !key.correct.includes(n));
      if (also.length) key.also_accept = also;
      else delete key.also_accept;
    }
    writeFileSync(join(dir, "check.key.yaml"), stringify(keys, YAML));
  }
}
