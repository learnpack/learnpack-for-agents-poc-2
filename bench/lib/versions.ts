// What a run's meta records about its configuration (meta.versions): the code, the tutor and its conventions, the
// student, and who the learner was, where, under which policy. What the gallery's "qué cambia" line compares.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { LearningCore } from "../../src/core/learning.js";
import type { RunMeta } from "../run.js";
import { paths, type RunConfig } from "./config.js";
import { policyHash, runPolicy, tenantPolicySettings } from "./policy.js";
import { armOf, type RunSetup, type Variant } from "./scenario.js";

/**
 * Read from the run's own core, once its database is ready: the learner's tenant as seeded, and the policy on `unit`
 * (the scenario's) when the run starts. Throws when the learner is not one of the tenant the variant asked for.
 */
export function runVersions(opts: {
  core: LearningCore;
  config: Pick<RunConfig, "claudeVersion" | "student">;
  variant: Variant;
  setup: RunSetup;
  unit: string | null;
  repoCommit?: string;
}): RunMeta["versions"] {
  const { core, config, variant, setup } = opts;
  const tenant = core.learner(setup.learner).tenant_id;
  if (setup.tenant && tenant !== setup.tenant) throw new Error(`${setup.learner} is a learner of ${tenant}, not of ${setup.tenant}.`);
  return {
    repoCommit: opts.repoCommit ?? gitHead(),
    conventions: conventionsLabel(variant),
    claude: config.claudeVersion,
    arm: armOf(variant),
    tutor: variant.tutor,
    student: config.student,
    host: variant.host,
    discoveryPath: variant.discovery_path,
    tenant,
    tenantName: core.tenant(tenant).name,
    program: setup.program,
    learner: setup.learner,
    policy: runPolicy(core, setup, opts.unit),
    policyHash: policyHash(tenantPolicySettings(core, tenant)),
  };
}

/** "bench/variants/conventions-v5.md (3f2a…)": the file the variant names, and a hash of what it said. */
export function conventionsLabel(variant: Pick<Variant, "conventions">): string {
  const content = readFileSync(join(paths.repoRoot, variant.conventions), "utf-8");
  return `${variant.conventions} (${createHash("sha256").update(content).digest("hex").slice(0, 12)})`;
}

export function gitHead(): string {
  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: paths.repoRoot, encoding: "utf-8" }).trim();
  } catch {
    return "unknown";
  }
}
