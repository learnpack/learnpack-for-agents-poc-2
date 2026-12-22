// The validators' issue catalog: every code says what is wrong and how to fix it, so a
// person or an agent can act on a report without reading the validator.

export type Severity = "error" | "warning";

export interface IssueDef {
  severity: Severity;
  title: string;
  suggestion: string;
}

export const ISSUES = {
  schema_invalid: {
    severity: "error",
    title: "A file doesn't match its format",
    suggestion: "Fix the field named in the message; src/registry/schema.ts defines every file's shape.",
  },
  key_folder_mismatch: {
    severity: "error",
    title: "A key doesn't match its folder",
    suggestion: "The folder name is the key and never changes. Put the folder name back in `key`; to show another name, change `title` or `slug`.",
  },
  duplicate_key: {
    severity: "error",
    title: "Two things share a key",
    suggestion: "Keys must be unique where they live (modules and steps in a program, objectives in a package, questions in a check). Give one of them another key.",
  },
  alias_collision: {
    severity: "error",
    title: "An alias points at something else's name",
    suggestion: "An alias keeps an old slug working. It can't be another entity's key or slug; remove it or rename the newer one.",
  },
  ref_unresolved: {
    severity: "error",
    title: "A step points at an activity that doesn't exist",
    suggestion: "Check the `<package>@<version>/<activity>` reference; the package and activity folders must exist.",
  },
  pin_mismatch: {
    severity: "error",
    title: "A step pins a version the package doesn't have",
    suggestion: "Pin the package's current version, or publish the version the program expects.",
  },
  path_unknown_activity: {
    severity: "error",
    title: "A package path lists an activity that doesn't exist",
    suggestion: "Every key in `path` must be a folder in `activities/`.",
  },
  requires_unknown_module: {
    severity: "error",
    title: "A module requires a module that isn't in the program",
    suggestion: "`requires` takes module keys of the same program.",
  },
  server_only_leak: {
    severity: "error",
    title: "A learner-facing file contains an answer",
    suggestion: "Answers, rubrics, solutions and tests go in check.key.yaml or key/ (server only). Remove `- [x]`, `eval=` blocks, solution files and key references from what the learner sees.",
  },
  question_without_key: {
    severity: "error",
    title: "A question has no answer key",
    suggestion: "Add the question id to check.key.yaml (correct options for a quiz, rubric for an open question).",
  },
  key_without_question: {
    severity: "error",
    title: "An answer key points at a question that doesn't exist",
    suggestion: "Remove the entry from check.key.yaml, or restore the question in check.yaml.",
  },
  question_id_missing: {
    severity: "error",
    title: "A question has no id",
    suggestion: "Give it an id (q1, o1…) once and keep it: answers, fixes and grading point at the id, not the position.",
  },
  translation_missing: {
    severity: "warning",
    title: "An activity lacks a language its package offers",
    suggestion: "Add content.<lang>.md (and check.<lang>.yaml if it has questions), or drop the language from the package.",
  },
  translation_stale: {
    severity: "warning",
    title: "A translation was made from an older source",
    suggestion: "Review the translation against the current source, then update its `translated_from` hash.",
  },
  translation_shape_mismatch: {
    severity: "error",
    title: "A translation asks different questions than its source",
    suggestion: "check.<lang>.yaml must have the same question ids and the same number of options as check.yaml.",
  },
  language_code_invalid: {
    severity: "error",
    title: "A language code isn't ISO 639-1",
    suggestion: "Use two-letter codes (en, es). `us` is not a language: use `en`.",
  },
  duplicate_metadata_source: {
    severity: "error",
    title: "Metadata is defined outside its one place",
    suggestion: "Metadata lives in package.yaml and activity.yaml only. Remove front-matter from markdown and legacy files (learn.json, sidebar.json…).",
  },
  unknown_strategy: {
    severity: "error",
    title: "A tutor layer uses a strategy that isn't defined",
    suggestion: "Use a strategy from strategies.yaml or from the program's own `strategies`.",
  },
  provenance_missing: {
    severity: "warning",
    title: "Something doesn't say where it came from",
    suggestion: "Add `provenance` (origin, source or legacy path, who generated and who reviewed it).",
  },
  unknown_activity_kind: {
    severity: "warning",
    title: "An activity has a kind the platform doesn't know",
    suggestion: "It is shown as a lesson. Add the kind to the platform, or use lesson, check, exercise or project.",
  },
  unknown_file: {
    severity: "warning",
    title: "A file the format doesn't define",
    suggestion: "Move it to `files/` if the activity needs it, or remove it.",
  },
  key_collision_renamed: {
    severity: "warning",
    title: "Two legacy steps became the same key; the second one got a suffix",
    suggestion: "Check that the renamed key reads well; it won't change again.",
  },
  asset_missing: {
    severity: "error",
    title: "Markdown points at an image the package doesn't have",
    suggestion: "Add the image to the package's assets/ folder, or fix the name after `asset:`.",
  },
  asset_unused: {
    severity: "warning",
    title: "An image in assets/ isn't used by any activity",
    suggestion: "Remove it, or reference it with ![description](asset:<name>).",
  },
  image_alt_missing: {
    severity: "warning",
    title: "An image has no description",
    suggestion: "Write what the image shows in its alt text (![…](asset:…)) for learners who can't see it. Don't paste the prompt that generated it.",
  },
  exercise_entry_missing: {
    severity: "error",
    title: "An exercise's entry file isn't in files/",
    suggestion: "`exercise.entry` names the file the learner edits; add it to files/ or fix the name.",
  },
  exercise_tests_missing: {
    severity: "error",
    title: "An exercise says it is checked by tests, but the tests aren't there",
    suggestion: "Put the tests in key/tests/ and list them in `exercise.tests`, or set `assessment: none`.",
  },
  solution_in_files: {
    severity: "error",
    title: "A solution is among the learner's files",
    suggestion: "Solutions go in key/solution/, which only the server reads. files/ is what the learner starts from.",
  },
  criteria_marker_missing: {
    severity: "warning",
    title: "A project has criteria but its brief doesn't say where they go",
    suggestion: "Add <!-- criteria --> to content.<lang>.md where the evaluation criteria belong.",
  },
  variant_unresolved: {
    severity: "error",
    title: "A variant points at an option that doesn't exist",
    suggestion: "Each variant `uses` an activity of the `set` package, pinned to its current version.",
  },
  variant_content_missing: {
    severity: "warning",
    title: "A variant has no text of its own in the source language",
    suggestion: "Add variants/<key>/content.<source language>.md.",
  },
} as const satisfies Record<string, IssueDef>;

export type IssueCode = keyof typeof ISSUES;

export interface Issue {
  code: IssueCode;
  severity: Severity;
  /** Registry-relative path of the file (forward slashes). */
  path: string;
  message: string;
}

export function issue(code: IssueCode, path: string, message: string): Issue {
  return { code, severity: ISSUES[code].severity, path, message };
}

/** One line per issue, with the catalog's advice: what `registry:check` and the importer print. */
export function formatIssue(i: Issue): string {
  return `${i.severity === "error" ? "✗" : "!"} [${i.code}] ${i.path}: ${i.message}\n    ${ISSUES[i.code].suggestion}`;
}
