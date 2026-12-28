/**
 * fal.ai Service Implementation
 * Wraps fal-ai.ts functions into an injectable service
 */

import type { AIModel, AspectRatio, ImageSize, VideoModel } from "@repo/shared";
import {
  findProviderForModel,
  MUSE_VIDEO_2_MODEL_ID,
  quoteFixedOperationMicroUsd,
  quoteImageMicroUsd,
  quoteVideoMicroUsd,
} from "@repo/shared";
import {
  angleFalImage,
  editFalVideo,
  expandFalImage,
  generateFalImages,
  generateFalVideo,
  isFalConfigured,
  removeFalBackground,
  upscaleFalImage,
  vectorizeFalImage,
} from "../lib/fal-ai";
import { canFalExecuteImageModel, canFalExecuteVideoModel } from "../lib/fal-ai-utils";
import type {
  AngleImageParams,
  EditVideoParams,
  ExpandImageParams,
  GenerateImageParams,
  GenerateImageResult,
  GenerateMultipleImagesResult,
  GenerateVideoParams,
  GenerateVideoResult,
  InpaintImageParams,
  RemoveBackgroundParams,
  RemoveBackgroundResult,
  UpscaleImageParams,
  UpscaleImageResult,
  VectorizeImageParams,
  VectorizeImageResult,
} from "../lib/generation-types";
import { isSelfHostMode } from "../lib/self-host-mode";
import type { IAIService } from "./types";

/**
 * fal.ai service — supports image generation, background removal,
 * upscale (clarity-upscaler), and video.
 */
export class FalAIService implements IAIService {
  async generateImage(params: GenerateImageParams): Promise<GenerateImageResult> {
    const result = await this.generateImages(params);
    if (result.images.length === 0) {
      throw new Error("No images generated");
    }
    return result.images[0];
  }

  async generateImages(params: GenerateImageParams): Promise<GenerateMultipleImagesResult> {
    return generateFalImages(params);
  }

  async inpaintImage(_params: InpaintImageParams): Promise<GenerateImageResult> {
    throw new Error("Inpaint requires the APIMart provider");
  }

  async angleImage(params: AngleImageParams): Promise<GenerateImageResult> {
    return angleFalImage(params);
  }

  async expandImage(params: ExpandImageParams): Promise<GenerateImageResult> {
    return expandFalImage(params);
  }

  async decomposeImage(
    params: Parameters<IAIService["decomposeImage"]>[0],
  ): ReturnType<IAIService["decomposeImage"]> {
    if (params.model === "bria-ad-delayer") {
      const { decomposeImageViaBria } = await import("../lib/bria-decompose");
      return decomposeImageViaBria(params);
    }
    if (params.strategy !== "qwen-layered") {
      throw new Error("Seedream layer decomposition is not supported by the fal.ai provider");
    }
    const { decomposeImageViaQwen } = await import("../lib/decompose");
    return decomposeImageViaQwen(params);
  }

  async upscaleImage(params: UpscaleImageParams): Promise<UpscaleImageResult> {
    return upscaleFalImage(params);
  }

  estimateMicroUsd(params: GenerateImageParams): number {
    return quoteImageMicroUsd({
      modelId: (params.model || "nano-banana-2") as AIModel,
      imageSize: (params.imageSize || "1K") as ImageSize,
      numberOfImages: params.numberOfImages || 1,
      referenceImageCount: params.referenceImages?.length ?? 0,
      quality: params.quality,
      aspectRatio: params.aspectRatio as AspectRatio | undefined,
      width: params.width,
      height: params.height,
      longImage: params.longImage,
      outputFormat: params.outputFormat,
      frameCount: params.frameCount,
      editableSvg: params.editableSvg,
    }).microUsd;
  }

  estimateInpaintMicroUsd(): number {
    return quoteFixedOperationMicroUsd("image-edit").microUsd;
  }

  estimateUpscaleMicroUsd(): number {
    // Dynamic pricing lives on the route (depends on input size + factor).
    // This fallback returns the minimum bill to keep the interface contract.
    return quoteFixedOperationMicroUsd("image-upscale").microUsd;
  }

  async removeBackground(params: RemoveBackgroundParams): Promise<RemoveBackgroundResult> {
    return removeFalBackground(params);
  }

  async vectorizeImage(params: VectorizeImageParams): Promise<VectorizeImageResult> {
    return vectorizeFalImage(params);
  }

  estimateRemoveBackgroundMicroUsd(): number {
    return quoteFixedOperationMicroUsd("background-remove").microUsd;
  }

  async generateVideo(params: GenerateVideoParams): Promise<GenerateVideoResult> {
    return generateFalVideo(params);
  }

  async editVideo(params: EditVideoParams): Promise<GenerateVideoResult> {
    return editFalVideo(params);
  }

  estimateVideoMicroUsd(params: GenerateVideoParams): number {
    const quote = quoteVideoMicroUsd({
      modelId: (params.model || "kling-v3-pro") as VideoModel,
      duration: params.duration,
      resolution: params.resolution,
      referenceVideoSeconds: params.referenceVideoSeconds,
    });
    return params.model === MUSE_VIDEO_2_MODEL_ID && isSelfHostMode()
      ? quote.supplierMicroUsd
      : quote.microUsd;
  }

  isConfigured(): boolean {
    return isFalConfigured();
  }

  canExecuteModel(modelId: string): boolean {
    if (!this.isConfigured()) return false;
    if (isSelfHostMode()) {
      return (
        findProviderForModel(modelId) === "fal" ||
        canFalExecuteImageModel(modelId) ||
        canFalExecuteVideoModel(modelId)
      );
    }
    // Single source of truth: the registry. Unknown IDs throw, which surfaces
    // as "can't execute" without silently routing elsewhere.
    const provider = findProviderForModel(modelId);
    return provider === "fal";
  }
}

export function createFalAIService(): IAIService {
  return new FalAIService();
}
