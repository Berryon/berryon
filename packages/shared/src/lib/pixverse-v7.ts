export const PIXVERSE_DURATIONS = Array.from({ length: 43 }, (_, i) => i + 3);
export const PIXVERSE_RATIOS = ["16:9", "4:3", "3:2", "21:9", "1:1", "9:16", "3:4", "2:3"] as const;
export const PIXVERSE_RESOLUTIONS = ["480p", "720p", "1080p", "2k"] as const;

type Input = {
  prompt: string;
  duration?: number;
  resolution?: string;
  aspectRatio?: string;
  videoInputMode?: string;
  startImage?: string;
  endImage?: string;
  referenceImages?: readonly string[];
  referenceVideos?: readonly string[];
  referenceAudios?: readonly string[];
  referenceAssets?: readonly string[];
  referenceVideoSeconds?: readonly number[];
  referenceAudioSeconds?: readonly number[];
  generateAudio?: boolean;
  audio?: boolean;
};

export class PixVerseError extends Error {
  constructor(
    readonly field: string,
    message: string,
  ) {
    super(message);
  }
}

export function resolvePixVerse(input: Input) {
  const images = input.referenceImages ?? [];
  const duration = input.duration ?? 5;
  const resolution = input.resolution ?? "720p";
  const aspectRatio = input.aspectRatio ?? "16:9";
  if (!PIXVERSE_DURATIONS.includes(duration))
    throw new PixVerseError("duration", "PixVerse V7 requires 3–45 whole seconds");
  if (!PIXVERSE_RESOLUTIONS.some((r) => r === resolution))
    throw new PixVerseError("resolution", "Unsupported PixVerse V7 resolution");
  if (input.endImage || input.videoInputMode === "start-end")
    throw new PixVerseError("endImage", "PixVerse V7 does not accept a last frame");
  for (const field of [
    "referenceVideos",
    "referenceAudios",
    "referenceAssets",
    "referenceVideoSeconds",
    "referenceAudioSeconds",
  ] as const) {
    if (input[field]?.length)
      throw new PixVerseError(field, "PixVerse V7 accepts image references only");
  }
  const reference =
    input.videoInputMode === "reference" || (!input.videoInputMode && images.length > 1);
  if (
    (input.startImage && (reference || images.length)) ||
    images.length > 30 ||
    (reference && !images.length) ||
    (!reference && images.length > 1)
  )
    throw new PixVerseError(
      "referenceImages",
      "Provide one first frame or 1–30 PixVerse reference images",
    );
  const frame = reference ? undefined : (input.startImage ?? images[0]);
  if (!PIXVERSE_RATIOS.some((r) => r === aspectRatio) && !(reference && aspectRatio === "auto"))
    throw new PixVerseError("aspectRatio", "PixVerse V7 supports auto only with reference images");
  const prompt = reference
    ? input.prompt.replace(
        /\{\{Image ([1-9]\d*)\}\}|(?<![\w@])@Image([1-9]\d*)(?!\w)/g,
        (token, slot, mention, offset) => {
          const index = slot ?? mention;
          if (Number(index) > images.length) return token;
          return `@Image${index}${input.prompt[offset + token.length] === " " ? "" : " "}`;
        },
      )
    : input.prompt;
  if ((!frame && !prompt.trim()) || Array.from(prompt).length > 20000)
    throw new PixVerseError("prompt", "Invalid PixVerse V7 prompt (maximum 20000 characters)");
  return {
    frame,
    references: reference
      ? images.map((url, i) => ({ url, ref_name: `Image${i + 1}` }))
      : undefined,
    audio: input.generateAudio ?? input.audio ?? true,
    common: { prompt, duration, resolution, ...(!frame && { aspect_ratio: aspectRatio }) },
  };
}

export function buildPixVerseApimartBody(input: Input) {
  const { frame, references, audio, common } = resolvePixVerse(input);
  return {
    model: "pixverse-v7",
    ...common,
    audio,
    ...(frame && { image_urls: [frame] }),
    ...(references && { image_references: references }),
  };
}
