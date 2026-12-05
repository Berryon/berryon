/**
 * R2 Storage Service Implementation
 * Wraps the existing r2.ts functions into an injectable service
 */

import {
  copyR2Object,
  deleteFromR2,
  deleteManyFromR2,
  generateAssetKey,
  generateImageKey,
  generateProjectlessImageKey,
  generateUploadedVideoKey,
  generateUploadUrl,
  headR2Object,
  isR2Configured,
  type PresignedUploadResult,
  type R2HeadObjectResult,
  readR2Bytes,
  type UploadOptions,
  type UploadResult,
  uploadToR2,
} from "../lib/r2";
import type { IR2Service } from "./types";

/**
 * Production R2 service that wraps actual storage API calls
 */
export class R2Service implements IR2Service {
  async upload(options: UploadOptions): Promise<UploadResult> {
    return uploadToR2(options);
  }

  async delete(key: string): Promise<void> {
    return deleteFromR2(key);
  }

  async deleteMany(keys: readonly string[]): Promise<void> {
    return deleteManyFromR2(keys);
  }

  generateImageKey(userId: string, projectId: string, contentType: string): string {
    return generateImageKey(userId, projectId, contentType);
  }

  generateProjectlessImageKey(userId: string, taskId: string, contentType: string): string {
    return generateProjectlessImageKey(userId, taskId, contentType);
  }

  generateUploadedVideoKey(userId: string, projectId: string, contentType: string): string {
    return generateUploadedVideoKey(userId, projectId, contentType);
  }

  async generatePresignedUploadUrl(
    key: string,
    contentType: string,
    expiresIn?: number,
    contentLength?: number,
  ): Promise<PresignedUploadResult> {
    return generateUploadUrl(key, contentType, expiresIn, contentLength);
  }

  async readBytes(key: string, maxBytes: number): Promise<Buffer> {
    return readR2Bytes(key, maxBytes);
  }

  async headObject(key: string): Promise<R2HeadObjectResult | null> {
    return headR2Object(key);
  }

  async copyObject(sourceKey: string, destinationKey: string): Promise<string> {
    return copyR2Object(sourceKey, destinationKey);
  }

  generateAssetKey(userId: string, ext: string): string {
    return generateAssetKey(userId, ext);
  }

  isConfigured(): boolean {
    return isR2Configured();
  }
}

/**
 * Create the default R2 service instance
 */
export function createR2Service(): IR2Service {
  return new R2Service();
}
