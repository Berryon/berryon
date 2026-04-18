import { eq, sql } from "drizzle-orm";
import type { AssetType } from "@repo/shared";
import { STORAGE_LIMITS } from "@repo/shared";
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

export async function incrementStorageUsage(
  userId: string,
  assetType: AssetType,
  fileSize: number,
): Promise<void> {
  const db = getDb();

  // Build conflict update set — each count column is explicit to satisfy Drizzle's type system.
  // Computed property keys are silently dropped by Drizzle's set builder, so we use ternaries.
  const conflictSet =
    assetType === "image"
      ? {
          totalBytes: sql`${userStorageUsage.totalBytes} + ${fileSize}`,
          imageCount: sql`${userStorageUsage.imageCount} + 1`,
          updatedAt: new Date(),
        }
      : assetType === "video"
        ? {
            totalBytes: sql`${userStorageUsage.totalBytes} + ${fileSize}`,
            videoCount: sql`${userStorageUsage.videoCount} + 1`,
            updatedAt: new Date(),
          }
        : {
            totalBytes: sql`${userStorageUsage.totalBytes} + ${fileSize}`,
            promptCount: sql`${userStorageUsage.promptCount} + 1`,
            updatedAt: new Date(),
          };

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
      set: conflictSet,
    });
}

export async function decrementStorageUsage(
  userId: string,
  assetType: AssetType,
  fileSize: number,
): Promise<void> {
  const db = getDb();

  // Same pattern: explicit columns per type to avoid Drizzle dropping computed keys.
  const updateSet =
    assetType === "image"
      ? {
          totalBytes: sql`GREATEST(${userStorageUsage.totalBytes} - ${fileSize}, 0)`,
          imageCount: sql`GREATEST(${userStorageUsage.imageCount} - 1, 0)`,
          updatedAt: new Date(),
        }
      : assetType === "video"
        ? {
            totalBytes: sql`GREATEST(${userStorageUsage.totalBytes} - ${fileSize}, 0)`,
            videoCount: sql`GREATEST(${userStorageUsage.videoCount} - 1, 0)`,
            updatedAt: new Date(),
          }
        : {
            totalBytes: sql`GREATEST(${userStorageUsage.totalBytes} - ${fileSize}, 0)`,
            promptCount: sql`GREATEST(${userStorageUsage.promptCount} - 1, 0)`,
            updatedAt: new Date(),
          };

  await db
    .update(userStorageUsage)
    .set(updateSet)
    .where(eq(userStorageUsage.userId, userId));
}
