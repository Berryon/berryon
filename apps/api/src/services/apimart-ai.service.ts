import {
  type AIModel,
  type AspectRatio,
  countVideoReferenceImages,
  findProviderForModel,
  getImageModelConfig,
  type ImageSize,
  isCatalogVideoModelId,
  NANO_BANANA_3_MODEL_ID,
  quoteFixedOperationMicroUsd,
  quoteImageMicroUsd,
  quoteVideoMicroUsd,
  resolveImageOutputCount,
  type VideoModel,
  type VideoResolution,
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
import { getActiveApimartCredentials } from "../lib/media-byok-context";
import { isSelfHostMode } from "../lib/self-host-mode";
import { unpackGeneratedArtwork } from "../lib/unpack-generated-artwork";
import type { IAIService } from "./types";

/**
 * APIMart service for registered image, Inpaint, decomposition and video tasks.
 * Unsupported tools stay explicit; no silent supplier fallback.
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
    if (params.editableSvg && params.model === NANO_BANANA_3_MODEL_ID) {
      const startedAt = Date.now();
      const svgResult = await this.getAdapter().generateSvgArtwork(params);
      const unpacked = await unpackGeneratedArtwork(svgResult.svgText);
      const totalDurationMs = Date.now() - startedAt;
      return {
        images: unpacked.layers.map((layer) => ({ ...layer, durationMs: totalDurationMs })),
        totalDurationMs,
        providerRequestId: svgResult.providerRequestId,
      };
    }
    return this.getAdapter().generateImages(params);
  }

  async inpaintImage(params: InpaintImageParams): Promise<GenerateImageResult> {
    return this.getAdapter().inpaintImage(params);
  }

  async angleImage(_params: AngleImageParams): Promise<GenerateImageResult> {
    throw new Error("Multi-angle requires the fal.ai provider");
  }

  async expandImage(_params: ExpandImageParams): Promise<GenerateImageResult> {
    throw new Error("Image expand is not supported by the APIMart provider");
  }

  async upscaleImage(params: UpscaleImageParams): Promise<UpscaleImageResult> {
    if (params.engine === "nano-banana-3") {
      return this.getAdapter().upscaleImage(params);
    }
    throw new Error("Upscaling is not supported by the APIMart provider");
  }

  async removeBackground(_params: RemoveBackgroundParams): Promise<RemoveBackgroundResult> {
    throw new Error("Background removal is not supported by the APIMart provider");
  }

  async vectorizeImage(_params: VectorizeImageParams): Promise<VectorizeImageResult> {
    throw new Error("Image vectorization is not supported by the APIMart provider");
  }

  async decomposeImage(params: {
    imageUrl: string;
    numLayers?: number;
    mode?: import("@repo/shared").DecomposeProcessingMode;
    model?: import("@repo/shared").DecomposeModel;
    prompt?: string;
    strategy?: "nano-banana-3" | "seedream-layerize" | "qwen-layered";
    onProviderRequestId?: (requestId: string) => void;
  }): ReturnType<IAIService["decomposeImage"]> {
    if (params.strategy === "qwen-layered") {
      throw new Error("Qwen layer decomposition is not supported by the APIMart provider");
    }
    if (params.model === "seedream-5-pro" || params.strategy === "seedream-layerize") {
      const { decomposeImageViaApimart } = await import("../lib/decompose");
      return decomposeImageViaApimart(params);
    }
    const { decomposeImageViaNanoBanana3 } = await import("../lib/decompose");
    return decomposeImageViaNanoBanana3(params);
  }

  async generateVideo(params: GenerateVideoParams): Promise<GenerateVideoResult> {
    return this.getVideoAdapter().generateVideo(params);
  }

  async editVideo(params: EditVideoParams): Promise<GenerateVideoResult> {
    return this.getVideoAdapter().editVideo(params);
  }

  estimateMicroUsd(params: GenerateImageParams): number {
    const modelId = (params.model || "nano-banana-2") as AIModel;
    const outputCount = resolveImageOutputCount(
      getImageModelConfig(modelId),
      params.numberOfImages || 1,
    );
    return quoteImageMicroUsd({
      modelId,
      imageSize: (params.imageSize || "1K") as ImageSize,
      numberOfImages: outputCount,
      referenceImageCount: params.referenceImages?.length ?? 0,
      quality: params.quality,
      aspectRatio: params.aspectRatio as AspectRatio | undefined,
      width: params.width,
      height: params.height,
      outputFormat: params.outputFormat,
      frameCount: params.frameCount,
      editableSvg: params.editableSvg,
      longImage: params.longImage,
    }).microUsd;
  }

  estimateInpaintMicroUsd(): number {
    return quoteFixedOperationMicroUsd("image-edit").microUsd;
  }

  estimateUpscaleMicroUsd(): number {
    return quoteFixedOperationMicroUsd("image-upscale").microUsd;
  }

  estimateRemoveBackgroundMicroUsd(): number {
    return quoteFixedOperationMicroUsd("background-remove").microUsd;
  }

  estimateVideoMicroUsd(params: GenerateVideoParams): number {
    const modelId = (params.model || "veo-3.1-fast-generate-preview") as VideoModel;
    return quoteVideoMicroUsd({
      modelId,
      duration: params.duration || (isCatalogVideoModelId(modelId) ? undefined : 5),
      resolution: params.resolution as VideoResolution | undefined,
      referenceImageCount: countVideoReferenceImages({
        ...params,
        referenceImages:
          params.referenceImages ?? (params.referenceImage ? [params.referenceImage] : undefined),
      }),
      referenceVideoSeconds: params.referenceVideoSeconds,
    }).microUsd;
  }

  isConfigured(): boolean {
    return Boolean(getActiveApimartCredentials().apiKey);
  }

  canExecuteModel(modelId: string): boolean {
    if (!this.isConfigured()) return false;
    const supported =
      modelId === "gpt-image-2-official" ||
      canApimartExecuteImageModel(modelId) ||
      canApimartMidjourneyExecuteModel(modelId) ||
      canApimartExecuteVideoModel(modelId);
    return isSelfHostMode() ? supported : findProviderForModel(modelId) === "apimart" && supported;
  }

  private getAdapter(): ApimartImageGenerationAdapter {
    const { apiKey, baseUrl } = getActiveApimartCredentials();
    if (!apiKey) {
      throw new Error("APIMart is not configured. Please set APIMART_API_KEY.");
    }
    if (apiKey === env.APIMART_API_KEY && baseUrl === env.APIMART_BASE_URL) {
      if (!this.adapter) {
        this.adapter = new ApimartImageGenerationAdapter({ apiKey, baseUrl });
      }
      return this.adapter;
    }
    return new ApimartImageGenerationAdapter({ apiKey, baseUrl });
  }

  private getMidjourneyAdapter(): ApimartMidjourneyAdapter {
    const { apiKey, baseUrl } = getActiveApimartCredentials();
    if (!apiKey) {
      throw new Error("APIMart is not configured. Please set APIMART_API_KEY.");
    }
    if (apiKey === env.APIMART_API_KEY && baseUrl === env.APIMART_BASE_URL) {
      if (!this.midjourneyAdapter) {
        this.midjourneyAdapter = new ApimartMidjourneyAdapter({ apiKey, baseUrl });
      }
      return this.midjourneyAdapter;
    }
    return new ApimartMidjourneyAdapter({ apiKey, baseUrl });
  }

  private getVideoAdapter(): ApimartVideoGenerationAdapter {
    const { apiKey, baseUrl } = getActiveApimartCredentials();
    if (!apiKey) {
      throw new Error("APIMart is not configured. Please set APIMART_API_KEY.");
    }
    if (apiKey === env.APIMART_API_KEY && baseUrl === env.APIMART_BASE_URL) {
      if (!this.videoAdapter) {
        this.videoAdapter = new ApimartVideoGenerationAdapter({ apiKey, baseUrl });
      }
      return this.videoAdapter;
    }
    return new ApimartVideoGenerationAdapter({ apiKey, baseUrl });
  }
}

export function createApimartAIService(): IAIService {
  return new ApimartAIService();
}
