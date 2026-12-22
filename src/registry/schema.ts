// The registry's file formats. Every file is parsed with these schemas; what a schema
// can't say (references, leaks, translations) is checked by the validators in validate.ts.
import { createHash } from "node:crypto";
import { z } from "zod";

/** Keys are folder names and never change: lowercase words joined by single hyphens. */
export const KEY = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const key = z.string().regex(KEY, "must be lowercase words joined by hyphens");
const semver = z.string().regex(/^\d+\.\d+\.\d+$/, "must be a semver version (1.2.3)");
/** ISO 639-1 codes. "us" is checked separately (language_code_invalid), since it looks like one. */
const lang = z.string().regex(/^[a-z]{2}$/, "must be an ISO 639-1 code (en, es…)");
const langMap = z.record(z.string(), z.string());
const questionId = z.string().regex(/^[a-z][a-z0-9-]*$/);

export const Provenance = z.object({
  origin: z.enum(["imported", "generated", "authored"]),
  source: z.object({ repo: z.string(), path: z.string(), sha: z.string() }).optional(),
  legacy: z.object({ path: z.string(), step: z.string().optional() }).optional(),
  /** Where the importer read it, inside this repository (imports/…). */
  snapshot: z.object({ path: z.string() }).optional(),
  /** How other systems name it, written once so links never depend on matching titles. */
  external: z
    .object({
      system: z.string(),
      asset_id: z.number().optional(),
      slugs: z.record(z.string(), z.string()).optional(),
      syllabus: z.object({ slug: z.string(), version: z.number(), day: z.number().optional() }).optional(),
    })
    .optional(),
  /** A copy or derivation: the piece and version it was copied from. The copy has its own ids and no live link. */
  derived_from: z.object({ package: z.string(), version: z.string(), activity: z.string().optional(), activity_version: z.string().optional() }).optional(),
  generated_by: z.string().nullable().optional(),
  reviewed_by: z.string().nullable().optional(),
});
export type Provenance = z.infer<typeof Provenance>;

const ImporterStamp = z.object({ version: z.number(), input_digest: z.string() });

export const RegistryFile = z.object({
  format: z.literal(1),
  languages: z.array(lang),
  /** v1: the only importer. v1.1 keeps one stamp per importer in `importers`. */
  importer: ImporterStamp.optional(),
  importers: z.record(z.string(), ImporterStamp).optional(),
});
export type RegistryFile = z.infer<typeof RegistryFile>;

const StrategyDef = z.object({ title: z.string(), why: z.string(), look_for: z.array(z.string()) });
/** Strategy ids are what the tutor conventions use (predict_first…), hence snake_case. */
export const Strategies = z.record(z.string().regex(/^[a-z][a-z_]*$/), StrategyDef);
export type Strategies = z.infer<typeof Strategies>;

export const PackageFile = z.object({
  key,
  version: semver,
  title: langMap,
  slug: key,
  aliases: z.array(key).default([]),
  source_language: lang,
  languages: z.array(lang),
  ide: z.object({ repository: z.string() }).optional(),
  path: z.array(key),
  provenance: Provenance.optional(),
});
export type PackageFile = z.infer<typeof PackageFile>;

export const Objective = z.object({ id: key, text: langMap, provenance: Provenance.optional() });

/** Package images: `assets/<name>`, referenced from markdown as `![alt](asset:<name>)`. No SVG: it can carry scripts. */
export const ASSET_NAME = /^[a-z0-9][a-z0-9._-]*\.(png|jpe?g|gif|webp)$/;
export const ASSET_REF = /!\[([^\]]*)\]\(asset:([^)\s]+)\)/g;

/** `<package>@<version>/<activity>` */
export const REF = /^([a-z0-9]+(?:-[a-z0-9]+)*)@(\d+\.\d+\.\d+)\/([a-z0-9]+(?:-[a-z0-9]+)*)$/;
export const ObjectivesFile = z.array(Objective);
export type Objective = z.infer<typeof Objective>;

export const ActivityFile = z.object({
  key,
  /** lesson | check | exercise; other kinds are kept (unknown_activity_kind) and shown as a lesson. */
  kind: z.string(),
  version: semver,
  title: langMap,
  slug: key.optional(),
  aliases: z.array(key).default([]),
  /** Only when it can be derived (reading time). An unknown duration stays unknown. */
  minutes: z.number().positive().optional(),
  objectives: z.array(key).default([]),
  /** How an exercise is checked. Absent on v1 exercises (tests run in the LearnPack IDE). */
  exercise: z
    .object({
      assessment: z.enum(["tests", "none"]),
      runtime: z.enum(["python", "node"]).optional(),
      entry: z.string().optional(),
      tests: z.array(z.string()).optional(),
      framework: z.enum(["pytest-learnpack", "unittest"]).optional(),
    })
    .optional(),
  /** The options a learner chooses among; each one's own text is in variants/<key>/. */
  variants: z
    .object({ set: key, items: z.array(z.object({ key, uses: z.string().regex(REF, "must be <package>@<version>/<activity>") })) })
    .optional(),
  translations: z
    .record(z.string(), z.object({ translated_from: z.string().regex(/^[a-z]{2}@[0-9a-f]{12}$/), provenance: Provenance.optional() }))
    .default({}),
  provenance: Provenance.optional(),
});
export type ActivityFile = z.infer<typeof ActivityFile>;

/** What the learner sees. A question without an id is reported (question_id_missing), so the id is optional here. */
export const CheckFile = z.object({
  quiz: z.array(z.object({ id: questionId.optional(), prompt: z.string(), options: z.array(z.string()).min(2) })).default([]),
  open: z.array(z.object({ id: questionId.optional(), prompt: z.string() })).default([]),
});
export type CheckFile = z.infer<typeof CheckFile>;

const GradingIdea = z.object({
  label: z.string(),
  any: z.array(z.string()),
  repeat: z.object({ any: z.array(z.string()), n: z.number() }).optional(),
  hint: z.string(),
  optional: z.boolean().optional(),
});

/** Server only: never sent to a learner, an agent or a card. */
export const CheckKeyFile = z.object({
  quiz: z
    .record(
      questionId,
      z.object({
        correct: z.array(z.number().int().positive()).min(1),
        also_accept: z.array(z.number().int().positive()).optional(),
        fix: z.object({ note: z.string(), provenance: Provenance.optional() }).optional(),
      }),
    )
    .default({}),
  open: z
    .record(
      questionId,
      z.object({
        rubric: z.string(),
        examples: z.array(z.object({ verdict: z.enum(["correct", "incorrect"]), text: z.string() })).default([]),
        grading: z
          .object({ ideas: z.array(GradingIdea), min_words: z.number().optional(), pass: z.string().optional(), sample: z.string() })
          .optional(),
      }),
    )
    .default({}),
});
export type CheckKeyFile = z.infer<typeof CheckKeyFile>;

export const TutorLayer = z.object({
  misconceptions: z.array(z.string()).optional(),
  hints: z.array(z.string()).optional(),
  rubric: z.array(z.string()).optional(),
  strategies: z.array(z.string()).optional(),
  provenance: Provenance.optional(),
});
export type TutorLayer = z.infer<typeof TutorLayer>;

/** A project's delivery and criteria (learner-facing: criteria are public). */
export const ProjectFile = z.object({
  template_url: z.string().optional(),
  delivery: z.object({ formats: z.array(z.enum(["url"])).min(1) }),
  criteria: z.array(z.object({ id: questionId, text: langMap })).default([]),
});
export type ProjectFile = z.infer<typeof ProjectFile>;

export const ProgramFile = z.object({
  key,
  slug: key,
  aliases: z.array(key).default([]),
  title: z.string(),
  summary: z.string(),
  kind: z.enum(["bootcamp", "course"]),
  conversation_language: lang,
  pass_ratio: z.number().min(0).max(1),
  strategies: Strategies.optional(),
  modules: z.array(
    z.object({
      key,
      title: z.string(),
      summary: z.string(),
      /** A tenant's PieceKind for the whole module ("final-exam"): its policy reaches every step inside. */
      kind: key.optional(),
      requires: z.array(key).default([]),
      objectives: z.array(Objective).optional(),
      achievement: z.object({ slug: z.string(), title: z.string(), icon: z.string() }).optional(),
      steps: z.array(
        z.object({
          key,
          ref: z.string().regex(REF, "must be <package>@<version>/<activity>"),
          role: z.enum(["required", "optional", "practice"]),
          completion: z.string().optional(),
          overrides: z
            .object({
              title: z.string().optional(),
              minutes: z.number().positive().optional(),
              objectives: z.array(key).optional(),
              tutor: TutorLayer.optional(),
            })
            .optional(),
        }),
      ),
    }),
  ),
  provenance: Provenance.optional(),
});
export type ProgramFile = z.infer<typeof ProgramFile>;

export const CohortDemoFile = z.object({
  name: z.string(),
  next_session: z.object({ title: z.string(), at: z.string() }).optional(),
  mentors: z.array(z.object({ name: z.string(), role: z.string() })),
});

export function parseRef(ref: string): { package: string; version: string; activity: string } | null {
  const m = ref.match(REF);
  return m ? { package: m[1], version: m[2], activity: m[3] } : null;
}

/**
 * What a translation was made from: the source prose and the source questions. A translation whose
 * `translated_from` no longer matches is stale (translation_stale).
 */
export function sourceHash(sourceLanguage: string, content: string, checkText: string | null): string {
  const digest = createHash("sha256").update(content.replace(/\r\n/g, "\n")).update("\0").update((checkText ?? "").replace(/\r\n/g, "\n"));
  return `${sourceLanguage}@${digest.digest("hex").slice(0, 12)}`;
}
