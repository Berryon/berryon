import { zValidator } from "@hono/zod-validator";
import {
  ERROR_CODES,
  MAX_ASSET_IMAGE_SIZE,
  MAX_ASSET_VIDEO_SIZE,
  assetConfirmSchema,
  assetPresignSchema,
} from "@repo/shared";
import { Hono } from "hono";
import { getDb } from "../../db";
import { assets } from "../../db/schema";
import { getSessionOrMock } from "../../lib/mock-session";
import {
  PRESIGN_LIMIT_HOUR,
  PRESIGN_LIMIT_MINUTE,
  PRESIGN_LIMIT_SECOND,
  checkRateLimit,
  getPresignRateLimitKey,
} from "../../lib/rate-limit";
import { err, errors, ok } from "../../lib/response";
import { checkWorkspaceStorageQuota, incrementAssetStorageUsage } from "../../lib/storage-service";
import "../../services/types";
import { rejectConfirmedUploadIfStorageQuotaExceeded } from "../upload-storage-quota";

function extFromMime(mime: string): string {
  const map: Record<string, string> = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/webp": "webp",
    "image/gif": "gif",
    "video/mp4": "mp4",
    "video/webm": "webm",
  };
  return map[mime] ?? "bin";
}

export const presignRoute = new Hono()
  .post("/", zValidator("json", assetPresignSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const r2Service = c.var.r2Service;
    if (!r2Service.isConfigured()) {
      return errors.serviceUnavailable(c, "Storage is not configured");
    }

    const { contentType, fileSize } = c.req.valid("json");

    const secondCheck = checkRateLimit(
      getPresignRateLimitKey(session.user.id, "s"),
      PRESIGN_LIMIT_SECOND,
    );
    if (secondCheck.limited) {
      return errors.tooManyRequests(c, "Upload rate limit exceeded — slow down a moment");
    }
    const minuteCheck = checkRateLimit(
      getPresignRateLimitKey(session.user.id, "m"),
      PRESIGN_LIMIT_MINUTE,
    );
    if (minuteCheck.limited) {
      return errors.tooManyRequests(c, "Upload rate limit exceeded — slow down a moment");
    }
    const hourCheck = checkRateLimit(
      getPresignRateLimitKey(session.user.id, "h"),
      PRESIGN_LIMIT_HOUR,
    );
    if (hourCheck.limited) {
      return errors.tooManyRequests(c, "Hourly upload limit exceeded");
    }

    const isVideo = contentType.startsWith("video/");
    const maxSize = isVideo ? MAX_ASSET_VIDEO_SIZE : MAX_ASSET_IMAGE_SIZE;
    if (fileSize > maxSize) {
      return errors.badRequest(
        c,
        `File size exceeds limit (${Math.round(maxSize / 1024 / 1024)}MB)`,
      );
    }

    const quota = await checkWorkspaceStorageQuota(session.user.id, fileSize);
    if (!quota.allowed) {
      return err(c, 402, "Workspace storage limit reached", ERROR_CODES.INSUFFICIENT_STORAGE);
    }

    const ext = extFromMime(contentType);
    const key = r2Service.generateAssetKey(session.user.id, ext);

    try {
      const result = await r2Service.generatePresignedUploadUrl(
        key,
        contentType,
        undefined,
        fileSize,
      );
      return ok(c, {
        uploadUrl: result.uploadUrl,
        cdnUrl: result.cdnUrl,
        key: result.key,
        expiresIn: result.expiresIn,
      });
    } catch (error) {
      console.error("[Asset Presign] Failed:", error);
      return errors.internal(c, "Failed to generate upload URL");
    }
  })

  .post("/confirm", zValidator("json", assetConfirmSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { key, filename, contentType, fileSize, width, height, duration } = c.req.valid("json");

    if (!key.startsWith(`assets/${session.user.id}/`)) {
      return errors.forbidden(c, "Invalid upload key");
    }

    const r2Service = c.var.r2Service;
    const head = await r2Service.headObject(key);
    if (!head) {
      return errors.badRequest(c, "Uploaded object not found in storage");
    }

    if (head.size > fileSize) {
      try {
        await r2Service.delete(key);
      } catch (deleteErr) {
        console.error("[Asset Presign Confirm] Failed to delete oversize object:", deleteErr);
      }
      return err(
        c,
        400,
        "Uploaded file size does not match declared size",
        ERROR_CODES.UPLOAD_SIZE_MISMATCH,
      );
    }

    const db = getDb();
    const isVideo = contentType.startsWith("video/");
    const assetType = isVideo ? "video" : "image";
    const cdnDomain = process.env.R2_CDN_DOMAIN || "img.berryon.art";
    const actualSize = head.size;
    const quotaError = await rejectConfirmedUploadIfStorageQuotaExceeded(c, {
      userId: session.user.id,
      key,
      actualSize,
      r2Service,
      logPrefix: "[Asset Presign Confirm]",
    });
    if (quotaError) return quotaError;

    const [asset] = await db
      .insert(assets)
      .values({
        userId: session.user.id,
        type: assetType,
        title: filename,
        r2Key: key,
        r2Url: `https://${cdnDomain}/${key}`,
        mimeType: contentType,
        width,
        height,
        duration: duration ?? null,
        fileSize: actualSize,
      })
      .returning();

    await incrementAssetStorageUsage(session.user.id, assetType, actualSize);

    return ok(
      c,
      {
        id: asset.id,
        r2Url: asset.r2Url,
        type: asset.type,
        title: asset.title,
      },
      201,
    );
  });
