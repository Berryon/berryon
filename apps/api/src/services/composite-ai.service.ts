/**
 * Composite AI Service
 * Routes requests to the correct provider (Vertex AI or fal.ai) based on model config.
 */

import { getProviderForModel } from "@repo/shared";
import type {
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

export class CompositeAIService implements IAIService {
  constructor(
    private vertex: IAIService,
    private fal: IAIService | null,
  ) {}

  private getService(modelId?: string): IAIService {
    if (modelId) {
      const provider = getProviderForModel(modelId);
      if (provider === "fal" && this.fal) return this.fal;
    }
    return this.vertex;
  }

  async generateImage(params: GenerateImageParams): Promise<GenerateImageResult> {
    return this.getService(params.model).generateImage(params);
  }

  async generateImages(params: GenerateImageParams): Promise<GenerateMultipleImagesResult> {
    return this.getService(params.model).generateImages(params);
  }

  async inpaintImage(params: InpaintImageParams): Promise<GenerateImageResult> {
    // Prefer fal.ai (FLUX Pro Fill) for inpainting — faster and more reliable
    if (this.fal?.isConfigured()) {
      return this.fal.inpaintImage(params);
    }
    return this.vertex.inpaintImage(params);
  }

  async upscaleImage(params: UpscaleImageParams): Promise<UpscaleImageResult> {
    // Prefer fal.ai (clarity-upscaler). Vertex upscale is deprecated.
    if (this.fal?.isConfigured()) {
      return this.fal.upscaleImage(params);
    }
    return this.vertex.upscaleImage(params);
  }

  estimateCredits(params: GenerateImageParams): number {
    return this.getService(params.model).estimateCredits(params);
  }

  estimateInpaintCredits(): number {
    if (this.fal?.isConfigured()) {
      return this.fal.estimateInpaintCredits();
    }
    return this.vertex.estimateInpaintCredits();
  }

  estimateUpscaleCredits(): number {
    if (this.fal?.isConfigured()) {
      return this.fal.estimateUpscaleCredits();
    }
    return this.vertex.estimateUpscaleCredits();
  }

  async removeBackground(params: RemoveBackgroundParams): Promise<RemoveBackgroundResult> {
    // Background removal is fal-only (Vertex has no equivalent).
    if (!this.fal?.isConfigured()) {
      throw new Error("Background removal requires fal.ai; provider not configured");
    }
    return this.fal.removeBackground(params);
  }

  estimateRemoveBackgroundCredits(): number {
    if (!this.fal?.isConfigured()) {
      throw new Error("Background removal requires fal.ai; provider not configured");
    }
    return this.fal.estimateRemoveBackgroundCredits();
  }

  async generateVideo(params: GenerateVideoParams): Promise<GenerateVideoResult> {
    return this.getService(params.model).generateVideo(params);
  }

  estimateVideoCredits(params: GenerateVideoParams): number {
    return this.getService(params.model).estimateVideoCredits(params);
  }

  isConfigured(): boolean {
    return this.vertex.isConfigured() || (this.fal?.isConfigured() ?? false);
  }

  canExecuteModel(modelId: string): boolean {
    // upscale/bg-remove provider model IDs aren't in the model registry —
    // they're hard-coded in the task submission path. Delegate to the fal
    // leaf so its own canExecuteModel logic stays authoritative.
    if (modelId === "fal-ai/seedvr/upscale/image" || modelId === "bria-rmbg-2.0") {
      return this.fal?.canExecuteModel(modelId) ?? false;
    }

    const provider = getProviderForModel(modelId);
    if (provider === "fal") {
      return this.fal?.isConfigured() ?? false;
    }

    return this.vertex.isConfigured();
  }
}
