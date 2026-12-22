// Runs every validator over the registry and prints each issue with its suggestion. Exits 1 on errors.
import { DEFAULT_REGISTRY_PATH } from "../src/registry/ensure.js";
import { formatIssue } from "../src/registry/issues.js";
import { validateRegistry } from "../src/registry/validate.js";

const path = process.argv[2] ?? DEFAULT_REGISTRY_PATH;
const { ok, issues, model } = validateRegistry(path);
const shown = process.argv.includes("--all") ? issues : issues.filter((i) => i.code !== "translation_missing");
for (const i of shown) console.log(formatIssue(i));
const errors = issues.filter((i) => i.severity === "error").length;
const activities = [...model.packages.values()].reduce((n, p) => n + p.activities.size, 0);
console.log(
  `\n${path}: ${model.programs.size} program(s), ${model.packages.size} package(s), ${activities} activities — ` +
    `${errors} error(s), ${issues.length - errors} warning(s)` +
    (shown.length < issues.length ? ` (${issues.length - shown.length} translation_missing hidden; --all shows them)` : ""),
);
process.exit(ok ? 0 : 1);
