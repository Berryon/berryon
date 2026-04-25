import type { AssetType } from "@repo/shared";
import { STORAGE_LIMITS } from "@repo/shared";
import { eq, sql } from "drizzle-orm";
import { getDb } from "../db";
import { user, userStorageUsage } from "../db/schema";

export interface StorageUsage {
  totalBytes: number;
  imageCount: number;
  videoCount: number;
  promptCount: number;
  limitBytes: number;
}

export interface StorageQuotaResult {
  allowed: boolean;
  currentBytes: number;
  limitBytes: number;
}

async function getStorageLimit(userId: string): Promise<number> {
  const db = getDb();
  const result = await db
    .select({ storageLimitBytes: user.storageLimitBytes })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);

  if (result[0]?.storageLimitBytes) {
    return result[0].storageLimitBytes;
  }

  return STORAGE_LIMITS.free;
}

export async function getStorageUsage(userId: string): Promise<StorageUsage> {
  const db = getDb();
  const rows = await db
    .select()
    .from(userStorageUsage)
    .where(eq(userStorageUsage.userId, userId))
    .limit(1);

  const limitBytes = await getStorageLimit(userId);

  if (rows.length === 0) {
    return { totalBytes: 0, imageCount: 0, videoCount: 0, promptCount: 0, limitBytes };
  }

  const row = rows[0];
  return {
    totalBytes: row.totalBytes,
    imageCount: row.imageCount,
    videoCount: row.videoCount,
    promptCount: row.promptCount,
    limitBytes,
  };
}

export async function checkStorageQuota(
  userId: string,
  additionalBytes: number,
): Promise<StorageQuotaResult> {
  const usage = await getStorageUsage(userId);
  return {
    allowed: usage.totalBytes + additionalBytes <= usage.limitBytes,
    currentBytes: usage.totalBytes,
    limitBytes: usage.limitBytes,
  };
}

// Drizzle's set builder silently drops computed property keys, so we build
// the conflict set per asset type with explicit column names.
function buildIncrementSet(assetType: AssetType, fileSize: number) {
  const totalBytes = sql`${userStorageUsage.totalBytes} + ${fileSize}`;
  const updatedAt = new Date();
  switch (assetType) {
    case "image":
      return { totalBytes, imageCount: sql`${userStorageUsage.imageCount} + 1`, updatedAt };
    case "video":
      return { totalBytes, videoCount: sql`${userStorageUsage.videoCount} + 1`, updatedAt };
    case "prompt":
      return { totalBytes, promptCount: sql`${userStorageUsage.promptCount} + 1`, updatedAt };
  }
}

export async function incrementStorageUsage(
  userId: string,
  assetType: AssetType,
  fileSize: number,
): Promise<void> {
  const db = getDb();

  await db
    .insert(userStorageUsage)
    .values({
      userId,
      totalBytes: fileSize,
      imageCount: assetType === "image" ? 1 : 0,
      videoCount: assetType === "video" ? 1 : 0,
      promptCount: assetType === "prompt" ? 1 : 0,
    })
    .onConflictDoUpdate({
      target: userStorageUsage.userId,
      set: buildIncrementSet(assetType, fileSize),
    });
}

function buildDecrementSet(assetType: AssetType, fileSize: number) {
  const totalBytes = sql`GREATEST(${userStorageUsage.totalBytes} - ${fileSize}, 0)`;
  const updatedAt = new Date();
  switch (assetType) {
    case "image":
      return {
        totalBytes,
        imageCount: sql`GREATEST(${userStorageUsage.imageCount} - 1, 0)`,
        updatedAt,
      };
    case "video":
      return {
        totalBytes,
        videoCount: sql`GREATEST(${userStorageUsage.videoCount} - 1, 0)`,
        updatedAt,
      };
    case "prompt":
      return {
        totalBytes,
        promptCount: sql`GREATEST(${userStorageUsage.promptCount} - 1, 0)`,
        updatedAt,
      };
  }
}

export async function decrementStorageUsage(
  userId: string,
  assetType: AssetType,
  fileSize: number,
): Promise<void> {
  const db = getDb();

  await db
    .update(userStorageUsage)
    .set(buildDecrementSet(assetType, fileSize))
    .where(eq(userStorageUsage.userId, userId));
}

// ─── Canvas storage helpers (stubs — implemented in Task 4) ───────────────────

export interface CanvasStorageUsage {
  canvasUploadBytes: number;
  canvasUploadCount: number;
  canvasLimitBytes: number;
}

export interface CanvasStorageQuotaResult {
  allowed: boolean;
  currentBytes: number;
  limitBytes: number;
}

export async function getCanvasStorageUsage(_userId: string): Promise<CanvasStorageUsage> {
  throw new Error("Not implemented");
}

export async function checkCanvasStorageQuota(
  _userId: string,
  _additionalBytes: number,
): Promise<CanvasStorageQuotaResult> {
  throw new Error("Not implemented");
}

export async function incrementCanvasUpload(_userId: string, _fileSize: number): Promise<void> {
  throw new Error("Not implemented");
}

export async function decrementCanvasUpload(_userId: string, _fileSize: number): Promise<void> {
  throw new Error("Not implemented");
}
