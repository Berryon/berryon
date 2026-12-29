import { z } from "zod";
import { ownMediaKeyFromUrl } from "../../lib/own-media-url";

const freeformTools = new Set(["model-generator", "kling-image-4-0-long-image"]);

export function toolTitle(toolSlug: string): string {
  const words = toolSlug.replaceAll("-", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function ownerVisiblePrompt(requestPayload: unknown, savedPrompt: string | null) {
  const parsed = requestPayloadSchema.safeParse(requestPayload);
  if (!parsed.success) return savedPrompt;
  const { displayPrompt, marketingTool } = parsed.data.metadata;
  if (displayPrompt !== null) return displayPrompt;
  const toolSlug = marketingTool?.toolSlug;
  return toolSlug && !freeformTools.has(toolSlug) ? toolTitle(toolSlug) : savedPrompt;
}

export type StudioGenerationDetail =
  | {
      kind: "image";
      remixable: boolean;
      prompt: string | null;
      aspectRatio: string | null;
      imageSize: string | null;
      quality: string | null;
      numberOfImages: number | null;
      width: number | null;
      height: number | null;
      background: string | null;
      midjourneyOptions: { hd?: boolean; raw?: boolean; referenceStrength?: number } | null;
      longImage: { skill: string; length?: string; webpageRoles?: string[] } | null;
      referenceImages: string[];
      missingReferences: number;
    }
  | {
      kind: "video";
      remixable: boolean;
      prompt: string | null;
      aspectRatio: string | null;
      duration: number | null;
      resolution: string | null;
      generateAudio: boolean | null;
      inputMode: string | null;
      startImage: string | null;
      endImage: string | null;
      referenceImages: string[];
      referenceVideos: { url: string; durationSeconds: number }[];
      referenceAudios: { url: string; durationSeconds: number }[];
      missingReferences: number;
    }
  | { kind: "upscale"; sourceImage: string | null; factor: 2 | 4 | null };

export function lenient<T extends z.ZodType>(schema: T) {
  return schema.nullable().catch(null).default(null);
}

const text = lenient(z.string());
const count = lenient(z.number());
const flag = lenient(z.boolean());
const list = z.array(z.unknown()).catch([]).default([]);

export const imagePayloadSchema = z.object({
  model: text,
  prompt: text,
  aspectRatio: text,
  imageSize: text,
  quality: text,
  numberOfImages: count,
  width: count,
  height: count,
  background: text,
  midjourneyOptions: lenient(
    z.object({
      hd: z.boolean().optional(),
      raw: z.boolean().optional(),
      referenceStrength: z.number().optional(),
    }),
  ),
  longImage: lenient(
    z.object({
      skill: z.string(),
      length: z.string().optional(),
      webpageRoles: z.array(z.string()).optional(),
    }),
  ),
  referenceImages: list,
});

export const videoPayloadSchema = z.object({
  prompt: text,
  aspectRatio: text,
  duration: count,
  resolution: text,
  generateAudio: flag,
  videoInputMode: text,
  startImage: text,
  endImage: text,
  referenceImages: list,
  referenceVideos: list,
  referenceVideoSeconds: list,
  referenceAudios: list,
  referenceAudioSeconds: list,
});

export const requestPayloadSchema = z.object({
  operation: text,
  metadata: z
    .object({
      displayPrompt: text,
      marketingTool: lenient(z.object({ toolSlug: text, promptSlug: text })),
    })
    .catch({ displayPrompt: null, marketingTool: null })
    .default({ displayPrompt: null, marketingTool: null }),
  payload: z.record(z.string(), z.unknown()).catch({}).default({}),
});

export function mediaUrl(value: unknown): string | null {
  return typeof value === "string" && ownMediaKeyFromUrl(value) ? value : null;
}

export function mediaUrls(values: readonly unknown[]): string[] {
  return values.flatMap((value) => mediaUrl(value) ?? []);
}

export function timedMedia(urls: readonly unknown[], seconds: readonly unknown[]) {
  return urls.flatMap((value, index) => {
    const url = mediaUrl(value);
    const durationSeconds = seconds[index];
    return url && typeof durationSeconds === "number" && durationSeconds > 0
      ? [{ url, durationSeconds }]
      : [];
  });
}

export function describeStudioGeneration(task: {
  type: string;
  requestPayload?: unknown;
}): StudioGenerationDetail | null {
  const parsed = requestPayloadSchema.safeParse(task.requestPayload);
  if (!parsed.success) return null;
  const { metadata, operation, payload } = parsed.data;
  const tool = metadata.marketingTool;
  const isUserPrompt = Boolean(
    tool?.toolSlug && freeformTools.has(tool.toolSlug) && !tool.promptSlug,
  );

  if (task.type === "video_generate") {
    const video = videoPayloadSchema.parse(payload);
    const frameCount =
      video.startImage || video.endImage
        ? 0
        : video.videoInputMode === "start-end"
          ? 2
          : video.videoInputMode === "first-frame"
            ? 1
            : 0;
    const [firstFrame, lastFrame] = video.referenceImages.slice(0, frameCount);
    const referenceImages = mediaUrls(video.referenceImages.slice(frameCount));
    const referenceVideos = timedMedia(video.referenceVideos, video.referenceVideoSeconds);
    const referenceAudios = timedMedia(video.referenceAudios, video.referenceAudioSeconds);
    const startImage = mediaUrl(video.startImage ?? firstFrame);
    const endImage = mediaUrl(video.endImage ?? lastFrame);
    const submitted =
      video.referenceImages.length +
      video.referenceVideos.length +
      video.referenceAudios.length +
      Number(Boolean(video.startImage)) +
      Number(Boolean(video.endImage));
    const available =
      referenceImages.length +
      referenceVideos.length +
      referenceAudios.length +
      Number(Boolean(startImage)) +
      Number(Boolean(endImage));
    return {
      kind: "video",
      remixable: isUserPrompt && Boolean(video.prompt),
      prompt: isUserPrompt ? video.prompt : null,
      aspectRatio: video.aspectRatio,
      duration: video.duration,
      resolution: video.resolution,
      generateAudio: video.generateAudio,
      inputMode: video.videoInputMode,
      startImage,
      endImage,
      referenceImages,
      referenceVideos,
      referenceAudios,
      missingReferences: submitted - available,
    };
  }

  if (operation === "upscale") {
    const factor = payload.upscaleFactor === "x4" ? 4 : payload.upscaleFactor === "x2" ? 2 : null;
    return { kind: "upscale", sourceImage: mediaUrl(payload.imageData), factor };
  }
  if (operation !== "generate") return null;
  const image = imagePayloadSchema.parse(payload);
  const submittedPrompt = metadata.displayPrompt ?? image.prompt;
  const prompt = isUserPrompt ? submittedPrompt : null;
  const referenceImages = mediaUrls(image.referenceImages);
  return {
    kind: "image",
    remixable: Boolean(prompt),
    prompt,
    aspectRatio: image.aspectRatio,
    imageSize: image.imageSize,
    quality: image.quality,
    numberOfImages: image.numberOfImages,
    width: image.width,
    height: image.height,
    background: image.background,
    midjourneyOptions: image.midjourneyOptions,
    longImage: image.longImage,
    referenceImages,
    missingReferences: image.referenceImages.length - referenceImages.length,
  };
}
