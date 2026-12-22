import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";

export interface CommitAuthor {
  name: string;
  email: string;
}

/**
 * Whether a commit is an importer's: the importers (legacy, 4Geeks) commit as `…@learnpack.invalid`. Any other author
 * is a person or an agent (an accepted version, a proposal), whose work a rebuild would lose. The one owner of this
 * rule: `ensureRegistry` and the demo's pre-flight check both ask it.
 */
export function isImporterEmail(email: string): boolean {
  return email.endsWith("@learnpack.invalid");
}

/**
 * The registry's own git repository, through the git CLI. GIT_DIR, GIT_WORK_TREE and a ceiling directory
 * pin every command to this folder: a half-created registry must never make git walk up and commit into
 * the repository that contains it (data/ lives inside the POC's repo).
 */
export class RegistryRepo {
  readonly root: string;
  private readonly gitDir: string;

  /** `gitDir`: only for a linked worktree, whose repository data lives under the main one's .git/worktrees/. */
  constructor(root: string, gitDir?: string) {
    this.root = resolve(root);
    this.gitDir = gitDir ?? join(this.root, ".git");
  }

  static available(): boolean {
    try {
      execFileSync("git", ["--version"], { stdio: "ignore", windowsHide: true });
      return true;
    } catch {
      return false;
    }
  }

  init(): void {
    this.git(["init", "-q"]);
    this.git(["symbolic-ref", "HEAD", "refs/heads/main"]);
    // Every call here passes it already; kept in the repository too, so a proposal's worktree under a long temp path
    // (and anyone inspecting the registry with their own git) never trips over Windows' 260-character limit.
    this.git(["config", "core.longpaths", "true"]);
    const top = this.git(["rev-parse", "--show-toplevel"]).trim();
    if (realpathSync(top) !== realpathSync(this.root)) throw new Error(`Registry repo resolved to ${top}, not ${this.root}`);
  }

  /** Commits everything in the working tree. A fixed date makes the same input give the same commit. */
  commitAll(message: string, author: CommitAuthor, date: string): string {
    this.git(["add", "-A"]);
    this.git(["commit", "-q", "-m", message], identity(author, date));
    return this.rev();
  }

  /** A tag at `rev` (HEAD when not given). */
  tag(name: string, rev?: string): void {
    this.git(["tag", name, ...(rev ? [rev] : [])]);
  }

  hasTag(name: string): boolean {
    return this.git(["tag", "--list", name]).trim().length > 0;
  }

  deleteTag(name: string): void {
    this.git(["tag", "-d", name]);
  }

  /**
   * Back to `rev`, whatever was left half done (a merge in progress, edits, a commit after it): the index and the
   * working tree match it again, and files nobody tracks under `path` are removed.
   */
  resetHard(rev: string, path?: string): void {
    this.git(["reset", "-q", "--hard", rev]);
    if (path) this.git(["clean", "-q", "-fd", "--", path]);
  }

  /** A new branch at `base`, checked out in its own folder: the working tree the server reads is never touched. */
  addWorktree(dir: string, branch: string, base: string): RegistryRepo {
    this.git(["worktree", "add", "-q", "-b", branch, dir, base]);
    return new RegistryRepo(dir, gitDirOf(dir));
  }

  /** Removes a worktree and its folder, whatever state it was left in. */
  removeWorktree(dir: string): void {
    try {
      this.git(["worktree", "remove", "--force", dir]);
    } catch {
      // Already gone, or half made: the folder and git's record of it are cleaned up below.
    }
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    try {
      this.git(["worktree", "prune"]);
    } catch {
      // Pruning is housekeeping: it never hides what went wrong before it.
    }
  }

  deleteBranch(branch: string): void {
    this.git(["branch", "-D", branch]);
  }

  /** Whether anything under `path` differs between two commits. */
  changed(from: string, to: string, path: string): boolean {
    return this.git(["diff", "--name-only", from, to, "--", path]).trim().length > 0;
  }

  /** Merges a branch into the checked-out one without committing; a conflict throws and leaves nothing behind. */
  mergeNoCommit(branch: string): void {
    try {
      this.git(["merge", "--no-ff", "--no-commit", branch]);
    } catch (err) {
      this.abortMerge();
      throw err;
    }
  }

  abortMerge(): void {
    try {
      this.git(["merge", "--abort"]);
    } catch {
      // Nothing to abort.
    }
  }

  branches(): string[] {
    return this.git(["branch", "--list", "--format=%(refname:short)"]).split("\n").filter(Boolean).sort();
  }

  /** A file as it is at a commit (or branch), or null when it isn't there. */
  show(rev: string, path: string): string | null {
    try {
      return this.git(["show", `${rev}:${path}`]);
    } catch {
      return null;
    }
  }

  /** Commit subjects with their author's email, newest first. */
  log(rev = "HEAD"): { subject: string; email: string }[] {
    return this.git(["log", "--format=%ae%x09%s", rev])
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [email, ...subject] = line.split("\t");
        return { email, subject: subject.join("\t") };
      });
  }

  /** What the working tree and the index have that HEAD doesn't (`git status --porcelain`); empty when clean. */
  status(): string {
    return this.git(["status", "--porcelain"]).trim();
  }

  rev(): string {
    return this.git(["rev-parse", "HEAD"]).trim();
  }

  /** A value from the repository's own config (not the user's), or null when it isn't set. */
  config(key: string): string | null {
    try {
      return this.git(["config", "--local", "--get", key]).trim();
    } catch {
      return null;
    }
  }

  /** Who authored each commit on any branch or tag (an open proposal's too), newest first. */
  authorEmails(): string[] {
    return this.git(["log", "--all", "--format=%ae"]).split("\n").filter(Boolean);
  }

  tags(): string[] {
    return this.git(["tag", "--list"]).split("\n").filter(Boolean).sort();
  }

  /** The commit the working tree was read at, or "uncommitted" when the registry has no history. */
  static revOf(root: string): string {
    if (!existsSync(join(root, ".git")) || !RegistryRepo.available()) return "uncommitted";
    try {
      return new RegistryRepo(root).rev();
    } catch {
      return "uncommitted";
    }
  }

  private git(args: string[], env: Record<string, string> = {}): string {
    return execFileSync("git", ["-c", "core.autocrlf=false", "-c", "core.longpaths=true", ...args], {
      cwd: this.root,
      encoding: "utf-8",
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
      env: {
        ...process.env,
        GIT_DIR: this.gitDir,
        GIT_WORK_TREE: this.root,
        GIT_CEILING_DIRECTORIES: dirname(this.root),
        ...env,
      },
    });
  }
}

function identity(author: CommitAuthor, date: string): Record<string, string> {
  return {
    GIT_AUTHOR_NAME: author.name,
    GIT_AUTHOR_EMAIL: author.email,
    GIT_COMMITTER_NAME: author.name,
    GIT_COMMITTER_EMAIL: author.email,
    GIT_AUTHOR_DATE: date,
    GIT_COMMITTER_DATE: date,
  };
}

/** A linked worktree's `.git` is a file that says where its repository data is. */
function gitDirOf(dir: string): string {
  const pointer = readFileSync(join(dir, ".git"), "utf-8").match(/^gitdir:\s*(.+)$/m)?.[1]?.trim();
  if (!pointer) throw new Error(`${dir} is not a linked worktree`);
  return isAbsolute(pointer) ? pointer : resolve(dir, pointer);
}
