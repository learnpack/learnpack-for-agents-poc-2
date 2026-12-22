// What the 4Geeks importer finds wrong in its sources: every code says what is wrong and how the
// new format prevents it. The importer never stops on these (the sources are what they are); it reports them, and
// imports/4geeks/AUDIT.md keeps the report next to the snapshot.

export interface FindingDef {
  title: string;
  /** What the registry does instead (the guard), or what to fix at the source. */
  guard: string;
}

export const FINDINGS = {
  missing_in_sample: {
    title: "A syllabus item isn't in the sample",
    guard: "Skipped. Add its source to the import sources and snapshot again.",
  },
  link_by_title: {
    title: "A syllabus item is linked to its package only by the package's title",
    guard: "The registry records the BreatheCode asset id and slugs once, in `provenance.external`.",
  },
  slug_truncated: {
    title: "A slug was cut by a length limit",
    guard: "Keys are written once and validated by pattern, never cut.",
  },
  language_in_slug: {
    title: "The language is part of the slug",
    guard: "One activity holds every language (`content.<lang>.md`).",
  },
  slug_folder_mismatch: {
    title: "A package's slug isn't its folder name",
    guard: "The folder name is the key (`key_folder_mismatch`).",
  },
  language_code_us: {
    title: "`us` is used as a language code",
    guard: "Only ISO 639-1 codes (`language_code_invalid`); the importer writes `en`.",
  },
  default_as_data: {
    title: "A scaffold default poses as data (difficulty, a duration without a unit)",
    guard: "Dropped. `minutes` is only written when it can be derived.",
  },
  generator_metadata: {
    title: "The generator's own data travels inside the content",
    guard: "Dropped (front-matter metrics, memory banks, syllabus drafts). Generation data belongs to the Studio.",
  },
  step_number_in_title: {
    title: "A title carries its position (`01.1`, `` `001` ``)",
    guard: "Order lives in the package path; titles are text.",
  },
  platform_cta_in_content: {
    title: "A call to action of another platform is part of the content",
    guard: "Removed. The platform offers its own tutor next to the content.",
  },
  image_alt_generator_prompt: {
    title: "An image's alt text is the prompt that generated it",
    guard: "Written with an empty alt (`image_alt_missing`); a person describes it.",
  },
  image_alt_is_path: {
    title: "An image's alt text is its file path",
    guard: "Written with an empty alt (`image_alt_missing`).",
  },
  image_remote: {
    title: "An image is hot-linked from another site",
    guard: "Downloaded into the package's assets when the snapshot could fetch it; otherwise kept as a link.",
  },
  image_unsupported: {
    title: "An image format the registry doesn't take",
    guard: "Replaced by its description. Assets are png, jpg, gif or webp.",
  },
  asset_unused_in_source: {
    title: "An image ships with the package but no step shows it",
    guard: "Not imported (`asset_unused`).",
  },
  solution_visible: {
    title: "A solution sits next to the starter file, listed as visible",
    guard: "Moved to `key/solution/`, server only (`solution_in_files`).",
  },
  exercise_without_tests: {
    title: "A code exercise has no tests: today an AI (Rigobot) judges it against its instructions",
    guard:
      "Imported with `exercise.assessment: none`: the POC doesn't grade it yet. An AI review against the instructions (with the solution as a server-only reference) and real runs come with AI activities.",
  },
  exercise_in_external_tool: {
    title: "An exercise happens in another tool and leaves no file to check",
    guard: "Imported with `assessment: none` and no runtime.",
  },
  quiz_without_answer: {
    title: "A quiz question has no marked answer",
    guard: "Not imported as a question (`question_without_key`).",
  },
  translation_missing: {
    title: "A step has no translation",
    guard: "Imported in its source language (`translation_missing`).",
  },
  translation_answer_mismatch: {
    title: "A translation asks something else, or marks another answer",
    guard: "The translated questions are dropped; the source questions stand (`translation_shape_mismatch`).",
  },
  translation_file_renamed: {
    title: "A translation lives under another name than its source",
    guard: "One activity folder holds every language.",
  },
  checkbox_as_task: {
    title: "Checklist boxes mark tasks, with the same syntax as quiz answers",
    guard: "Tasks become plain bullets; `- [ ]` only exists in quizzes.",
  },
  context_link_to_folder: {
    title: "A project links to a folder of contexts and the learner picks their file",
    guard: "The project declares its variants; the platform shows the learner's.",
  },
  csv_skill_label: {
    title: "A planning row is labelled differently (`Skills:`, `Skill x:`)",
    guard: "The importer reads `Skill`, `Skills` and `Skill x`; the CSV's own parser drops these rows.",
  },
  iframe_converted: {
    title: "A video is embedded with raw HTML",
    guard: "Turned into a link; the platform doesn't render raw HTML.",
  },
  video_in_frontmatter: {
    title: "A video is declared in front-matter",
    guard: "Kept as a link at the top of the text.",
  },
} as const satisfies Record<string, FindingDef>;

export type FindingCode = keyof typeof FINDINGS;

export interface Finding {
  code: FindingCode;
  /** Source path, relative to the import root. */
  path: string;
  message: string;
}

/** The report: one section per code with its guard, every instance sorted by path. */
export function formatAudit(findings: Finding[], header: string): string {
  const byCode = new Map<FindingCode, Finding[]>();
  for (const f of findings) byCode.set(f.code, [...(byCode.get(f.code) ?? []), f]);
  const codes = [...byCode.keys()].sort((a, b) => byCode.get(b)!.length - byCode.get(a)!.length || a.localeCompare(b));
  const lines = [header, "", "| Code | What | Found |", "|---|---|---|"];
  for (const code of codes) lines.push(`| \`${code}\` | ${FINDINGS[code].title} | ${byCode.get(code)!.length} |`);
  for (const code of codes) {
    lines.push("", `## \`${code}\`: ${FINDINGS[code].title}`, "", `**In the registry:** ${FINDINGS[code].guard}`, "");
    const sorted = [...byCode.get(code)!].sort((a, b) => a.path.localeCompare(b.path) || a.message.localeCompare(b.message));
    for (const f of sorted) lines.push(`- \`${f.path}\`: ${f.message}`);
  }
  return `${lines.join("\n")}\n`;
}
