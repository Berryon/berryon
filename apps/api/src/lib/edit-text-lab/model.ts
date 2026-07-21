import { fal } from "@fal-ai/client";

import { ensureFalInitialized } from "../fal-ai";
import { downloadFalFile } from "../fal-ai-utils";

const GPT_IMAGE_2_EDIT_ENDPOINT = "openai/gpt-image-2/edit";

type SubscribeResult = {
  data: unknown;
  requestId?: string;
};

type Subscribe = (
  endpoint: string,
  options: { input: Record<string, unknown> },
) => Promise<SubscribeResult>;

type DownloadResponse = {
  ok: boolean;
  status: number;
  arrayBuffer: () => Promise<ArrayBuffer>;
};

type DownloadResult = Buffer | DownloadResponse;
type Download = (url: string, label: string) => Promise<DownloadResult>;

export type EditTextLabModelDependencies = {
  subscribe?: Subscribe;
  download?: Download;
  clock?: () => number;
  initialize?: () => void;
};

export type EditTextLabImageParams = {
  sourceUrl: string;
  maskUrl: string;
  width: number;
  height: number;
  sourceText: string;
  replacementText: string;
};

export type EditTextLabImageResult = {
  imageData: Buffer;
  outputUrl: string;
  providerRequestId: string | null;
  durationMs: number;
};

function defaultSubscribe(endpoint: string, options: { input: Record<string, unknown> }) {
  return fal.subscribe(endpoint as never, options as never) as Promise<SubscribeResult>;
}

async function defaultDownload(url: string, label: string): Promise<DownloadResponse> {
  return downloadFalFile(url, label);
}

function escapePromptText(value: string): string {
  return JSON.stringify(value).slice(1, -1);
}

export function buildEditTextLabPrompt(sourceText: string, replacementText: string): string {
  return `Edit only the area indicated by the mask. Replace the exact visible text ${escapePromptText(sourceText)} with ${escapePromptText(replacementText)}. Render exactly ${escapePromptText(replacementText)} with no added words or quotation marks. Match the existing typography, perspective, color, lighting, and material. Do not alter or rewrite other text.`;
}

function getFirstOutputUrl(data: unknown): string {
  if (
    typeof data !== "object" ||
    data === null ||
    !Array.isArray((data as { images?: unknown }).images)
  ) {
    throw new Error("GPT Image 2 edit response is missing images");
  }
  const firstImage = (data as { images: Array<{ url?: unknown }> }).images[0];
  if (!firstImage || typeof firstImage.url !== "string" || firstImage.url.length === 0) {
    throw new Error("GPT Image 2 edit response is missing the first image URL");
  }
  return firstImage.url;
}

async function downloadToBuffer(result: DownloadResult): Promise<Buffer> {
  if (Buffer.isBuffer(result)) return result;
  if (!result.ok) {
    throw new Error(`GPT Image 2 output download failed: HTTP ${result.status}`);
  }
  return Buffer.from(await result.arrayBuffer());
}

export async function editTextLabImage(
  params: EditTextLabImageParams,
  dependencies: EditTextLabModelDependencies = {},
): Promise<EditTextLabImageResult> {
  const subscribe = dependencies.subscribe ?? defaultSubscribe;
  const download = dependencies.download ?? defaultDownload;
  const clock = dependencies.clock ?? Date.now;
  if (!dependencies.subscribe) {
    (dependencies.initialize ?? ensureFalInitialized)();
  }
  const startedAt = clock();
  const response = await subscribe(GPT_IMAGE_2_EDIT_ENDPOINT, {
    input: {
      prompt: buildEditTextLabPrompt(params.sourceText, params.replacementText),
      image_urls: [params.sourceUrl],
      mask_url: params.maskUrl,
      image_size: { width: params.width, height: params.height },
      quality: "high",
      num_images: 1,
      output_format: "png",
    },
  });
  const outputUrl = getFirstOutputUrl(response.data);
  const imageData = await download(outputUrl, "edit-text-lab:gpt-image-2");

  return {
    imageData: await downloadToBuffer(imageData),
    outputUrl,
    providerRequestId: response.requestId ?? null,
    durationMs: Math.max(0, Math.round(clock() - startedAt)),
  };
}

export { GPT_IMAGE_2_EDIT_ENDPOINT };
