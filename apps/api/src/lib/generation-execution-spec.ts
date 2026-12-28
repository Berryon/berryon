import {
  buildApimartInpaintBody,
  buildApimartNanoBanana3DecomposeBody,
  buildApimartNanoBanana3UpscaleBody,
  buildFalAngleInput,
  buildFalOrdinaryImageSubmission,
  type GenerationExecutionSpec,
} from "@repo/generation-core";
import {
  type AIProvider,
  ANGLE_MODEL_ID,
  buildMuseVideo2FalRequest,
  isCatalogVideoModelId,
  MUSE_VIDEO_2_MODEL_ID,
  NANO_BANANA_3_MODEL_ID,
  type PricingTariffSnapshot,
} from "@repo/shared";
import { buildApimartImageGenerationBody } from "./apimart-image-adapter";
import {
  buildApimartMidjourneyBody,
  canApimartMidjourneyExecuteModel,
} from "./apimart-midjourney-adapter";
import {
  buildApimartVideoEditBody,
  buildApimartVideoGenerationBody,
} from "./apimart-video-adapter";
import { getValidatedCatalogVideoModel } from "./catalog-video-model";
import { falVideoEditSubmission } from "./fal-video-request";
import type { SubmitGenerationRequest } from "./generation-task-pricing";
import { buildSeedreamLayerizeBody } from "./seedream-layerize-adapter";

function spec(
  adapterKind: GenerationExecutionSpec["adapterKind"],
  endpoint: string,
  input: object,
): GenerationExecutionSpec {
  return { version: 1, adapterKind, endpoint, input: { ...input } };
}

export function attachGenerationExecutionSpec(
  payload: Record<string, unknown>,
  executionSpec: GenerationExecutionSpec | null,
): Record<string, unknown> {
  return executionSpec ? { ...payload, executionSpec } : payload;
}

export function withoutEmbeddedExecutionSpec<T extends object>(
  request: T,
): Omit<T, "executionSpec"> {
  if (!("executionSpec" in request)) return request;
  const { executionSpec: _executionSpec, ...rest } = request as T & {
    executionSpec?: unknown;
  };
  return rest;
}

export interface CompileGenerationExecutionSpecOptions {
  tariffs?: PricingTariffSnapshot | null;
}

/** Compile the already validated task request into the exact provider submission. */
export function compileGenerationExecutionSpec(
  request: SubmitGenerationRequest,
  provider: AIProvider,
  options: CompileGenerationExecutionSpecOptions = {},
): GenerationExecutionSpec | null {
  if (request.type === "image_angle" && provider === "fal")
    return spec("fal-image", ANGLE_MODEL_ID, buildFalAngleInput(request.request));
  if (request.type === "image_expand" && provider === "fal") {
    const { sourceWidth, sourceHeight, targetWidth, targetHeight, offsetX, offsetY } =
      request.request;
    const margins = {
      left: offsetX,
      right: targetWidth - offsetX - sourceWidth,
      top: offsetY,
      bottom: targetHeight - offsetY - sourceHeight,
    };
    if (Object.values(margins).some((value) => !Number.isSafeInteger(value) || value < 0)) {
      throw new Error("Source image must fit inside expanded canvas");
    }
    return spec("fal-expand", "fal-ai/flux-2-pro/outpaint", {
      image_url: request.request.imageData,
      expand_left: margins.left,
      expand_right: margins.right,
      expand_top: margins.top,
      expand_bottom: margins.bottom,
      auto_crop: false,
      enable_safety_checker: true,
      output_format: "jpeg",
    });
  }

  if (request.type === "image_generate") {
    if (provider === "fal") {
      const submission = buildFalOrdinaryImageSubmission(request.request);
      return spec("fal-image", submission.endpoint, submission.input);
    }
    if (provider === "apimart") {
      if (canApimartMidjourneyExecuteModel(request.request.model)) {
        return spec(
          "apimart-midjourney",
          "v1/midjourney/generations",
          buildApimartMidjourneyBody(request.request),
        );
      }
      return spec(
        "apimart-image",
        "v1/images/generations",
        buildApimartImageGenerationBody(request.request),
      );
    }
  }

  if (request.type === "image_inpaint" && provider === "apimart") {
    return spec("apimart-image", "v1/images/generations", buildApimartInpaintBody(request.request));
  }

  if (request.type === "video_generate" && isCatalogVideoModelId(request.request.model)) {
    if (provider !== "apimart") {
      throw new Error("Catalog video models are only supported by APIMart");
    }
    if (!getValidatedCatalogVideoModel(request.request.model, options.tariffs)) {
      throw new Error(`Catalog video model ${request.request.model} is unavailable`);
    }
    return spec(
      "apimart-video",
      "v1/videos/generations",
      buildApimartVideoGenerationBody(
        request.request,
        {
          referenceImageUrls: request.request.referenceImages,
          referenceAssets: request.request.referenceAssets,
          startImageUrl: request.request.startImage,
          endImageUrl: request.request.endImage,
        },
        { ...options, ignoreExecutionSpec: true },
      ),
    );
  }

  if (
    request.type === "video_generate" &&
    provider === "fal" &&
    request.request.model === MUSE_VIDEO_2_MODEL_ID
  ) {
    const { endpoint, input } = buildMuseVideo2FalRequest(request.request);
    return spec("fal-video", endpoint, input);
  }

  if (request.type === "video_generate" && provider === "apimart") {
    return spec(
      "apimart-video",
      "v1/videos/generations",
      buildApimartVideoGenerationBody(request.request, {
        referenceImageUrls: request.request.referenceImages,
        referenceVideoUrls: request.request.referenceVideos,
        referenceAudioUrls: request.request.referenceAudios,
        referenceAssets: request.request.referenceAssets,
        startImageUrl: request.request.startImage,
        endImageUrl: request.request.endImage,
      }),
    );
  }

  if (
    request.type === "video_edit" &&
    provider === "fal" &&
    request.request.model === "fal-ai/seedvr/upscale/video"
  ) {
    const { endpoint, input } = falVideoEditSubmission(request.request);
    return spec("fal-video", endpoint, input);
  }
  if (request.type === "video_edit" && provider === "apimart") {
    return spec(
      "apimart-video",
      "v1/videos/generations",
      buildApimartVideoEditBody(request.request, {
        videoUrl: request.request.videoUrl,
        referenceImageUrls: request.request.referenceImages,
      }),
    );
  }

  if (request.type === "image_upscale") {
    if (provider === "apimart" && request.request.engine === "nano-banana-3") {
      return spec(
        "apimart-image",
        "v1/images/generations",
        buildApimartNanoBanana3UpscaleBody({
          imageData: request.request.imageData,
          targetResolution: request.request.targetResolution ?? "4K",
        }),
      );
    }
    if (provider === "fal" && request.request.engine !== "nano-banana-3") {
      return spec("fal-tool-image", "fal-ai/seedvr/upscale/image", {
        image_url: request.request.imageData,
        upscale_mode: "factor",
        upscale_factor: request.request.upscaleFactor === "x4" ? 4 : 2,
        output_format: "png",
      });
    }
  }

  if (request.type === "image_background_remove" && provider === "fal") {
    return spec("fal-tool-image", "fal-ai/bria/background/remove", {
      image_url: request.request.imageData,
    });
  }

  if (request.type === "image_vectorize" && provider === "fal") {
    return spec("fal-tool-image", "fal-ai/recraft/vectorize", {
      image_url: request.request.imageData,
    });
  }

  if (request.type === "image_decompose") {
    const model = request.request.model ?? NANO_BANANA_3_MODEL_ID;
    if (provider === "apimart" && model === "nano-banana-3") {
      return spec(
        "apimart-decompose",
        "v1/images/generations",
        buildApimartNanoBanana3DecomposeBody({
          imageUrl: request.request.imageUrl,
          prompt: request.request.prompt,
          mode: request.request.mode,
        }),
      );
    }
    if (provider === "apimart" && model === "seedream-5-pro") {
      return spec(
        "apimart-decompose",
        "v1/images/generations",
        buildSeedreamLayerizeBody(request.request),
      );
    }
    if (provider === "fal" && model === "bria-ad-delayer") {
      return spec("fal-decompose", "bria/ad-delayer", {
        image_url: request.request.imageUrl,
        text_mode: request.request.textMode ?? "svg",
      });
    }
  }

  throw new Error("Unsupported Workflow generation capability");
}
