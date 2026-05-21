import {
  type AIModel,
  type ImageSize,
  findProviderForModel,
  quoteFixedOperationCredits,
  quoteImageCredits,
} from "@repo/shared";
import { env } from "../env";
import {
  ApimartImageGenerationAdapter,
  canApimartExecuteModel,
} from "../lib/apimart-image-adapter";
import type {
  EditVideoParams,
  GenerateImageParams,
  GenerateImageResult,
  GenerateMultipleImagesResult,
  GenerateVideoParams,
  GenerateVideoResult,
  InpaintImageParams,
  RemoveBackgroundParams,
  RemoveBackgroundResult,
} from "../lib/gemini-ai";
import type { UpscaleImageParams, UpscaleImageResult } from "../lib/imagen-upscale";
import type { IAIService } from "./types";

/**
 * APIMart service. Only image generation is wired initially; unsupported
 * operations stay explicit so registry routing cannot silently use the wrong
 * supplier for tools like inpaint/upscale/video.
 */
export class ApimartAIService implements IAIService {
  private adapter: ApimartImageGenerationAdapter | null = null;

  async generateImage(params: GenerateImageParams): Promise<GenerateImageResult> {
    const result = await this.generateImages(params);
    if (result.images.length === 0) {
      throw new Error("No images generated");
    }
    return result.images[0];
  }

  async generateImages(params: GenerateImageParams): Promise<GenerateMultipleImagesResult> {
    return this.getAdapter().generateImages(params);
  }

  async inpaintImage(_params: InpaintImageParams): Promise<GenerateImageResult> {
    throw new Error("Inpainting is not supported by the APIMart provider");
  }

  async upscaleImage(_params: UpscaleImageParams): Promise<UpscaleImageResult> {
    throw new Error("Upscaling is not supported by the APIMart provider");
  }

  async removeBackground(_params: RemoveBackgroundParams): Promise<RemoveBackgroundResult> {
    throw new Error("Background removal is not supported by the APIMart provider");
  }

  async decomposeImage(_params: { imageUrl: string }): Promise<never> {
    throw new Error("Layer decomposition is not supported by the APIMart provider");
  }

  async generateVideo(_params: GenerateVideoParams): Promise<GenerateVideoResult> {
    throw new Error("Video generation is not supported by the APIMart provider");
  }

  async editVideo(_params: EditVideoParams): Promise<GenerateVideoResult> {
    throw new Error("Video editing is not supported by the APIMart provider");
  }

  estimateCredits(params: GenerateImageParams): number {
    return quoteImageCredits({
      modelId: (params.model || "nano-banana-2") as AIModel,
      imageSize: (params.imageSize || "1K") as ImageSize,
      numberOfImages: params.numberOfImages || 1,
    }).finalCredits;
  }

  estimateInpaintCredits(): number {
    return quoteFixedOperationCredits("image-edit").finalCredits;
  }

  estimateUpscaleCredits(): number {
    return quoteFixedOperationCredits("image-upscale").finalCredits;
  }

  estimateRemoveBackgroundCredits(): number {
    return quoteFixedOperationCredits("background-remove").finalCredits;
  }

  estimateVideoCredits(_params: GenerateVideoParams): number {
    throw new Error("Video generation is not supported by the APIMart provider");
  }

  isConfigured(): boolean {
    return Boolean(env.APIMART_API_KEY);
  }

  canExecuteModel(modelId: string): boolean {
    if (!this.isConfigured()) return false;
    return findProviderForModel(modelId) === "apimart" && canApimartExecuteModel(modelId);
  }

  private getAdapter(): ApimartImageGenerationAdapter {
    if (!env.APIMART_API_KEY) {
      throw new Error("APIMart is not configured. Please set APIMART_API_KEY.");
    }
    if (!this.adapter) {
      this.adapter = new ApimartImageGenerationAdapter({
        apiKey: env.APIMART_API_KEY,
        baseUrl: env.APIMART_BASE_URL,
      });
    }
    return this.adapter;
  }
}

export function createApimartAIService(): IAIService {
  return new ApimartAIService();
}
