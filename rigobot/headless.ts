// Rigobot without its HTTP face: the same agent the router mounts, built the same way from the environment, for a
// caller that drives whole turns itself (the tutor bench). No dev transcripts: the caller keeps its own record.
import type { LanguageModel } from "ai";
import { createRigobot, type Rigobot } from "./agent.js";
import type { LearnPackConnection } from "./learnpack.js";
import { openAICompatibleModel } from "./model.js";
import { maxStepsFromEnv, modelSettingsFromEnv } from "./settings.js";

export interface HeadlessRigobotOptions {
  learnpack: LearnPackConnection;
  /** Read once, when Rigobot is made (default: process.env): RIGOBOT_MODEL, the key, RIGOBOT_MAX_STEPS. */
  env?: NodeJS.ProcessEnv;
  /** Another model (tests): overrides the one in the environment. */
  model?: (() => LanguageModel) | null;
}

export interface HeadlessRigobot extends Rigobot {
  /** The model Rigobot talks with, as the environment names it; null with a model passed in, or none at all. */
  modelId: string | null;
}

export function createHeadlessRigobot(options: HeadlessRigobotOptions): HeadlessRigobot {
  const env = options.env ?? process.env;
  const settings = modelSettingsFromEnv(env);
  const model = options.model !== undefined ? options.model : settings ? openAICompatibleModel(settings) : null;
  const rigobot = createRigobot({ learnpack: options.learnpack, model, maxSteps: maxStepsFromEnv(env), transcripts: null });
  return { ...rigobot, modelId: options.model === undefined ? (settings?.modelId ?? null) : null };
}
