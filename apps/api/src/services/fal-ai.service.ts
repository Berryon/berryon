/**
 * fal.ai Service Implementation
 * Wraps fal-ai.ts functions into an injectable service
 */

import { calculateImageCredits, getProviderForModel, getVideoModelConfig } from "@repo/shared";
import type { AIModel, ImageSize, VideoModel } from "@repo/shared";
import {
  generateFalImages,
  generateFalVideo,
  inpaintFalImage,
  isFalConfigured,
} from "../lib/fal-ai";
import type {
  GenerateImageParams,
  GenerateImageResult,
  GenerateMultipleImagesResult,
  GenerateVideoParams,
  GenerateVideoResult,
  InpaintImageParams,
} from "../lib/gemini-ai";
import type { UpscaleImageParams, UpscaleImageResult } from "../lib/imagen-upscale";
import type { IAIService } from "./types";

/**
 * fal.ai service — supports image generation and inpainting.
 * Upscale and video throw errors (handled by CompositeAIService routing).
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

  async inpaintImage(params: InpaintImageParams): Promise<GenerateImageResult> {
    return inpaintFalImage(params);
  }

  async upscaleImage(_params: UpscaleImageParams): Promise<UpscaleImageResult> {
    throw new Error("Upscaling is not supported by fal.ai provider");
  }

  estimateCredits(params: GenerateImageParams): number {
    return calculateImageCredits(
      (params.model || "nano-banana-2") as AIModel,
      (params.imageSize || "1K") as ImageSize,
      params.numberOfImages || 1,
    );
  }

  estimateInpaintCredits(): number {
    return 60;
  }

  estimateUpscaleCredits(): number {
    throw new Error("Upscaling is not supported by fal.ai provider");
  }

  async generateVideo(params: GenerateVideoParams): Promise<GenerateVideoResult> {
    return generateFalVideo(params);
  }

  estimateVideoCredits(params: GenerateVideoParams): number {
    const model = (params.model || "kling-v3-pro") as VideoModel;
    const config = getVideoModelConfig(model);
    return config?.credits ?? 300;
  }

  isConfigured(): boolean {
    return isFalConfigured();
  }

  canExecuteModel(modelId: string): boolean {
    return this.isConfigured() && getProviderForModel(modelId) === "fal";
  }
}

export function createFalAIService(): IAIService {
  return new FalAIService();
}
