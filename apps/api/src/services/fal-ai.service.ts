/**
 * fal.ai Service Implementation
 * Wraps fal-ai.ts functions into an injectable service
 */

import { calculateImageCredits } from "@repo/shared";
import type { AIModel, ImageSize } from "@repo/shared";
import { generateFalImages, isFalConfigured } from "../lib/fal-ai";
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
 * fal.ai service — currently supports image generation only.
 * Inpaint, upscale, and video throw errors (handled by CompositeAIService routing).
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
    throw new Error("Inpainting is not supported by fal.ai provider");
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
    throw new Error("Inpainting is not supported by fal.ai provider");
  }

  estimateUpscaleCredits(): number {
    throw new Error("Upscaling is not supported by fal.ai provider");
  }

  async generateVideo(_params: GenerateVideoParams): Promise<GenerateVideoResult> {
    throw new Error("Video generation is not yet supported by fal.ai provider");
  }

  estimateVideoCredits(_params: GenerateVideoParams): number {
    throw new Error("Video generation is not yet supported by fal.ai provider");
  }

  isConfigured(): boolean {
    return isFalConfigured();
  }
}

export function createFalAIService(): IAIService {
  return new FalAIService();
}
