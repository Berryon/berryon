const DEFAULT_NANO_BANANA_3_DECOMPOSE_PROMPT =
  "Decompose this image into a clean reconstructed opaque background and separate pixel-aligned transparent foreground layers for each distinct subject and foreground element.";

function assertStagedImageUrl(value: string, label: string): void {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${label} must be a staged HTTPS image`);
  }
  if (value.startsWith("data:image/")) return;
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new Error(`${label} must be staged HTTPS images`);
  }
}

export type ApimartInpaintProviderModel = "nano-banana-3" | "gpt-image-2-official";

/**
 * Builds an APIMart inpaint request body.
 * Defaults to Nano Banana 3 (`gemini-nano-banana-3`), omitting `task`, `size`,
 * `resolution`, `quality`, `background`, `output_format`, and search fields.
 * Keeps the legacy `gpt-image-2-official` body when explicitly requested.
 */
export function buildApimartInpaintBody(
  request: {
    prompt: string;
    imageData: string;
    maskData: string;
    referenceImages?: readonly string[];
  },
  options?: { providerModel?: ApimartInpaintProviderModel },
) {
  if (typeof request.prompt !== "string" || !request.prompt.trim()) {
    throw new Error("Inpaint prompt is required");
  }
  const extraReferences = request.referenceImages ?? [];
  if (extraReferences.length > 13) {
    throw new Error("Inpaint supports at most 13 extra reference images");
  }
  for (const value of [request.imageData, request.maskData, ...extraReferences]) {
    assertStagedImageUrl(value, "Inpaint inputs");
  }

  if (options?.providerModel === "gpt-image-2-official") {
    return {
      model: "gpt-image-2-official" as const,
      prompt: request.prompt,
      image_urls: [request.imageData],
      mask_url: request.maskData,
      size: "auto" as const,
      resolution: "1k" as const,
      quality: "medium" as const,
      output_format: "webp" as const,
      n: 1 as const,
    };
  }

  return {
    model: "gemini-nano-banana-3" as const,
    prompt: request.prompt.trim(),
    image_urls: [request.imageData, ...extraReferences],
    mask_url: request.maskData,
  };
}

/**
 * Builds an APIMart Nano Banana 3 upscale request body.
 * Omits `prompt`, `thinking_level`, `background`, `size`, and `output_format`.
 */
export function buildApimartNanoBanana3UpscaleBody(request: {
  imageData: string;
  targetResolution: "2K" | "4K" | "8K";
}) {
  assertStagedImageUrl(request.imageData, "Upscale input");
  if (
    request.targetResolution !== "2K" &&
    request.targetResolution !== "4K" &&
    request.targetResolution !== "8K"
  ) {
    throw new Error("Unsupported Nano Banana 3 upscale targetResolution");
  }
  return {
    model: "gemini-nano-banana-3" as const,
    task: "upscale" as const,
    image_urls: [request.imageData],
    resolution: request.targetResolution,
  };
}

export const FAL_RECRAFT_VECTORIZE_ENDPOINT = "fal-ai/recraft/vectorize" as const;

export function buildFalVectorizeSubmission(request: { imageData: string }) {
  assertStagedImageUrl(request.imageData, "Vectorize input");
  return {
    endpoint: FAL_RECRAFT_VECTORIZE_ENDPOINT,
    input: {
      image_url: request.imageData,
    },
  };
}

/**
 * Builds an APIMart Nano Banana 3 layer decomposition request body.
 */
export function buildApimartNanoBanana3DecomposeBody(request: {
  imageUrl: string;
  prompt?: string;
  mode?: "fast" | "quality";
}) {
  assertStagedImageUrl(request.imageUrl, "Decompose input");
  return {
    model: "gemini-nano-banana-3" as const,
    prompt: request.prompt?.trim() || DEFAULT_NANO_BANANA_3_DECOMPOSE_PROMPT,
    image_urls: [request.imageUrl],
    layer_decomposition: true as const,
    resolution: request.mode === "fast" ? ("1K" as const) : ("2K" as const),
    output_format: "png" as const,
  };
}
