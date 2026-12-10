import {
  type AIModel,
  getImageModelConfig,
  type KlingLongImageOptions,
  klingLongImageRequestIssue,
  NANO_BANANA_3_MODEL_ID,
} from "@repo/shared";
import type { GenerateImageTaskRequest } from "../../lib/generation-task-pricing";

export function finalizeMarketingImageRequest(
  request: GenerateImageTaskRequest,
): { ok: true; request: GenerateImageTaskRequest } | { ok: false; message: string } {
  const modelConfig = getImageModelConfig(request.model as AIModel);
  const referenceCount = request.referenceImages?.length ?? 0;
  if (!modelConfig.longImage) {
    const maxRefs =
      request.model === NANO_BANANA_3_MODEL_ID ? (modelConfig.maxReferenceImages ?? 14) : 1;
    if (referenceCount > maxRefs) {
      return {
        ok: false,
        message:
          maxRefs === 1
            ? "This marketing tool accepts one reference image"
            : `This marketing tool accepts at most ${maxRefs} reference images`,
      };
    }
    if (request.longImage) {
      return {
        ok: false,
        message: "longImage options are only supported by Kling Image 4.0 Long Image.",
      };
    }
    return { ok: true, request };
  }

  const issue = klingLongImageRequestIssue({
    aspectRatio: "1:1",
    imageSize: request.imageSize,
    longImage: request.longImage,
    model: request.model,
    numberOfImages: 1,
    prompt: request.prompt,
    referenceImages: request.referenceImages,
  });
  if (issue) return { ok: false, message: issue.message };

  const longImage: KlingLongImageOptions = {
    skill: request.longImage?.skill === "webpage" ? "webpage" : "ecommerce",
    ...(request.longImage?.skill === "ecommerce" ? { length: request.longImage.length } : {}),
    ...(request.longImage?.webpageRoles ? { webpageRoles: request.longImage.webpageRoles } : {}),
  };

  return {
    ok: true,
    request: {
      aspectRatio: "1:1",
      imageSize: request.imageSize,
      longImage,
      model: request.model,
      numberOfImages: 1,
      prompt: request.prompt,
      referenceImages: referenceCount > 0 ? request.referenceImages : undefined,
    },
  };
}
