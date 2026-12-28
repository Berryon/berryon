/**
 * Service Interfaces for Dependency Injection
 * These interfaces allow for easy mocking in tests
 */

import type {
  DecomposeModel,
  DecomposeProcessingMode,
  DecomposeTextMode,
  LayerMetadata,
} from "@repo/shared";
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
import type {
  PresignedUploadResult,
  R2HeadObjectResult,
  UploadOptions,
  UploadResult,
} from "../lib/r2";

/**
 * AI Service Interface (provider-agnostic)
 */
export interface IAIService {
  generateImage(params: GenerateImageParams): Promise<GenerateImageResult>;
  generateImages(params: GenerateImageParams): Promise<GenerateMultipleImagesResult>;
  inpaintImage(params: InpaintImageParams): Promise<GenerateImageResult>;
  angleImage(params: AngleImageParams): Promise<GenerateImageResult>;
  expandImage(params: ExpandImageParams): Promise<GenerateImageResult>;
  upscaleImage(params: UpscaleImageParams): Promise<UpscaleImageResult>;
  removeBackground(params: RemoveBackgroundParams): Promise<RemoveBackgroundResult>;
  vectorizeImage(params: VectorizeImageParams): Promise<VectorizeImageResult>;
  estimateMicroUsd(params: GenerateImageParams): number;
  estimateInpaintMicroUsd(): number;
  estimateUpscaleMicroUsd(): number;
  estimateRemoveBackgroundMicroUsd(): number;
  decomposeImage(params: {
    imageUrl: string;
    numLayers?: number;
    mode?: DecomposeProcessingMode;
    model?: DecomposeModel;
    textMode?: DecomposeTextMode;
    prompt?: string;
    strategy?: "nano-banana-3" | "seedream-layerize" | "qwen-layered";
    onProviderRequestId?: (requestId: string) => void;
  }): Promise<{
    layers: Array<{
      type: "background" | "subject";
      imageData: Buffer;
      mimeType: string;
      index: number;
      bbox: { x: number; y: number; w: number; h: number };
      quality?: {
        alphaCoverage: number;
        bboxArea: number;
      };
      name?: string;
      description?: string;
      metadata?: Pick<
        LayerMetadata,
        "editable" | "hidden" | "zOrder" | "pairId" | "canvasSize" | "layoutBounds"
      >;
    }>;
    totalDurationMs: number;
    providerRequestId?: string;
    strategy?: "nano-banana-3" | "seedream-layerize" | "qwen-layered" | "bria-ad-delayer";
    timings?: {
      decompositionMs: number;
      postprocessMs: number;
      backgroundUpscaleMs: number;
    };
  }>;
  generateVideo(params: GenerateVideoParams): Promise<GenerateVideoResult>;
  editVideo(params: EditVideoParams): Promise<GenerateVideoResult>;
  estimateVideoMicroUsd(params: GenerateVideoParams): number;
  isConfigured(): boolean;
  canExecuteModel(modelId: string): boolean;
}

/**
 * R2 Storage Service Interface
 */
export interface IR2Service {
  upload(options: UploadOptions): Promise<UploadResult>;
  delete(key: string): Promise<void>;
  deleteMany?(keys: readonly string[]): Promise<void>;
  generateImageKey(userId: string, projectId: string, contentType: string): string;
  generateProjectlessImageKey(userId: string, taskId: string, contentType: string): string;
  generateUploadedVideoKey(userId: string, projectId: string, contentType: string): string;
  generatePresignedUploadUrl(
    key: string,
    contentType: string,
    expiresIn?: number,
    contentLength?: number,
  ): Promise<PresignedUploadResult>;
  readBytes(key: string, maxBytes: number): Promise<Buffer>;
  headObject(key: string): Promise<R2HeadObjectResult | null>;
  copyObject(sourceKey: string, destinationKey: string): Promise<string>;
  generateAssetKey(userId: string, ext: string): string;
  isConfigured(): boolean;
}

/**
 * Service context type for Hono c.var
 */
export interface ServiceContext {
  aiService: IAIService;
  r2Service: IR2Service;
}

/**
 * Extend Hono's Variables type
 */
declare module "hono" {
  interface ContextVariableMap extends ServiceContext {}
}
