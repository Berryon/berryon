import {
  type AIModel,
  type AspectRatio,
  type ImageSize,
  type VideoModel,
  type VideoResolution,
  findProviderForModel,
  getImageModelConfig,
  quoteFixedOperationCredits,
  quoteImageCredits,
  quoteVideoCredits,
  resolveImageOutputCount,
} from "@repo/shared";
import { env } from "../env";
import {
  ApimartImageGenerationAdapter,
  canApimartExecuteModel as canApimartExecuteImageModel,
} from "../lib/apimart-image-adapter";
import {
  ApimartMidjourneyAdapter,
  canApimartMidjourneyExecuteModel,
} from "../lib/apimart-midjourney-adapter";
import {
  ApimartVideoGenerationAdapter,
  canApimartExecuteVideoModel,
} from "../lib/apimart-video-adapter";
import type {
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
} from "../lib/generation-types";
import type { UpscaleImageParams, UpscaleImageResult } from "../lib/generation-types";
import type { IAIService } from "./types";

/**
 * APIMart service. Only image generation is wired initially; unsupported
 * operations stay explicit so registry routing cannot silently use the wrong
 * supplier for tools like inpaint/upscale/video.
 */
export class ApimartAIService implements IAIService {
  private adapter: ApimartImageGenerationAdapter | null = null;
  private midjourneyAdapter: ApimartMidjourneyAdapter | null = null;
  private videoAdapter: ApimartVideoGenerationAdapter | null = null;

  async generateImage(params: GenerateImageParams): Promise<GenerateImageResult> {
    const result = await this.generateImages(params);
    if (result.images.length === 0) {
      throw new Error("No images generated");
    }
    return result.images[0];
  }

  async generateImages(params: GenerateImageParams): Promise<GenerateMultipleImagesResult> {
    if (params.model && canApimartMidjourneyExecuteModel(params.model)) {
      return this.getMidjourneyAdapter().generateImages(params);
    }
    return this.getAdapter().generateImages(params);
  }

  async inpaintImage(_params: InpaintImageParams): Promise<GenerateImageResult> {
    throw new Error("Inpainting is not supported by the APIMart provider");
  }

  async expandImage(_params: ExpandImageParams): Promise<GenerateImageResult> {
    throw new Error("Image expand is not supported by the APIMart provider");
  }

  async upscaleImage(_params: UpscaleImageParams): Promise<UpscaleImageResult> {
    throw new Error("Upscaling is not supported by the APIMart provider");
  }

  async removeBackground(_params: RemoveBackgroundParams): Promise<RemoveBackgroundResult> {
    throw new Error("Background removal is not supported by the APIMart provider");
  }

  async decomposeImage(params: {
    imageUrl: string;
    numLayers?: number;
    mode?: import("@repo/shared").DecomposeProcessingMode;
    strategy?: "seedream-layerize" | "qwen-layered";
    onProviderRequestId?: (requestId: string) => void;
  }): ReturnType<IAIService["decomposeImage"]> {
    if (params.strategy === "qwen-layered") {
      throw new Error("Qwen layer decomposition is not supported by the APIMart provider");
    }
    const { decomposeImageViaApimart } = await import("../lib/decompose");
    return decomposeImageViaApimart(params);
  }

  async generateVideo(params: GenerateVideoParams): Promise<GenerateVideoResult> {
    return this.getVideoAdapter().generateVideo(params);
  }

  async editVideo(params: EditVideoParams): Promise<GenerateVideoResult> {
    return this.getVideoAdapter().editVideo(params);
  }

  estimateCredits(params: GenerateImageParams): number {
    const modelId = (params.model || "nano-banana-2") as AIModel;
    const outputCount = resolveImageOutputCount(
      getImageModelConfig(modelId),
      params.numberOfImages || 1,
    );
    return quoteImageCredits({
      modelId,
      imageSize: (params.imageSize || "1K") as ImageSize,
      numberOfImages: outputCount,
      quality: params.quality,
      aspectRatio: params.aspectRatio as AspectRatio | undefined,
      width: params.width,
      height: params.height,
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

  estimateVideoCredits(params: GenerateVideoParams): number {
    return quoteVideoCredits({
      modelId: (params.model || "veo-3.1-fast-generate-preview") as VideoModel,
      duration: params.duration || 5,
      resolution: params.resolution as VideoResolution | undefined,
    }).finalCredits;
  }

  isConfigured(): boolean {
    return Boolean(env.APIMART_API_KEY);
  }

  canExecuteModel(modelId: string): boolean {
    if (!this.isConfigured()) return false;
    return (
      findProviderForModel(modelId) === "apimart" &&
      (canApimartExecuteImageModel(modelId) ||
        canApimartMidjourneyExecuteModel(modelId) ||
        canApimartExecuteVideoModel(modelId))
    );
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

  private getMidjourneyAdapter(): ApimartMidjourneyAdapter {
    if (!env.APIMART_API_KEY) {
      throw new Error("APIMart is not configured. Please set APIMART_API_KEY.");
    }
    if (!this.midjourneyAdapter) {
      this.midjourneyAdapter = new ApimartMidjourneyAdapter({
        apiKey: env.APIMART_API_KEY,
        baseUrl: env.APIMART_BASE_URL,
      });
    }
    return this.midjourneyAdapter;
  }

  private getVideoAdapter(): ApimartVideoGenerationAdapter {
    if (!env.APIMART_API_KEY) {
      throw new Error("APIMart is not configured. Please set APIMART_API_KEY.");
    }
    if (!this.videoAdapter) {
      this.videoAdapter = new ApimartVideoGenerationAdapter({
        apiKey: env.APIMART_API_KEY,
        baseUrl: env.APIMART_BASE_URL,
      });
    }
    return this.videoAdapter;
  }
}

export function createApimartAIService(): IAIService {
  return new ApimartAIService();
}
