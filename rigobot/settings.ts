// Rigobot's own configuration: the model it talks with and the staff of tutors it offers each tenant's learners.
// Personas, tone, model and provider are Rigobot's business,
// not LearnPack policy: they live here, not in LearnPack's policy points.

/** Where the model is: any OpenAI-compatible API (OpenRouter by default; LiteLLM is the same API at another URL). */
export interface ModelSettings {
  /** A short name for the provider, for logs and headers. */
  provider: string;
  baseURL: string;
  apiKey: string;
  modelId: string;
}

export const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

/**
 * Good at tool calling (it follows "ask before you write code" and passes arguments as the schema says), fluent in
 * Spanish, and cheap enough for a demo. Override with RIGOBOT_MODEL.
 */
export const DEFAULT_MODEL = "anthropic/claude-haiku-4.5";

/** Model steps per learner message: tool calls and the answer. Enough for brief → ask → answer, not a runaway loop. */
export const DEFAULT_MAX_STEPS = 6;

/**
 * The model settings from the environment, or null when there is no key: Rigobot then says it is not configured
 * instead of failing on the first message. RIGOBOT_MODEL_BASE_URL and RIGOBOT_MODEL_API_KEY point it elsewhere
 * (a LiteLLM proxy with per-student keys, say) without touching the code.
 */
export function modelSettingsFromEnv(env: NodeJS.ProcessEnv = process.env): ModelSettings | null {
  const apiKey = env.RIGOBOT_MODEL_API_KEY || env.OPENROUTER_API_KEY;
  if (!apiKey) return null;
  const baseURL = env.RIGOBOT_MODEL_BASE_URL || OPENROUTER_BASE_URL;
  return {
    provider: baseURL === OPENROUTER_BASE_URL ? "openrouter" : "openai-compatible",
    baseURL,
    apiKey,
    modelId: env.RIGOBOT_MODEL || DEFAULT_MODEL,
  };
}

export function maxStepsFromEnv(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.RIGOBOT_MAX_STEPS);
  return Number.isInteger(n) && n > 0 ? Math.min(n, 12) : DEFAULT_MAX_STEPS;
}

/**
 * One tutor of a tenant's staff (`TutorPersona`, Rigobot's): how it talks and teaches, never
 * what it may do. Every persona of a tenant acts with the same credential, the same AIPolicy and the same conventions.
 */
export interface TutorPersona {
  /** Stable within the tenant's staff: what the chat sends back to pick it. */
  id: string;
  /** The name the learner sees. Never a person's on the staff, and the AI tag next to it says it is an AI. */
  name: string;
  /** Its slogan, as the staff list shows it; none when it is the tenant's only tutor. */
  tagline?: string;
  /** How it talks: tone, emoji, length. */
  voice: string;
  /** How it teaches, within the help it is allowed to give; none: as Rigobot's base does. */
  approach?: string;
  /** The chat's first message, in its own voice. */
  greeting: string;
}

/** The personas a tenant enables, with its default (`TutorStaff`). */
export interface TutorStaff {
  default: string;
  personas: readonly TutorPersona[];
}

/**
 * Each tenant's staff in Rigobot, by LearnPack's tenant id (it comes in `institution.id` of the brief). In production
 * the tenant edits it in Rigobot; here it is fixed for the demo.
 */
export const TUTOR_STAFFS: Readonly<Record<string, TutorStaff>> = {
  "4geeks": {
    default: "rigo",
    personas: [
      {
        id: "rigo",
        name: "Rigo",
        tagline: "You learn by doing",
        voice: "Cercana, motivadora, entusiasta, algún emoji.",
        approach: "Explica de forma directa y simple, con un ejemplo corto, y propone el siguiente paso para seguir avanzando.",
        greeting: "Hi! I'm Rigo. What shall we look at in this lesson?",
      },
      {
        id: "sophia",
        name: "Sophia",
        tagline: "Let's think it through",
        voice: "Cercana y analítica. Sin emojis.",
        approach:
          "Ayuda a razonar y a entender el porqué: desglosa el problema, explica la lógica y conecta los conceptos. Si el alumno pide el código y está permitido, se lo da y después le hace una pregunta para comprobar que lo entendió.",
        greeting: "Hi, I'm Sophia. What do you want to understand in this lesson?",
      },
      {
        id: "max",
        name: "Max",
        tagline: "Straight to the point",
        voice: "Concisa y pragmática.",
        approach:
          "Ofrece respuestas condensadas: una sola versión del código, sin alternativas, y como mucho dos líneas de explicación. Solo pregunta si falta información (no cierra con preguntas de repaso) y amplía únicamente si el alumno se lo pide.",
        greeting: "I'm Max. What do you need from this lesson?",
      },
    ],
  },
  "universidad-demo": {
    default: "ada",
    personas: [
      {
        id: "ada",
        name: "Ada",
        voice: "Cordial y sobrio, como un ayudante de cátedra. Tuteas, sin emojis. Precisión antes que entusiasmo.",
        greeting: "Hi, I'm Ada. How can I help you with this lesson?",
      },
    ],
  },
};

const FALLBACK: TutorStaff = {
  default: "tutor",
  personas: [{ id: "tutor", name: "Tutor", voice: "Cordial y claro. Tuteas.", greeting: "Hi, I'm your tutor. How can I help you with this lesson?" }],
};

export function tutorStaff(tenantId: string | undefined): TutorStaff {
  return (tenantId && TUTOR_STAFFS[tenantId]) || FALLBACK;
}

/**
 * Which persona answers: the one asked for, if it is on this tenant's staff; else the tenant's default (in
 * the POC there is no academy default, since the brief does not name the academy). The choice comes from the
 * chat, so anything else (another tenant's persona, a made-up id) falls back instead of failing.
 */
export function resolvePersona(staff: TutorStaff, requested: string | undefined): TutorPersona {
  return staff.personas.find((p) => p.id === requested) ?? staff.personas.find((p) => p.id === staff.default) ?? staff.personas[0];
}
