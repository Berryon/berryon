import { buildInternalMarketingToolPrompt } from "./internal-prompts";
import { buildLogoGenerationPrompt } from "./logo-prompts";
import { buildThumbnailPrompt } from "./thumbnail-prompts";

type MarketingGenerationData = {
  prompt?: string;
  promptSlug?: string;
  toolSlug: string;
  thumbnail?: unknown;
  aspectRatio?: string;
};

export type ResolvedMarketingGenerationData<T extends MarketingGenerationData> = T & {
  prompt: string;
};

export function normalizeMarketingGenerationData<T extends MarketingGenerationData>(
  data: T,
): ResolvedMarketingGenerationData<T> | null {
  if (data.toolSlug === "ai-thumbnail-generator") {
    const thumbnail = buildThumbnailPrompt(data);
    return thumbnail ? { ...data, ...thumbnail } : null;
  }
  const internalPrompt = buildInternalMarketingToolPrompt(data);
  if (internalPrompt === null) return null;
  if (internalPrompt) return { ...data, ...internalPrompt };

  if (data.toolSlug !== "ai-logo-generator") {
    return data.prompt ? { ...data, prompt: data.prompt } : null;
  }
  if (!data.prompt) return null;

  const logoPrompt = buildLogoGenerationPrompt({
    promptSlug: data.promptSlug,
    userBrief: data.prompt,
  });
  return logoPrompt ? { ...data, ...logoPrompt } : null;
}
