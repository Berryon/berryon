import { statfs } from "node:fs/promises";
import { ASSET_TYPES, type AssetType, BERRYON_ACCOUNT_LIMITS } from "@repo/shared";
import { eq, sql } from "drizzle-orm";
import { getDb } from "../db";
import { userStorageUsage } from "../db/schema";
import { isDesktopMode } from "./desktop-security";

/**
 * Single source of truth for asset types that occupy metered workspace storage.
 *
 * Derived from the shared `ASSET_TYPES` list (image, video, audio, prompt) so a new asset
 * type is automatically accepted by every copy, delete, and accounting path instead of
 * needing another hand-written whitelist. Unknown legacy strings are not metered.
 */
export function isMeteredAssetType(type: string): type is AssetType {
  return (ASSET_TYPES as readonly string[]).includes(type);
}

export interface WorkspaceStorageUsage {
  totalBytes: number;
  imageCount: number;
  videoCount: number;
  promptCount: number;
  canvasUploadBytes: number;
  canvasUploadCount: number;
  workspaceStorageBytes: number;
  workspaceStorageLimitBytes: number;
}

export interface WorkspaceStorageQuotaResult {
  allowed: boolean;
  currentBytes: number;
  limitBytes: number;
}

interface StorageCounters {
  totalBytes: number;
  imageCount: number;
  videoCount: number;
  promptCount: number;
  canvasUploadBytes: number;
  canvasUploadCount: number;
}

const EMPTY_STORAGE_COUNTERS: StorageCounters = {
  totalBytes: 0,
  imageCount: 0,
  videoCount: 0,
  promptCount: 0,
  canvasUploadBytes: 0,
  canvasUploadCount: 0,
};

async function getStorageCounters(
  userId: string,
  db: Pick<ReturnType<typeof getDb>, "select">,
): Promise<StorageCounters> {
  const rows = await db
    .select({
      totalBytes: userStorageUsage.totalBytes,
      imageCount: userStorageUsage.imageCount,
      videoCount: userStorageUsage.videoCount,
      promptCount: userStorageUsage.promptCount,
      canvasUploadBytes: userStorageUsage.canvasUploadBytes,
      canvasUploadCount: userStorageUsage.canvasUploadCount,
    })
    .from(userStorageUsage)
    .where(eq(userStorageUsage.userId, userId))
    .limit(1);

  return rows[0] ?? EMPTY_STORAGE_COUNTERS;
}

export async function getWorkspaceStorageUsage(
  userId: string,
  db: Pick<ReturnType<typeof getDb>, "select"> = getDb(),
): Promise<WorkspaceStorageUsage> {
  const counters = await getStorageCounters(userId, db);
  const workspaceStorageBytes = counters.totalBytes + counters.canvasUploadBytes;
  let workspaceStorageLimitBytes = BERRYON_ACCOUNT_LIMITS.workspaceStorageLimitBytes;
  if (isDesktopMode() && process.env.LOCAL_STORAGE_ROOT?.trim()) {
    try {
      const stats = await statfs(process.env.LOCAL_STORAGE_ROOT.trim());
      workspaceStorageLimitBytes = Math.max(
        workspaceStorageBytes,
        workspaceStorageBytes + Number(stats.bavail) * Number(stats.bsize),
      );
    } catch {
      workspaceStorageLimitBytes = BERRYON_ACCOUNT_LIMITS.workspaceStorageLimitBytes;
    }
  }
  return {
    ...counters,
    workspaceStorageBytes,
    workspaceStorageLimitBytes,
  };
}

export async function checkWorkspaceStorageQuota(
  userId: string,
  additionalBytes: number,
  db: Pick<ReturnType<typeof getDb>, "select"> = getDb(),
): Promise<WorkspaceStorageQuotaResult> {
  const usage = await getWorkspaceStorageUsage(userId, db);
  if (isDesktopMode()) {
    const storageRoot = process.env.LOCAL_STORAGE_ROOT?.trim();
    if (storageRoot) {
      try {
        const stats = await statfs(storageRoot);
        const availableBytes = Number(stats.bavail) * Number(stats.bsize);
        const requiredBytes = Math.max(0, additionalBytes) * 2 + 64 * 1024 * 1024;
        return {
          allowed: availableBytes >= requiredBytes,
          currentBytes: usage.workspaceStorageBytes,
          limitBytes: usage.workspaceStorageBytes + availableBytes,
        };
      } catch {
        return {
          allowed: true,
          currentBytes: usage.workspaceStorageBytes,
          limitBytes: usage.workspaceStorageLimitBytes,
        };
      }
    }
    return {
      allowed: true,
      currentBytes: usage.workspaceStorageBytes,
      limitBytes: Number.MAX_SAFE_INTEGER,
    };
  }
  return {
    allowed: usage.workspaceStorageBytes + additionalBytes <= usage.workspaceStorageLimitBytes,
    currentBytes: usage.workspaceStorageBytes,
    limitBytes: usage.workspaceStorageLimitBytes,
  };
}

// Drizzle's set builder silently drops computed property keys, so we build
// the conflict set per asset type with explicit column names.
function buildAssetIncrementSet(assetType: AssetType, fileSize: number, itemCount = 1) {
  const totalBytes = sql`${userStorageUsage.totalBytes} + ${fileSize}`;
  const updatedAt = new Date();
  switch (assetType) {
    case "image":
      return {
        totalBytes,
        imageCount: sql`${userStorageUsage.imageCount} + ${itemCount}`,
        updatedAt,
      };
    case "video":
      return {
        totalBytes,
        videoCount: sql`${userStorageUsage.videoCount} + ${itemCount}`,
        updatedAt,
      };
    case "prompt":
      return {
        totalBytes,
        promptCount: sql`${userStorageUsage.promptCount} + ${itemCount}`,
        updatedAt,
      };
    case "audio":
      // Audio bytes count toward the storage quota; per-type counters stay image/video/prompt
      // until a dedicated audioCount column migration lands.
      return { totalBytes, updatedAt };
  }
}

export async function incrementAssetStorageUsage(
  userId: string,
  assetType: AssetType,
  fileSize: number,
  db: Pick<ReturnType<typeof getDb>, "insert"> = getDb(),
  itemCount = 1,
): Promise<void> {
  await db
    .insert(userStorageUsage)
    .values({
      userId,
      totalBytes: fileSize,
      imageCount: assetType === "image" ? itemCount : 0,
      videoCount: assetType === "video" ? itemCount : 0,
      promptCount: assetType === "prompt" ? itemCount : 0,
    })
    .onConflictDoUpdate({
      target: userStorageUsage.userId,
      set: buildAssetIncrementSet(assetType, fileSize, itemCount),
    });
}

function buildAssetDecrementSet(assetType: AssetType, fileSize: number, itemCount = 1) {
  const totalBytes = sql`GREATEST(${userStorageUsage.totalBytes} - ${fileSize}, 0)`;
  const updatedAt = new Date();
  switch (assetType) {
    case "image":
      return {
        totalBytes,
        imageCount: sql`GREATEST(${userStorageUsage.imageCount} - ${itemCount}, 0)`,
        updatedAt,
      };
    case "video":
      return {
        totalBytes,
        videoCount: sql`GREATEST(${userStorageUsage.videoCount} - ${itemCount}, 0)`,
        updatedAt,
      };
    case "prompt":
      return {
        totalBytes,
        promptCount: sql`GREATEST(${userStorageUsage.promptCount} - ${itemCount}, 0)`,
        updatedAt,
      };
    case "audio":
      return { totalBytes, updatedAt };
  }
}

export async function decrementAssetStorageUsage(
  userId: string,
  assetType: AssetType,
  fileSize: number,
  db: Pick<ReturnType<typeof getDb>, "update"> = getDb(),
  itemCount = 1,
): Promise<void> {
  await db
    .update(userStorageUsage)
    .set(buildAssetDecrementSet(assetType, fileSize, itemCount))
    .where(eq(userStorageUsage.userId, userId));
}

export async function incrementCanvasUpload(
  userId: string,
  fileSize: number,
  db: Pick<ReturnType<typeof getDb>, "insert"> = getDb(),
): Promise<void> {
  await db
    .insert(userStorageUsage)
    .values({
      userId,
      canvasUploadBytes: fileSize,
      canvasUploadCount: 1,
      // Asset-library counters are independent workspace-usage details.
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
