import { fal } from "@fal-ai/client";
import { prepareImage } from "@repo/media-processor/image-processing";
import sharp from "sharp";
import { env } from "../env";
import {
  DEFAULT_EXPAND_MODEL_ID,
  type ExpandMargins,
  type ExpandModelId,
  getDefaultExpandModelId,
  isExpandModelId,
  LEGACY_EXPAND_MODEL_ID,
} from "./expand-model";
import { downloadFalFile, withRetry } from "./fal-ai-utils";
import type { ExpandImageParams, GenerateImageResult } from "./generation-types";
import { resolveImageToBuffer } from "./image-buffer";

const EXPAND_TIMEOUT_MS = 600_000;
const MAX_EXPAND_PIXELS = 17_000_000;

export interface ActualExpandGeometry {
  actualWidth: number;
  actualHeight: number;
  targetWidth: number;
  targetHeight: number;
  offsetX: number;
  offsetY: number;
}

let falExpandInitialized = false;
function ensureFalExpandInitialized(): void {
  if (falExpandInitialized) return;
  if (!env.FAL_KEY) {
    throw new Error("fal.ai not configured. Please set FAL_KEY environment variable.");
  }
  fal.config({ credentials: env.FAL_KEY });
  falExpandInitialized = true;
}

function getScaledGeometry(params: ExpandImageParams, actualWidth: number, actualHeight: number) {
  const scaleX = actualWidth / params.sourceWidth;
  const scaleY = actualHeight / params.sourceHeight;

  return {
    targetWidth: Math.round(params.targetWidth * scaleX),
    targetHeight: Math.round(params.targetHeight * scaleY),
    offsetX: Math.round(params.offsetX * scaleX),
    offsetY: Math.round(params.offsetY * scaleY),
  };
}

function assertGeometryFits(input: {
  actualWidth: number;
  actualHeight: number;
  targetWidth: number;
  targetHeight: number;
  offsetX: number;
  offsetY: number;
}) {
  if (input.targetWidth * input.targetHeight > MAX_EXPAND_PIXELS) {
    throw new Error("Expanded image exceeds the maximum output size");
  }
  if (input.offsetX < 0 || input.offsetY < 0) {
    throw new Error("Expand offset cannot be negative");
  }
  if (
    input.offsetX + input.actualWidth > input.targetWidth ||
    input.offsetY + input.actualHeight > input.targetHeight
  ) {
    throw new Error("Source image must fit inside expanded canvas");
  }
}

function getActualExpandMargins(geometry: ActualExpandGeometry): ExpandMargins {
  return {
    left: geometry.offsetX,
    right: geometry.targetWidth - geometry.offsetX - geometry.actualWidth,
    top: geometry.offsetY,
    bottom: geometry.targetHeight - geometry.offsetY - geometry.actualHeight,
  };
}

async function uploadBuffer(buffer: Buffer, filename: string, mimeType: string) {
  const file = new File([new Uint8Array(buffer)], filename, { type: mimeType });
  return fal.storage.upload(file);
}

async function readExpandSource(params: ExpandImageParams) {
  const imageBuffer = await resolveImageToBuffer(params.imageData);
  const source = await prepareImage(imageBuffer);
  const actualWidth = source.info.width;
  const actualHeight = source.info.height;
  if (!actualWidth || !actualHeight) {
    throw new Error("Unable to read source image dimensions");
  }

  const geometry = getScaledGeometry(params, actualWidth, actualHeight);
  const actualGeometry: ActualExpandGeometry = { actualWidth, actualHeight, ...geometry };
  assertGeometryFits(actualGeometry);

  return {
    imageBuffer: source.data,
    source,
    unchanged: source.data.equals(imageBuffer),
    geometry: actualGeometry,
  };
}

async function buildLegacyExpandInputs(params: ExpandImageParams) {
  const { imageBuffer, geometry } = await readExpandSource(params);
  const canvas = await sharp({
    create: {
      width: geometry.targetWidth,
      height: geometry.targetHeight,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      {
        input: await sharp(imageBuffer).ensureAlpha().png().toBuffer(),
        left: geometry.offsetX,
        top: geometry.offsetY,
      },
    ])
    .png()
    .toBuffer();

  const mask = await sharp({
    create: {
      width: geometry.targetWidth,
      height: geometry.targetHeight,
      channels: 3,
      background: "white",
    },
  })
    .composite([
      {
        input: {
          create: {
            width: geometry.actualWidth,
            height: geometry.actualHeight,
            channels: 3,
            background: "black",
          },
        },
        left: geometry.offsetX,
        top: geometry.offsetY,
      },
    ])
    .png()
    .toBuffer();

  return {
    canvas,
    mask,
    targetWidth: geometry.targetWidth,
    targetHeight: geometry.targetHeight,
  };
}

export function buildFluxOutpaintInput(imageUrl: string, margins: ExpandMargins) {
  return {
    image_url: imageUrl,
    expand_left: margins.left,
    expand_right: margins.right,
    expand_top: margins.top,
    expand_bottom: margins.bottom,
    auto_crop: false,
    enable_safety_checker: true,
    output_format: "jpeg",
  };
}

function getRequestedExpandModel(params: ExpandImageParams): ExpandModelId {
  if (!params.providerModel) return getDefaultExpandModelId();
  if (isExpandModelId(params.providerModel)) return params.providerModel;
  throw new Error(`Unsupported expand model "${params.providerModel}"`);
}

function getFirstResultImage(data: {
  images?: Array<{ url: string; width?: number; height?: number; content_type?: string }>;
  image?: { url: string; width?: number; height?: number; content_type?: string };
}) {
  return data.images?.[0] ?? data.image;
}

async function runLegacyExpand(params: ExpandImageParams): Promise<GenerateImageResult> {
  const startTime = Date.now();
  const { canvas, mask, targetWidth, targetHeight } = await buildLegacyExpandInputs(params);
  const [canvasUrl, maskUrl] = await Promise.all([
    uploadBuffer(canvas, "expand-canvas.png", "image/png"),
    uploadBuffer(mask, "expand-mask.png", "image/png"),
  ]);

  const prompt = params.prompt?.trim() || "Extend the image naturally into the empty areas.";
  const expandPrompt = `The first image is an expanded transparent canvas containing the original image. The second image is a mask: white pixels are empty areas to fill, black pixels are original content to preserve. Fill ONLY the white masked area so the result looks like one coherent image. Keep all black-mask original content unchanged. User intent: ${prompt}`;

  console.log("[fal.ai] Starting image expand", {
    model: LEGACY_EXPAND_MODEL_ID,
    targetWidth,
    targetHeight,
  });

  const result = await withRetry(
    () =>
      fal.subscribe(LEGACY_EXPAND_MODEL_ID, {
        input: {
          prompt: expandPrompt,
          image_urls: [canvasUrl, maskUrl],
          aspect_ratio: "auto",
          output_format: "png",
        },
        timeout: EXPAND_TIMEOUT_MS,
        onEnqueue: params.onProviderRequestId,
      }),
    "expand",
  );

  params.onProviderRequestId?.(result.requestId);
  const data = result.data as {
    images?: Array<{ url: string; width?: number; height?: number; content_type?: string }>;
  };
  const img = data.images?.[0];
  if (!img?.url) {
    throw new Error("No expanded image returned from fal.ai");
  }

  const response = await downloadFalFile(img.url, "expand");
  if (!response.ok) {
    throw new Error(`Failed to download fal.ai expanded image: ${response.status}`);
  }

  return {
    imageData: Buffer.from(await response.arrayBuffer()),
    width: img.width ?? targetWidth,
    height: img.height ?? targetHeight,
    mimeType: img.content_type ?? "image/png",
    durationMs: Date.now() - startTime,
  };
}

async function runDirectOutpaint(
  modelId: Exclude<ExpandModelId, typeof LEGACY_EXPAND_MODEL_ID>,
  params: ExpandImageParams,
): Promise<GenerateImageResult> {
  const startTime = Date.now();
  const { source, unchanged, geometry } = await readExpandSource(params);
  const margins = getActualExpandMargins(geometry);
  const imageUrl = unchanged
    ? params.imageData
    : await uploadBuffer(
        source.data,
        `expand-source.${source.mimeType.split("/")[1]}`,
        source.mimeType,
      );

  const input = buildFluxOutpaintInput(imageUrl, margins);

  console.log("[fal.ai] Starting image expand", {
    model: modelId,
    targetWidth: geometry.targetWidth,
    targetHeight: geometry.targetHeight,
    margins,
  });

  const result = await withRetry(
    () =>
      fal.subscribe(modelId, {
        input,
        timeout: EXPAND_TIMEOUT_MS,
        onEnqueue: params.onProviderRequestId,
      }),
    `expand(${modelId})`,
  );

  params.onProviderRequestId?.(result.requestId);
  const img = getFirstResultImage(
    result.data as {
      images?: Array<{ url: string; width?: number; height?: number; content_type?: string }>;
      image?: { url: string; width?: number; height?: number; content_type?: string };
    },
  );
  if (!img?.url) {
    throw new Error(`No expanded image returned from ${modelId}`);
  }

  const response = await downloadFalFile(img.url, `expand:${modelId}`);
  if (!response.ok) {
    throw new Error(`Failed to download fal.ai expanded image: ${response.status}`);
  }

  return {
    imageData: Buffer.from(await response.arrayBuffer()),
    width: img.width ?? geometry.targetWidth,
    height: img.height ?? geometry.targetHeight,
    mimeType: img.content_type ?? "image/jpeg",
    durationMs: Date.now() - startTime,
  };
}

export async function expandFalImage(params: ExpandImageParams): Promise<GenerateImageResult> {
  ensureFalExpandInitialized();

  const modelId = getRequestedExpandModel(params);
  if (modelId === LEGACY_EXPAND_MODEL_ID) {
    return runLegacyExpand(params);
  }
  if (modelId === DEFAULT_EXPAND_MODEL_ID) {
    return runDirectOutpaint(modelId, params);
  }
  throw new Error(`Unsupported expand model "${modelId}"`);
}
