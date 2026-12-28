/**
 * Composite AI Service
 * Routes every operation to a provider derived from the central registries.
 * Request-shape exceptions stay explicit here so unsupported provider shapes
 * do not turn into silent fallbacks. Unknown model IDs or a
 * required-but-unconfigured provider both throw with a clear message.
 */

import { ANGLE_MODEL_ID, findProviderForModel, isCatalogVideoModelId } from "@repo/shared";
import { getDefaultExpandModelId } from "../lib/expand-model";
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
import { shouldUseFalForSeedream45 } from "../lib/image-provider-routing";
import { getActiveMediaByok, preferPersonalFal } from "../lib/media-byok-context";
import { isSelfHostMode } from "../lib/self-host-mode";
import type { IAIService } from "./types";

// Model IDs wired for each tool operation. Sourced from the registry so
// "what runs bg_remove?" is answered in exactly one place.
const UPSCALE_TOOL_MODEL_ID = "fal-ai/seedvr/upscale/image";
const BG_REMOVE_TOOL_MODEL_ID = "bria-rmbg-2.0";
const VECTORIZE_TOOL_MODEL_ID = "fal-ai/recraft/vectorize";
const INPAINT_TOOL_MODEL_ID = "nano-banana-3";

// Default models used when a caller omits the `model` field on image/video
// params. Matches the legacy defaults inside generation-types.ts / fal-ai.ts so
// routing stays consistent after this refactor.
const DEFAULT_IMAGE_MODEL = "nano-banana-2";
const DEFAULT_VIDEO_MODEL = "kling-v3-pro";
const DEFAULT_VIDEO_EDIT_MODEL = "happy-horse";

export class CompositeAIService implements IAIService {
  constructor(
    private fal: IAIService | null,
    private apimart: IAIService | null = null,
  ) {}

  /**
   * Resolve the provider leaf service for a given model ID. Throws if the
   * model isn't registered or the selected provider isn't configured —
   * callers should treat both as MODEL_PROVIDER_UNAVAILABLE.
   */
  private resolveForModel(modelId: string, registeredOnly = false): IAIService {
    const provider = findProviderForModel(modelId);
    if (!provider) {
      throw new Error(`Unknown model ID "${modelId}": not in any registry`);
    }
    if (isSelfHostMode() && !registeredOnly) {
      const queued = getActiveMediaByok()?.taskProvider;
      if (queued) {
        const service = queued === "fal" ? this.fal : this.apimart;
        if (!service?.canExecuteModel(modelId)) {
          throw new Error(`Queued provider ${queued} is unavailable for model "${modelId}"`);
        }
        return service;
      }
      if (preferPersonalFal() && this.fal?.canExecuteModel(modelId)) return this.fal;
      if (this.apimart?.canExecuteModel(modelId)) {
        return this.apimart;
      }
      if (this.fal?.canExecuteModel(modelId)) {
        return this.fal;
      }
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
    throw new Error(`Model "${modelId}" is registered to an unsupported provider`);
  }

  private resolveForImageRequest(params: GenerateImageParams): IAIService {
    const modelId = params.model ?? DEFAULT_IMAGE_MODEL;
    if (isSelfHostMode()) {
      return this.resolveForModel(modelId);
    }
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
    const modelId = params.providerModel ?? INPAINT_TOOL_MODEL_ID;
    return this.resolveForModel(modelId, true).inpaintImage(params);
  }

  async angleImage(params: AngleImageParams): Promise<GenerateImageResult> {
    return this.resolveForModel(ANGLE_MODEL_ID, true).angleImage(params);
  }

  async expandImage(params: ExpandImageParams): Promise<GenerateImageResult> {
    const modelId = params.providerModel ?? getDefaultExpandModelId();
    return this.resolveForModel(modelId).expandImage({ ...params, providerModel: modelId });
  }

  async upscaleImage(params: UpscaleImageParams): Promise<UpscaleImageResult> {
    const modelId = params.engine === "nano-banana-3" ? "nano-banana-3" : UPSCALE_TOOL_MODEL_ID;
    return this.resolveForModel(modelId, true).upscaleImage(params);
  }

  async decomposeImage(params: Parameters<IAIService["decomposeImage"]>[0]) {
    if (params.model === "bria-ad-delayer" || params.strategy === "qwen-layered") {
      if (!this.fal?.isConfigured()) {
        throw new Error("Layer decomposition requires fal.ai, but FAL_KEY is not configured");
      }
      return this.fal.decomposeImage(params);
    }
    if (!this.apimart?.isConfigured()) {
      throw new Error(
        "Layer decomposition requires APIMart, but APIMART_API_KEY is not configured",
      );
    }
    return this.apimart.decomposeImage(params);
  }

  estimateMicroUsd(params: GenerateImageParams): number {
    return this.resolveForImageRequest(params).estimateMicroUsd(params);
  }

  estimateInpaintMicroUsd(): number {
    return this.resolveForModel(INPAINT_TOOL_MODEL_ID, true).estimateInpaintMicroUsd();
  }

  estimateUpscaleMicroUsd(): number {
    return this.resolveForModel(UPSCALE_TOOL_MODEL_ID).estimateUpscaleMicroUsd();
  }

  async removeBackground(params: RemoveBackgroundParams): Promise<RemoveBackgroundResult> {
    return this.resolveForModel(BG_REMOVE_TOOL_MODEL_ID).removeBackground(params);
  }

  async vectorizeImage(params: VectorizeImageParams): Promise<VectorizeImageResult> {
    return this.resolveForModel(VECTORIZE_TOOL_MODEL_ID).vectorizeImage(params);
  }

  estimateRemoveBackgroundMicroUsd(): number {
    return this.resolveForModel(BG_REMOVE_TOOL_MODEL_ID).estimateRemoveBackgroundMicroUsd();
  }

  async generateVideo(params: GenerateVideoParams): Promise<GenerateVideoResult> {
    if (params.model && isCatalogVideoModelId(params.model)) {
      const spec = params.executionSpec;
      if (spec?.adapterKind !== "apimart-video" || spec.endpoint !== "v1/videos/generations") {
        throw new Error("Catalog video task requires a compiled APIMart execution spec");
      }
      if (!this.apimart?.isConfigured()) {
        throw new Error(
          `Model "${params.model}" requires APIMart, but APIMART_API_KEY is not configured`,
        );
      }
      return this.apimart.generateVideo(params);
    }
    return this.resolveForModel(params.model ?? DEFAULT_VIDEO_MODEL).generateVideo(params);
  }

  async editVideo(params: EditVideoParams): Promise<GenerateVideoResult> {
    return this.resolveForModel(
      params.model ?? DEFAULT_VIDEO_EDIT_MODEL,
      "tool" in params,
    ).editVideo(params);
  }

  estimateVideoMicroUsd(params: GenerateVideoParams): number {
    return this.resolveForModel(params.model ?? DEFAULT_VIDEO_MODEL).estimateVideoMicroUsd(params);
  }

  isConfigured(): boolean {
    return (this.fal?.isConfigured() ?? false) || (this.apimart?.isConfigured() ?? false);
  }

  canExecuteModel(modelId: string): boolean {
    const provider = findProviderForModel(modelId);
    if (!provider) return false;
    if (isSelfHostMode()) {
      return (
        (this.apimart?.canExecuteModel(modelId) ?? false) ||
        (this.fal?.canExecuteModel(modelId) ?? false)
      );
    }
    if (provider === "fal") return this.fal?.canExecuteModel(modelId) ?? false;
    if (provider === "apimart") return this.apimart?.canExecuteModel(modelId) ?? false;
    return false;
  }

  canExecuteProvider(provider: "fal" | "apimart"): boolean {
    if (provider === "fal") return this.fal?.isConfigured() ?? false;
    return this.apimart?.isConfigured() ?? false;
  }
}
