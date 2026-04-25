import type { AssetType } from "@repo/shared";
import { CANVAS_STORAGE_LIMITS, STORAGE_LIMITS } from "@repo/shared";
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

// ─── Canvas storage helpers ───────────────────────────────────────────────────

export interface CanvasStorageUsageRow {
  canvasUploadBytes: number;
  canvasUploadCount: number;
  canvasLimitBytes: number;
}

export interface CanvasStorageQuotaResult {
  allowed: boolean;
  currentBytes: number;
  limitBytes: number;
}

async function getCanvasStorageLimit(userId: string): Promise<number> {
  const db = getDb();
  const result = await db
    .select({ canvasStorageLimitBytes: user.canvasStorageLimitBytes })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);

  if (result[0]?.canvasStorageLimitBytes) {
    return result[0].canvasStorageLimitBytes;
  }
  return CANVAS_STORAGE_LIMITS.free;
}

export async function getCanvasStorageUsage(userId: string): Promise<CanvasStorageUsageRow> {
  const db = getDb();
  const rows = await db
    .select({
      canvasUploadBytes: userStorageUsage.canvasUploadBytes,
      canvasUploadCount: userStorageUsage.canvasUploadCount,
    })
    .from(userStorageUsage)
    .where(eq(userStorageUsage.userId, userId))
    .limit(1);

  const canvasLimitBytes = await getCanvasStorageLimit(userId);

  if (rows.length === 0) {
    return { canvasUploadBytes: 0, canvasUploadCount: 0, canvasLimitBytes };
  }
  return {
    canvasUploadBytes: rows[0].canvasUploadBytes,
    canvasUploadCount: rows[0].canvasUploadCount,
    canvasLimitBytes,
  };
}

export async function checkCanvasStorageQuota(
  userId: string,
  additionalBytes: number,
): Promise<CanvasStorageQuotaResult> {
  const usage = await getCanvasStorageUsage(userId);
  return {
    allowed: usage.canvasUploadBytes + additionalBytes <= usage.canvasLimitBytes,
    currentBytes: usage.canvasUploadBytes,
    limitBytes: usage.canvasLimitBytes,
  };
}

export async function incrementCanvasUpload(userId: string, fileSize: number): Promise<void> {
  const db = getDb();
  await db
    .insert(userStorageUsage)
    .values({
      userId,
      canvasUploadBytes: fileSize,
      canvasUploadCount: 1,
      // legacy asset-library counters default to 0
      totalBytes: 0,
      imageCount: 0,
      videoCount: 0,
      promptCount: 0,
    })
    .onConflictDoUpdate({
      target: userStorageUsage.userId,
      set: {
        canvasUploadBytes: sql`${userStorageUsage.canvasUploadBytes} + ${fileSize}`,
        canvasUploadCount: sql`${userStorageUsage.canvasUploadCount} + 1`,
        updatedAt: new Date(),
      },
    });
}

export async function decrementCanvasUpload(userId: string, fileSize: number): Promise<void> {
  const db = getDb();
  await db
    .update(userStorageUsage)
    .set({
      canvasUploadBytes: sql`GREATEST(${userStorageUsage.canvasUploadBytes} - ${fileSize}, 0)`,
      canvasUploadCount: sql`GREATEST(${userStorageUsage.canvasUploadCount} - 1, 0)`,
      updatedAt: new Date(),
    })
    .where(eq(userStorageUsage.userId, userId));
}
