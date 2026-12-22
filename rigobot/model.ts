// The model port: Rigobot asks for "a language model" and doesn't care whose. One adapter, for any OpenAI-compatible
// API (OpenRouter, LiteLLM); tests pass a mock model instead.
import { createOpenAICompatible, type MetadataExtractor } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";
import type { ModelSettings } from "./settings.js";

export type ModelPort = () => LanguageModel;

export function openAICompatibleModel(settings: ModelSettings): ModelPort {
  const openRouter = settings.provider === "openrouter";
  const provider = createOpenAICompatible({
    name: settings.provider,
    baseURL: settings.baseURL,
    apiKey: settings.apiKey,
    includeUsage: true,
    // OpenRouter reports what each call cost when asked (usage accounting); it reaches the turn as provider metadata.
    ...(openRouter ? { transformRequestBody: (body: Record<string, any>) => ({ ...body, usage: { include: true } }) } : {}),
    metadataExtractor: costExtractor(settings.provider),
    // OpenRouter's attribution headers; other providers ignore them.
    headers: { "HTTP-Referer": "https://learnpack.co", "X-Title": "Rigobot (LearnPack POC)" },
  });
  const model = provider.chatModel(settings.modelId);
  return () => model;
}

/** The `usage.cost` a provider puts in its response (OpenRouter does), as `{ [provider]: { cost } }`. */
function costExtractor(provider: string): MetadataExtractor {
  const costIn = (body: unknown): number | undefined => {
    const cost = (body as { usage?: { cost?: unknown } } | null)?.usage?.cost;
    return typeof cost === "number" && Number.isFinite(cost) ? cost : undefined;
  };
  return {
    extractMetadata: async ({ parsedBody }) => {
      const cost = costIn(parsedBody);
      return cost === undefined ? undefined : { [provider]: { cost } };
    },
    createStreamExtractor: () => {
      let cost: number | undefined;
      return {
        processChunk: (chunk) => {
          cost = costIn(chunk) ?? cost;
        },
        buildMetadata: () => (cost === undefined ? undefined : { [provider]: { cost } }),
      };
    },
  };
}
