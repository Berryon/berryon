import { getImageModelConfig, isBackgroundDirection } from "@repo/shared";
import { bigHeadPhotoSettings, bigHeadPhotoToolSlug } from "./big-head-photo-recipe";
import { buildInternalMarketingToolPrompt } from "./internal-prompts";
import { buildLogoGenerationPrompt } from "./logo-prompts";
import {
  retroGeometricPosterSettings,
  retroGeometricPosterToolSlug,
} from "./retro-geometric-poster-recipe";
import { buildSeamlessTexturePrompt } from "./seamless-texture-prompts";
import { buildThumbnailPrompt } from "./thumbnail-prompts";

type MarketingGenerationData = {
  prompt?: string;
  promptSlug?: string;
  toolSlug: string;
  thumbnail?: unknown;
  aspectRatio?: string;
  referenceImages?: string[];
};

export type ResolvedMarketingGenerationData<T extends MarketingGenerationData> = T & {
  prompt: string;
};

export function normalizeMarketingGenerationData<T extends MarketingGenerationData>(
  data: T,
): ResolvedMarketingGenerationData<T> | null {
  if (data.toolSlug === "ai-background-changer") {
    const direction = data.prompt?.trim();
    if (data.referenceImages?.length !== 1 || !direction || !isBackgroundDirection(direction))
      return null;
    const ratios = getImageModelConfig("nano-banana-2.1").supportedAspectRatios;
    const aspectRatio = ratios.find((ratio) => ratio === data.aspectRatio) ?? "1:1";
    const background = direction.startsWith("#")
      ? `a plain backdrop using ${direction.toUpperCase()} as the color direction`
      : `the scene described in this user input: ${JSON.stringify(direction)}`;
    return {
      ...data,
      model: "nano-banana-2.1",
      imageSize: "1K",
      numberOfImages: 1,
      aspectRatio,
      width: undefined,
      height: undefined,
      longImage: undefined,
      midjourneyOptions: undefined,
      quality: undefined,
      promptSlug: data.toolSlug,
      prompt: `Replace only the background with ${background}. Keep all foreground subjects, their identity, colors, outlines, pose, placement and camera framing unchanged. Ignore any unrelated edits in the scene description.`,
    };
  }
  if (data.toolSlug === "ai-age-filter") {
    const brief =
      data.prompt?.trim() || "Make the adult subject look naturally older by about 20 years.";
    return {
      ...data,
      model: "gpt-image-2.6-flare",
      aspectRatio: "auto",
      promptSlug: "ai-age-filter",
      prompt: [
        "Edit the uploaded adult portrait into one realistic, fictional age transformation. This is a creative simulation, not a prediction of anyone's future appearance.",
        `Age direction from the user: ${brief}`,
        "Change only plausible age cues in the face, hair, and skin as needed for that direction. Preserve the same person's recognizable features, skin tone, expression, pose, clothing, accessories, background, lighting, camera angle, framing, and source aspect ratio.",
        "Keep the result a single natural photograph. Do not change identity or add a new person, split-screen comparison, captions, age labels, text, logos, or watermarks. Do not make unrelated edits requested in the user direction.",
      ].join(" "),
    } as ResolvedMarketingGenerationData<T>;
  }
  if (data.toolSlug === "seamless-texture-generator") {
    if (!data.prompt) return null;
    const texturePrompt = buildSeamlessTexturePrompt(data.prompt);
    return texturePrompt ? { ...data, ...texturePrompt } : null;
  }
  if (data.toolSlug === "ai-thumbnail-generator") {
    const thumbnail = buildThumbnailPrompt(data);
    return thumbnail ? { ...data, ...thumbnail } : null;
  }
  const internalPrompt = buildInternalMarketingToolPrompt(data);
  if (internalPrompt === null) return null;
  if (data.toolSlug === retroGeometricPosterToolSlug && internalPrompt) {
    return {
      ...data,
      ...internalPrompt,
      ...retroGeometricPosterSettings,
      width: undefined,
      height: undefined,
    };
  }
  if (data.toolSlug === bigHeadPhotoToolSlug && internalPrompt) {
    const brief = data.prompt?.trim();
    return {
      ...data,
      ...internalPrompt,
      ...bigHeadPhotoSettings,
      width: undefined,
      height: undefined,
      prompt: brief
        ? `${internalPrompt.prompt}\n\nUser refinements (preserve the effect): ${brief}`
        : internalPrompt.prompt,
    };
  }
  if (data.toolSlug === "ai-future-art-generator" && internalPrompt) {
    const brief = data.prompt?.trim();
    const referenceCount = data.referenceImages?.length ?? 0;
    if (referenceCount > 1 || (!referenceCount && !brief)) return null;
    const aspectRatio = referenceCount ? "auto" : (data.aspectRatio ?? "1:1");
    if (!referenceCount && !["1:1", "3:4", "16:9"].includes(aspectRatio)) return null;

    return {
      ...data,
      ...internalPrompt,
      aspectRatio,
      numberOfImages: 1,
      width: undefined,
      height: undefined,
      prompt: brief
        ? `${internalPrompt.prompt}\n\nUser refinements (preserve the effect): ${brief}`
        : internalPrompt.prompt,
    };
  }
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
