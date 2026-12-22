// Builds the registry from content/ and the 4Geeks slice in imports/4geeks/ (`--force` rebuilds it). Prints what
// the imports couldn't resolve on their own.
import { DEFAULT_REGISTRY_PATH, ensureRegistry } from "../src/registry/ensure.js";

const started = Date.now();
const result = await ensureRegistry(DEFAULT_REGISTRY_PATH, { force: process.argv.includes("--force") });
if (!result.created) {
  console.log(`registry: ${result.path} already exists${result.stale ? " (stale)" : ""}; use --force to rebuild it`);
} else {
  const { skipped, warnings } = result.import!;
  const rev = result.fourgeeks?.rev ?? result.import!.rev;
  console.log(`registry: ${result.path} at ${rev.slice(0, 12)} (${Date.now() - started} ms)`);
  if (skipped.length) console.log(`  ${skipped.length} legacy step(s) no program uses, not imported`);
  const missing = (result.fourgeeks?.warnings ?? warnings).filter((w) => w.code === "translation_missing").length;
  if (missing) console.log(`  ${missing} activity/activities without every language of their package`);
  if (result.fourgeeks) {
    const { packages, programs, findings } = result.fourgeeks;
    console.log(`  4Geeks slice: ${packages.length} package(s), ${programs.length} program(s), ${findings.length} finding(s) in the sources (imports/4geeks/AUDIT.md)`);
  }
}
