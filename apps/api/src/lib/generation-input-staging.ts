import { createHash } from "node:crypto";
import { type GenerationTaskMetadata, MAX_UPLOAD_SIZE } from "@repo/shared";
import sharp from "sharp";
import { env } from "../env";
import type { SubmitGenerationRequest } from "./generation-task-pricing";
import type { UploadOptions, UploadResult } from "./r2";
import { uploadToR2 } from "./r2";
import { prepareLayerizeImageUrl } from "./seedream-layerize-adapter";

// Avoid repeated groups on multi-MB inputs; require the true end (including no trailing newline).
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}(?![\s\S])/;
const IMAGE_FORMATS = {
  avif: { contentType: "image/avif", extension: "avif" },
  gif: { contentType: "image/gif", extension: "gif" },
  jpeg: { contentType: "image/jpeg", extension: "jpg" },
  png: { contentType: "image/png", extension: "png" },
  webp: { contentType: "image/webp", extension: "webp" },
} as const;

type GenerationInputUploader = (options: UploadOptions) => Promise<UploadResult>;

export type GenerationInputStagingOptions = {
  upload?: GenerationInputUploader;
};

export class GenerationInputStagingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GenerationInputStagingError";
  }
}

function directHttpUrl(value: string): string | null {
  if (!/^https?:/i.test(value)) return null;

  try {
    const url = new URL(value);
    if (
      (url.protocol !== "http:" && url.protocol !== "https:") ||
      !url.hostname ||
      url.username ||
      url.password
    ) {
      throw new Error("unsafe URL");
    }
    return value;
  } catch {
    throw new GenerationInputStagingError("generation media input must use a safe HTTP(S) URL");
  }
}

function decodeStrictBase64(value: string): Buffer {
  if (value.length > Math.ceil(MAX_UPLOAD_SIZE / 3) * 4) {
    throw new GenerationInputStagingError(
      `generation image input must be at most ${MAX_UPLOAD_SIZE} bytes`,
    );
  }
  if (!value || value.length % 4 !== 0 || !BASE64_PATTERN.test(value)) {
    throw new GenerationInputStagingError("generation image input contains invalid base64");
  }
  return Buffer.from(value, "base64");
}

function decodeImageInput(value: string): Buffer {
  if (value.startsWith("data:")) {
    const match = value.match(/^data:image\/[a-z0-9.+-]+;base64,([A-Za-z0-9+/=]+)$/i);
    if (!match) {
      throw new GenerationInputStagingError(
        "generation image data URI must contain a base64-encoded image",
      );
    }
    return decodeStrictBase64(match[1]);
  }
  return decodeStrictBase64(value);
}

async function inspectImage(buffer: Buffer) {
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_SIZE) {
    throw new GenerationInputStagingError(
      `generation image input must be at most ${MAX_UPLOAD_SIZE} bytes`,
    );
  }

  let metadata: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try {
    metadata = await sharp(buffer, { limitInputPixels: 100_000_000 }).metadata();
  } catch {
    throw new GenerationInputStagingError("generation image input is not a supported image");
  }

  const format = metadata.format as keyof typeof IMAGE_FORMATS | undefined;
  const descriptor = format ? IMAGE_FORMATS[format] : undefined;
  if (!descriptor || !metadata.width || !metadata.height) {
    throw new GenerationInputStagingError("generation image input is not a supported image");
  }
  return descriptor;
}

function deterministicInputKey(userId: string, digest: string, extension: string): string {
  const userScope = createHash("sha256").update(userId).digest("hex").slice(0, 32);
  return `generation-inputs/${userScope}/sha256-${digest}.${extension}`;
}

async function createImageStager(
  userId: string,
  upload: GenerationInputUploader,
): Promise<(value: string) => Promise<string>> {
  const staged = new Map<string, Promise<string>>();

  return async (value: string) => {
    const direct = directHttpUrl(value);
    if (direct) return direct;

    const existing = staged.get(value);
    if (existing) return existing;

    const pending = (async () => {
      const buffer = decodeImageInput(value);
      const descriptor = await inspectImage(buffer);
      const digest = createHash("sha256").update(buffer).digest("hex");
      const result = await upload({
        key: deterministicInputKey(userId, digest, descriptor.extension),
        data: buffer,
        contentType: descriptor.contentType,
        metadata: {
          purpose: "generation-input",
          sha256: digest,
        },
      });
      return result.url;
    })();
    staged.set(value, pending);
    return pending;
  };
}

async function stageOptional(
  value: string | undefined,
  stageImage: (value: string) => Promise<string>,
): Promise<string | undefined> {
  return value === undefined ? undefined : stageImage(value);
}

async function stageMetadata(
  metadata: GenerationTaskMetadata | undefined,
  stageImage: (value: string) => Promise<string>,
): Promise<GenerationTaskMetadata | undefined> {
  if (!metadata?.moodboard) return metadata;
  return {
    ...metadata,
    moodboard: {
      ...metadata.moodboard,
      sourceReferenceImages: await Promise.all(
        metadata.moodboard.sourceReferenceImages.map(stageImage),
      ),
      appliedReferenceImages: await Promise.all(
        metadata.moodboard.appliedReferenceImages.map(stageImage),
      ),
    },
  };
}

async function readInpaintImage(value: string): Promise<Buffer> {
  const direct = directHttpUrl(value);
  if (!direct) {
    const buffer = decodeImageInput(value);
    await inspectImage(buffer);
    return buffer;
  }
  const url = new URL(direct);
  if (url.protocol !== "https:" || url.host !== env.R2_CDN_DOMAIN) {
    throw new GenerationInputStagingError("Inpaint requires an uploaded CDN image");
  }
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(30_000) });
  if (!response.ok || !response.body) throw new Error("Could not read Inpaint image");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > MAX_UPLOAD_SIZE) throw new Error("Inpaint image exceeds upload limit");
      chunks.push(next.value);
    }
  } finally {
    await reader.cancel();
  }
  const buffer = Buffer.concat(chunks);
  await inspectImage(buffer);
  return buffer;
}

async function prepareInpaintInputs(imageData: string, maskData: string) {
  const [image, mask] = await Promise.all([
    readInpaintImage(imageData),
    readInpaintImage(maskData),
  ]);
  const source = await sharp(image, { limitInputPixels: 100_000_000 })
    .rotate()
    .png()
    .toBuffer({ resolveWithObject: true });
  const maskImage = sharp(mask, { limitInputPixels: 100_000_000 });
  const dimensions = await maskImage.metadata();
  if (dimensions.width !== source.info.width || dimensions.height !== source.info.height) {
    throw new Error("Inpaint mask dimensions must match the original image");
  }
  // Browser masks use white = edit; GPT edits transparent pixels, so invert luminance.
  const alpha = await maskImage
    .flatten({ background: "black" })
    .greyscale()
    .negate()
    .raw()
    .toBuffer();
  if (alpha.every((value) => value === 255)) throw new Error("Inpaint mask selects no pixels");
  const convertedMask = await sharp({
    create: {
      width: source.info.width,
      height: source.info.height,
      channels: 3,
      background: "black",
    },
  })
    .joinChannel(alpha, {
      raw: {
        width: source.info.width,
        height: source.info.height,
        channels: 1,
      },
    })
    .png()
    .toBuffer();
  return [source.data, convertedMask].map(
    (buffer) => `data:image/png;base64,${buffer.toString("base64")}`,
  );
}

/**
 * Replace browser-local image payloads with deterministic R2 CDN URLs before
 * a Workflow task row is created. The content-addressed key makes retries and
 * concurrent idempotent submissions converge on the same object.
 */
export async function stageGenerationTaskInputs<
  T extends SubmitGenerationRequest & { userId: string },
>(input: T, options: GenerationInputStagingOptions = {}): Promise<T> {
  const stageImage = await createImageStager(input.userId, options.upload ?? uploadToR2);
  const metadata = await stageMetadata(input.metadata, stageImage);
  const stagedInput = metadata ? { ...input, metadata } : input;

  if (input.type === "image_generate") {
    const referenceImages = input.request.referenceImages
      ? await Promise.all(input.request.referenceImages.map(stageImage))
      : undefined;
    return { ...stagedInput, request: { ...input.request, referenceImages } } as T;
  }

  if (input.type === "image_inpaint") {
    try {
      const prepared = await prepareInpaintInputs(input.request.imageData, input.request.maskData);
      const [imageData, maskData] = await Promise.all(prepared.map(stageImage));
      return { ...stagedInput, request: { ...input.request, imageData, maskData } } as T;
    } catch (error) {
      throw new GenerationInputStagingError(
        error instanceof Error ? error.message : "Could not prepare Inpaint inputs",
      );
    }
  }

  if (input.type === "video_generate") {
    const referenceImages = input.request.referenceImages
      ? await Promise.all(input.request.referenceImages.map(stageImage))
      : undefined;
    const startImage = await stageOptional(input.request.startImage, stageImage);
    const endImage = await stageOptional(input.request.endImage, stageImage);
    return {
      ...stagedInput,
      request: { ...input.request, referenceImages, startImage, endImage },
    } as T;
  }

  if (input.type === "video_edit") {
    if (!directHttpUrl(input.request.videoUrl)) {
      throw new GenerationInputStagingError(
        "video editing requires an R2/CDN HTTP(S) video URL; upload the video first",
      );
    }
    const referenceImages = input.request.referenceImages
      ? await Promise.all(input.request.referenceImages.map(stageImage))
      : undefined;
    return { ...stagedInput, request: { ...input.request, referenceImages } } as T;
  }

  if (
    input.type === "image_upscale" ||
    input.type === "image_background_remove" ||
    input.type === "image_expand"
  ) {
    return {
      ...stagedInput,
      request: { ...input.request, imageData: await stageImage(input.request.imageData) },
    } as T;
  }

  if (!directHttpUrl(input.request.imageUrl)) {
    throw new GenerationInputStagingError(
      "image decomposition requires an R2/CDN HTTP(S) image URL",
    );
  }
  try {
    const imageUrl = input.request.imageUrl;
    if (/\.(?:png|jpe?g)$/i.test(new URL(imageUrl).pathname)) return stagedInput as T;
    if (!imageUrl.startsWith(`https://${env.R2_CDN_DOMAIN}/`)) {
      throw new GenerationInputStagingError("image decomposition requires a CDN-hosted image");
    }
    const normalized = await prepareLayerizeImageUrl(imageUrl, Date.now() + 30_000);
    return {
      ...stagedInput,
      request: { ...input.request, imageUrl: await stageImage(normalized) },
    } as T;
  } catch (error) {
    throw new GenerationInputStagingError(
      error instanceof Error ? error.message : "Failed to prepare decomposition image",
    );
  }
}
