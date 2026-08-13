/**
 * Composite AI Service
 * Routes every operation to a provider derived from the central registries.
 * Request-shape exceptions stay explicit here so unsupported provider shapes
 * do not turn into silent fallbacks. Unknown model IDs or a
 * required-but-unconfigured provider both throw with a clear message.
 */

import { findProviderForModel } from "@repo/shared";
import { getDefaultExpandModelId } from "../lib/expand-model";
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
} from "../lib/gemini-ai";
import { shouldUseFalForSeedream45 } from "../lib/image-provider-routing";
import type { UpscaleImageParams, UpscaleImageResult } from "../lib/imagen-upscale";
import type { IAIService } from "./types";

// Model IDs wired for each tool operation. Sourced from the registry so
// "what runs bg_remove?" is answered in exactly one place.
const UPSCALE_TOOL_MODEL_ID = "fal-ai/seedvr/upscale/image";
const BG_REMOVE_TOOL_MODEL_ID = "bria-rmbg-2.0";
const INPAINT_TOOL_MODEL_ID = "fal-ai/nano-banana-2/edit";

// Default models used when a caller omits the `model` field on image/video
// params. Matches the legacy defaults inside gemini-ai.ts / fal-ai.ts so
// routing stays consistent after this refactor.
const DEFAULT_IMAGE_MODEL = "nano-banana-2";
const DEFAULT_VIDEO_MODEL = "kling-v3-pro";
const DEFAULT_VIDEO_EDIT_MODEL = "happy-horse";

export class CompositeAIService implements IAIService {
  constructor(
    private vertex: IAIService,
    private fal: IAIService | null,
    private apimart: IAIService | null = null,
  ) {}

  /**
   * Resolve the provider leaf service for a given model ID. Throws if the
   * model isn't registered or the selected provider isn't configured —
   * callers should treat both as MODEL_PROVIDER_UNAVAILABLE.
   */
  private resolveForModel(modelId: string): IAIService {
    const provider = findProviderForModel(modelId);
    if (!provider) {
      throw new Error(`Unknown model ID "${modelId}" — not in any registry`);
    }
    if (provider === "fal") {
      if (!this.fal?.isConfigured()) {
        throw new Error(`Model "${modelId}" requires fal.ai, but FAL_KEY is not configured`);
      }
      return this.fal;
    }
    if (provider === "apimart") {
      if (!this.apimart?.isConfigured()) {
        throw new Error(
          `Model "${modelId}" requires APIMart, but APIMART_API_KEY is not configured`,
        );
      }
      return this.apimart;
    }
    if (!this.vertex.isConfigured()) {
      throw new Error(
        `Model "${modelId}" requires Vertex AI, but GOOGLE_VERTEX_PROJECT is not configured`,
      );
    }
    return this.vertex;
  }

  private resolveForImageRequest(params: GenerateImageParams): IAIService {
    const modelId = params.model ?? DEFAULT_IMAGE_MODEL;
    if (!shouldUseFalForSeedream45(params)) {
      return this.resolveForModel(modelId);
    }
    if (!this.fal?.isConfigured()) {
      throw new Error(`Model "${modelId}" request requires fal.ai, but FAL_KEY is not configured`);
    }
    return this.fal;
  }

  async generateImage(params: GenerateImageParams): Promise<GenerateImageResult> {
    return this.resolveForImageRequest(params).generateImage(params);
  }

  async generateImages(params: GenerateImageParams): Promise<GenerateMultipleImagesResult> {
    return this.resolveForImageRequest(params).generateImages(params);
  }

  async inpaintImage(params: InpaintImageParams): Promise<GenerateImageResult> {
    return this.resolveForModel(INPAINT_TOOL_MODEL_ID).inpaintImage(params);
  }

  async expandImage(params: ExpandImageParams): Promise<GenerateImageResult> {
    const modelId = params.providerModel ?? getDefaultExpandModelId();
    return this.resolveForModel(modelId).expandImage({ ...params, providerModel: modelId });
  }

  async upscaleImage(params: UpscaleImageParams): Promise<UpscaleImageResult> {
    return this.resolveForModel(UPSCALE_TOOL_MODEL_ID).upscaleImage(params);
  }

  async decomposeImage(params: {
    imageUrl: string;
    numLayers?: number;
    mode?: import("@repo/shared").DecomposeProcessingMode;
    strategy?: "seedream-layerize" | "qwen-layered";
    onProviderRequestId?: (requestId: string) => void;
  }) {
    if (!this.fal) {
      throw new Error("Layer decomposition requires fal.ai provider, which is not configured");
    }
    return this.fal.decomposeImage(params);
  }

  estimateCredits(params: GenerateImageParams): number {
    return this.resolveForImageRequest(params).estimateCredits(params);
  }

  estimateInpaintCredits(): number {
    return this.resolveForModel(INPAINT_TOOL_MODEL_ID).estimateInpaintCredits();
  }

  estimateUpscaleCredits(): number {
    return this.resolveForModel(UPSCALE_TOOL_MODEL_ID).estimateUpscaleCredits();
  }

  async removeBackground(params: RemoveBackgroundParams): Promise<RemoveBackgroundResult> {
    return this.resolveForModel(BG_REMOVE_TOOL_MODEL_ID).removeBackground(params);
  }

  estimateRemoveBackgroundCredits(): number {
    return this.resolveForModel(BG_REMOVE_TOOL_MODEL_ID).estimateRemoveBackgroundCredits();
  }

  async generateVideo(params: GenerateVideoParams): Promise<GenerateVideoResult> {
    return this.resolveForModel(params.model ?? DEFAULT_VIDEO_MODEL).generateVideo(params);
  }

  async editVideo(params: EditVideoParams): Promise<GenerateVideoResult> {
    return this.resolveForModel(params.model ?? DEFAULT_VIDEO_EDIT_MODEL).editVideo(params);
  }

  estimateVideoCredits(params: GenerateVideoParams): number {
    return this.resolveForModel(params.model ?? DEFAULT_VIDEO_MODEL).estimateVideoCredits(params);
  }

  isConfigured(): boolean {
    return (
      this.vertex.isConfigured() ||
      (this.fal?.isConfigured() ?? false) ||
      (this.apimart?.isConfigured() ?? false)
    );
  }

  canExecuteModel(modelId: string): boolean {
    const provider = findProviderForModel(modelId);
    if (!provider) return false;
    if (provider === "fal") return this.fal?.canExecuteModel(modelId) ?? false;
    if (provider === "apimart") return this.apimart?.canExecuteModel(modelId) ?? false;
    return this.vertex.canExecuteModel(modelId);
  }

  canExecuteProvider(provider: "vertex" | "fal" | "apimart"): boolean {
    if (provider === "fal") return this.fal?.isConfigured() ?? false;
    if (provider === "apimart") return this.apimart?.isConfigured() ?? false;
    return this.vertex.isConfigured();
  }
}
