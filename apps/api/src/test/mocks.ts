import { type AIProvider, type DecomposeProcessingMode, findProviderForModel } from "@repo/shared";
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
import {
  generateImageKey,
  generateProjectlessImageKey,
  type PresignedUploadResult,
  type UploadOptions,
  type UploadResult,
} from "../lib/r2";
import type { IAIService, IR2Service } from "../services/types";
import { DEFAULT_MOCK_DECOMPOSE_RESULT } from "./mock-fixtures";

export class MockAIService implements IAIService {
  private _isConfigured = true;
  private _providerConfigured: Record<AIProvider, boolean> = {
    fal: true,
    apimart: true,
  };
  private _shouldFail = false;
  private _failMessage = "Mock AI generation failed";
  private _generateCalls: GenerateImageParams[] = [];
  private _inpaintCalls: InpaintImageParams[] = [];
  private _expandCalls: ExpandImageParams[] = [];
  private _upscaleCalls: UpscaleImageParams[] = [];
  private _removeBgCalls: RemoveBackgroundParams[] = [];
  private _vectorizeCalls: VectorizeImageParams[] = [];
  private _videoCalls: GenerateVideoParams[] = [];
  private _editVideoCalls: EditVideoParams[] = [];
  private _decomposeCalls: Array<{
    imageUrl: string;
    numLayers?: number;
    mode?: DecomposeProcessingMode;
    model?: import("@repo/shared").DecomposeModel;
    prompt?: string;
    strategy?: "nano-banana-3" | "seedream-layerize" | "qwen-layered";
  }> = [];
  private _providerRequestId: string | null = null;
  private _decomposeResult: Awaited<ReturnType<IAIService["decomposeImage"]>> =
    DEFAULT_MOCK_DECOMPOSE_RESULT;

  async generateImage(params: GenerateImageParams): Promise<GenerateImageResult> {
    const result = await this.generateImages(params);
    return result.images[0];
  }

  async generateImages(params: GenerateImageParams): Promise<GenerateMultipleImagesResult> {
    const { onProviderRequestId: _onProviderRequestId, ...trackedParams } = params;
    this._generateCalls.push(trackedParams);

    if (this._shouldFail) {
      throw new Error(this._failMessage);
    }
    if (this._providerRequestId) {
      params.onProviderRequestId?.(this._providerRequestId);
    }

    // Return mock image results
    const aspectRatio = params.aspectRatio || "1:1";
    const dimensions = this.getDimensions(aspectRatio);
    const numberOfImages = params.numberOfImages || 1;

    const images: GenerateImageResult[] = [];
    for (let i = 0; i < numberOfImages; i++) {
      images.push({
        imageData: Buffer.from(`mock-image-data-${i}`),
        width: dimensions.width,
        height: dimensions.height,
        mimeType: "image/png",
        durationMs: 1000,
      });
    }

    return {
      images,
      totalDurationMs: 1000,
      ...(this._providerRequestId ? { providerRequestId: this._providerRequestId } : {}),
    };
  }

  async inpaintImage(params: InpaintImageParams): Promise<GenerateImageResult> {
    const { onProviderRequestId: _onProviderRequestId, ...trackedParams } = params;
    this._inpaintCalls.push(trackedParams);

    if (this._shouldFail) {
      throw new Error(this._failMessage);
    }
    if (this._providerRequestId) {
      params.onProviderRequestId?.(this._providerRequestId);
    }

    // Return a mock inpainted image result
    return {
      imageData: Buffer.from("mock-inpainted-image-data"),
      width: 1024,
      height: 1024,
      mimeType: "image/png",
      durationMs: 1500,
    };
  }

  async angleImage(params: AngleImageParams): Promise<GenerateImageResult> {
    if (this._shouldFail) throw new Error(this._failMessage);
    if (this._providerRequestId) params.onProviderRequestId?.(this._providerRequestId);
    if (!params.outputSize) throw new Error("Missing angle size");
    return {
      imageData: Buffer.from("mock-angle-image"),
      ...params.outputSize,
      mimeType: "image/png",
      durationMs: 1500,
    };
  }

  async expandImage(params: ExpandImageParams): Promise<GenerateImageResult> {
    const { onProviderRequestId: _onProviderRequestId, ...trackedParams } = params;
    this._expandCalls.push(trackedParams);
    if (this._shouldFail) {
      throw new Error(this._failMessage);
    }
    if (this._providerRequestId) {
      params.onProviderRequestId?.(this._providerRequestId);
    }
    return {
      imageData: Buffer.from("mock-expanded-image-data"),
      width: params.targetWidth,
      height: params.targetHeight,
      mimeType: "image/png",
      durationMs: 1800,
    };
  }

  estimateMicroUsd(params: GenerateImageParams): number {
    const model = params.model || "nano-banana-2";
    const numberOfImages = params.numberOfImages || 1;
    const costPerImage = model.includes("pro") ? 100 : 50;
    return costPerImage * numberOfImages;
  }

  async upscaleImage(params: UpscaleImageParams): Promise<UpscaleImageResult> {
    const { onProviderRequestId: _onProviderRequestId, ...trackedParams } = params;
    this._upscaleCalls.push(trackedParams);

    if (this._shouldFail) {
      throw new Error(this._failMessage);
    }
    if (this._providerRequestId) {
      params.onProviderRequestId?.(this._providerRequestId);
    }

    return {
      imageData: Buffer.from("mock-upscaled-image-data"),
      mimeType: "image/png",
      durationMs: 2000,
      ...(this._providerRequestId ? { providerRequestId: this._providerRequestId } : {}),
    };
  }

  async removeBackground(params: RemoveBackgroundParams): Promise<RemoveBackgroundResult> {
    const { onProviderRequestId: _onProviderRequestId, ...trackedParams } = params;
    this._removeBgCalls.push(trackedParams);

    if (this._shouldFail) {
      throw new Error(this._failMessage);
    }
    if (this._providerRequestId) {
      params.onProviderRequestId?.(this._providerRequestId);
    }

    return {
      imageData: Buffer.from("mock-background-removed-image-data"),
      mimeType: "image/png",
      width: 1024,
      height: 1024,
      durationMs: 800,
      ...(this._providerRequestId ? { providerRequestId: this._providerRequestId } : {}),
    };
  }

  estimateRemoveBackgroundMicroUsd(): number {
    return 2;
  }

  estimateInpaintMicroUsd(): number {
    return 120;
  }

  async vectorizeImage(params: VectorizeImageParams): Promise<VectorizeImageResult> {
    const { onProviderRequestId: _onProviderRequestId, ...trackedParams } = params;
    this._vectorizeCalls.push(trackedParams);

    if (this._shouldFail) {
      throw new Error(this._failMessage);
    }
    if (this._providerRequestId) {
      params.onProviderRequestId?.(this._providerRequestId);
    }

    return {
      imageData: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120"><rect width="120" height="120" fill="#10b981"/></svg>',
        "utf8",
      ),
      mimeType: "image/svg+xml",
      width: 120,
      height: 120,
      durationMs: 600,
      ...(this._providerRequestId ? { providerRequestId: this._providerRequestId } : {}),
    };
  }

  estimateUpscaleMicroUsd(): number {
    return 30;
  }

  async decomposeImage(params: {
    imageUrl: string;
    numLayers?: number;
    mode?: DecomposeProcessingMode;
    model?: import("@repo/shared").DecomposeModel;
    prompt?: string;
    strategy?: "nano-banana-3" | "seedream-layerize" | "qwen-layered";
    onProviderRequestId?: (requestId: string) => void;
  }) {
    const { onProviderRequestId: _onProviderRequestId, ...trackedParams } = params;
    this._decomposeCalls.push(trackedParams);
    if (this._shouldFail) {
      throw new Error(this._failMessage);
    }
    if (this._providerRequestId) {
      params.onProviderRequestId?.(this._providerRequestId);
    }
    return {
      ...this._decomposeResult,
      ...(this._providerRequestId ? { providerRequestId: this._providerRequestId } : {}),
    };
  }

  async generateVideo(params: GenerateVideoParams): Promise<GenerateVideoResult> {
    const { onProviderRequestId: _onProviderRequestId, ...trackedParams } = params;
    this._videoCalls.push(trackedParams);

    if (this._shouldFail) {
      throw new Error(this._failMessage);
    }
    if (this._providerRequestId) {
      params.onProviderRequestId?.(this._providerRequestId);
    }

    return {
      videoData: Buffer.from("mock-video-data"),
      mimeType: "video/mp4",
      durationMs: 5000,
      ...(this._providerRequestId ? { providerRequestId: this._providerRequestId } : {}),
    };
  }

  async editVideo(params: EditVideoParams): Promise<GenerateVideoResult> {
    const { onProviderRequestId: _onProviderRequestId, ...trackedParams } = params;
    this._editVideoCalls.push(trackedParams);

    if (this._shouldFail) {
      throw new Error(this._failMessage);
    }
    if (this._providerRequestId) {
      params.onProviderRequestId?.(this._providerRequestId);
    }

    return {
      videoData: Buffer.from("mock-edited-video-data"),
      mimeType: "video/mp4",
      durationMs: 5000,
      ...(this._providerRequestId ? { providerRequestId: this._providerRequestId } : {}),
    };
  }

  estimateVideoMicroUsd(params: GenerateVideoParams): number {
    const model = params.model || "veo-3.1-fast-generate-preview";
    return model === "veo-3.1-generate-preview" ? 400 : 200;
  }

  isConfigured(): boolean {
    return this._isConfigured;
  }

  canExecuteModel(modelId: string): boolean {
    if (!this._isConfigured) return false;
    // Data-driven: registry is the single source of truth. Unknown IDs
    // can't be executed — same semantics as the real services.
    const provider = findProviderForModel(modelId);
    if (!provider) return false;
    return this._providerConfigured[provider];
  }

  setConfigured(configured: boolean): void {
    this._isConfigured = configured;
    this._providerConfigured = {
      fal: configured,
      apimart: configured,
    };
  }

  setProviderConfigured(provider: AIProvider, configured: boolean): void {
    this._providerConfigured[provider] = configured;
  }

  setFailure(shouldFail: boolean, message?: string): void {
    this._shouldFail = shouldFail;
    if (message) {
      this._failMessage = message;
    }
  }

  setProviderRequestId(providerRequestId: string | null): void {
    this._providerRequestId = providerRequestId;
  }
  getGenerateCalls(): GenerateImageParams[] {
    return this._generateCalls;
  }
  getInpaintCalls(): InpaintImageParams[] {
    return this._inpaintCalls;
  }
  getExpandCalls(): ExpandImageParams[] {
    return this._expandCalls;
  }
  getUpscaleCalls(): UpscaleImageParams[] {
    return this._upscaleCalls;
  }
  getRemoveBackgroundCalls(): RemoveBackgroundParams[] {
    return this._removeBgCalls;
  }
  getVectorizeCalls(): VectorizeImageParams[] {
    return this._vectorizeCalls;
  }
  getVideoCalls(): GenerateVideoParams[] {
    return this._videoCalls;
  }
  getEditVideoCalls(): EditVideoParams[] {
    return this._editVideoCalls;
  }
  getDecomposeCalls(): Array<{
    imageUrl: string;
    numLayers?: number;
    mode?: DecomposeProcessingMode;
  }> {
    return this._decomposeCalls;
  }
  setDecomposeResult(result: Awaited<ReturnType<IAIService["decomposeImage"]>>): void {
    this._decomposeResult = result;
  }

  reset(): void {
    this._isConfigured = true;
    this._providerConfigured = {
      fal: true,
      apimart: true,
    };
    this._shouldFail = false;
    this._failMessage = "Mock AI generation failed";
    this._generateCalls = [];
    this._inpaintCalls = [];
    this._expandCalls = [];
    this._upscaleCalls = [];
    this._removeBgCalls = [];
    this._vectorizeCalls = [];
    this._videoCalls = [];
    this._editVideoCalls = [];
    this._decomposeCalls = [];
    this._providerRequestId = null;
    this._decomposeResult = DEFAULT_MOCK_DECOMPOSE_RESULT;
  }

  private getDimensions(aspectRatio: string): { width: number; height: number } {
    const dimensions: Record<string, { width: number; height: number }> = {
      "1:1": { width: 1024, height: 1024 },
      "16:9": { width: 1792, height: 1024 },
      "9:16": { width: 1024, height: 1792 },
      "4:3": { width: 1024, height: 768 },
      "3:4": { width: 768, height: 1024 },
    };
    return dimensions[aspectRatio] || dimensions["1:1"];
  }
}

export class MockR2Service implements IR2Service {
  private _isConfigured = true;
  private _shouldFail = false;
  private _failMessage = "Mock R2 upload failed";
  private _uploadCalls: UploadOptions[] = [];
  private _deleteCalls: string[] = [];
  private _headSizes = new Map<string, number>();
  private _objects = new Map<string, UploadOptions>();
  setObject(key: string, data: Buffer) {
    this._objects.set(key, { key, data, contentType: "image/png" });
    this._headSizes.set(key, data.length);
  }
  async readBytes(key: string, maxBytes: number): Promise<Buffer> {
    const bytes = this._objects.get(key)?.data;
    if (!bytes || bytes.length > maxBytes) throw new Error("Missing or oversized mock upload");
    return bytes;
  }

  async upload(options: UploadOptions): Promise<UploadResult> {
    this._uploadCalls.push(options);

    if (this._shouldFail) {
      throw new Error(this._failMessage);
    }

    if (!options.onlyIfAbsent || !this._objects.has(options.key)) {
      this._objects.set(options.key, options);
      this._headSizes.set(options.key, options.data.length);
    }
    return {
      key: options.key,
      url: `https://img.berryon.ai/${options.key}`,
      size: options.data.length,
    };
  }

  async delete(key: string): Promise<void> {
    this._deleteCalls.push(key);

    if (this._shouldFail) {
      throw new Error(this._failMessage);
    }
  }

  generateImageKey(userId: string, projectId: string, contentType: string): string {
    return generateImageKey(userId, projectId, contentType);
  }

  generateProjectlessImageKey(userId: string, taskId: string, contentType: string): string {
    return generateProjectlessImageKey(userId, taskId, contentType);
  }

  generateUploadedVideoKey(_userId: string, projectId: string, contentType: string): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 8);
    const ext =
      contentType === "video/mp4"
        ? "mp4"
        : contentType === "video/webm"
          ? "webm"
          : contentType === "video/quicktime"
            ? "mov"
            : "mp4";
    return `projects/${projectId}/videos/${timestamp}-${random}.${ext}`;
  }

  async generatePresignedUploadUrl(
    key: string,
    _contentType: string,
    expiresIn = 1800,
    _contentLength?: number,
  ): Promise<PresignedUploadResult> {
    if (this._shouldFail) {
      throw new Error(this._failMessage);
    }

    return {
      uploadUrl: `https://mock-presign-url.r2.cloudflarestorage.com/${key}?signature=mock`,
      cdnUrl: `https://img.berryon.ai/${key}`,
      key,
      expiresIn,
    };
  }

  setHeadSize(key: string, size: number): void {
    this._headSizes.set(key, size);
  }

  async headObject(
    key: string,
  ): Promise<{ size: number; metadata?: Record<string, string> } | null> {
    if (this._shouldFail) throw new Error(this._failMessage);
    const size = this._headSizes.get(key);
    if (size === undefined) return null;
    return { size, metadata: this._objects.get(key)?.metadata };
  }

  async copyObject(_sourceKey: string, destinationKey: string): Promise<string> {
    if (this._shouldFail) {
      throw new Error(this._failMessage);
    }
    return `https://img.berryon.ai/${destinationKey}`;
  }

  generateAssetKey(userId: string, ext: string): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 8);
    return `assets/${userId}/${timestamp}-${random}.${ext}`;
  }

  isConfigured(): boolean {
    return this._isConfigured;
  }

  setConfigured(configured: boolean): void {
    this._isConfigured = configured;
  }

  setFailure(shouldFail: boolean, message?: string): void {
    this._shouldFail = shouldFail;
    if (message) {
      this._failMessage = message;
    }
  }

  getUploadCalls(): UploadOptions[] {
    return this._uploadCalls;
  }

  getDeleteCalls(): string[] {
    return this._deleteCalls;
  }

  reset(): void {
    this._isConfigured = true;
    this._shouldFail = false;
    this._failMessage = "Mock R2 upload failed";
    this._uploadCalls = [];
    this._deleteCalls = [];
    this._headSizes.clear();
  }
}

export function createMockServices(): {
  aiService: MockAIService;
  r2Service: MockR2Service;
} {
  return {
    aiService: new MockAIService(),
    r2Service: new MockR2Service(),
  };
}
