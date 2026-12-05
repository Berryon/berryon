export const FAL_NANO_BANANA_2_ENDPOINT = "fal-ai/nano-banana-2";

export type NanoBanana2Request = {
  prompt: string;
  aspectRatio: string;
  imageSize: string;
  numberOfImages: number;
  referenceImages?: readonly string[];
};

export type FalImageOutput = {
  sourceUrl: string;
  contentType: string | null;
  width: number | null;
  height: number | null;
  index: number;
};

function requiredString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${field} must be a non-empty string`);
  }
  return value;
}

export function buildNanoBanana2Submission(request: NanoBanana2Request) {
  if (request.referenceImages && request.referenceImages.length > 0) {
    throw new Error("nano-banana-2 canary supports text-to-image only");
  }
  if (
    !Number.isInteger(request.numberOfImages) ||
    request.numberOfImages < 1 ||
    request.numberOfImages > 4
  ) {
    throw new Error("numberOfImages must be between 1 and 4");
  }

  return {
    endpoint: FAL_NANO_BANANA_2_ENDPOINT,
    input: {
      prompt: requiredString(request.prompt, "prompt"),
      num_images: request.numberOfImages,
      aspect_ratio: requiredString(request.aspectRatio, "aspectRatio"),
      resolution: requiredString(request.imageSize, "imageSize"),
      output_format: "png",
      limit_generations: true,
    },
  };
}

export function parseFalSubmissionResponse(value: unknown): { providerRequestId: string } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("fal submission response must be an object");
  }
  return {
    providerRequestId: requiredString((value as Record<string, unknown>).request_id, "request_id"),
  };
}

export function parseFalQueueStatus(value: unknown): "queued" | "in_progress" | "completed" {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("fal status response must be an object");
  }
  const status = (value as Record<string, unknown>).status;
  if (status === "IN_QUEUE") return "queued";
  if (status === "IN_PROGRESS") return "in_progress";
  if (status === "COMPLETED") return "completed";
  throw new Error("fal status response contains an unknown status");
}

export function parseFalImageResult(value: unknown): FalImageOutput[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("fal result must be an object");
  }
  const data = (value as Record<string, unknown>).data;
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("fal result data must be an object");
  }
  const images = (data as Record<string, unknown>).images;
  if (!Array.isArray(images) || images.length === 0) {
    throw new Error("fal result must contain at least one image");
  }

  return images.map((image, index) => {
    if (!image || typeof image !== "object" || Array.isArray(image)) {
      throw new Error(`fal image ${index} must be an object`);
    }
    const row = image as Record<string, unknown>;
    return {
      sourceUrl: requiredString(row.url, `images[${index}].url`),
      contentType: typeof row.content_type === "string" ? row.content_type : null,
      width: typeof row.width === "number" && row.width > 0 ? row.width : null,
      height: typeof row.height === "number" && row.height > 0 ? row.height : null,
      index,
    };
  });
}
