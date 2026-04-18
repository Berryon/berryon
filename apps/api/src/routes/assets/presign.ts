import { zValidator } from "@hono/zod-validator";
import {
  MAX_ASSET_IMAGE_SIZE,
  MAX_ASSET_VIDEO_SIZE,
  assetConfirmSchema,
  assetPresignSchema,
} from "@repo/shared";
import { Hono } from "hono";
import { getDb } from "../../db";
import { assets } from "../../db/schema";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { checkStorageQuota, incrementStorageUsage } from "../../lib/storage-service";
import "../../services/types";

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

    const isVideo = contentType.startsWith("video/");
    const maxSize = isVideo ? MAX_ASSET_VIDEO_SIZE : MAX_ASSET_IMAGE_SIZE;
    if (fileSize > maxSize) {
      return errors.badRequest(
        c,
        `File size exceeds limit (${Math.round(maxSize / 1024 / 1024)}MB)`,
      );
    }

    const quota = await checkStorageQuota(session.user.id, fileSize);
    if (!quota.allowed) {
      return errors.badRequest(c, "Storage limit exceeded");
    }

    const ext = extFromMime(contentType);
    const key = r2Service.generateAssetKey(session.user.id, ext);

    try {
      const result = await r2Service.generatePresignedUploadUrl(key, contentType);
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

    const db = getDb();
    const isVideo = contentType.startsWith("video/");
    const assetType = isVideo ? "video" : "image";
    const cdnDomain = process.env.R2_CDN_DOMAIN || "img.berryon.art";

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
        fileSize,
      })
      .returning();

    await incrementStorageUsage(session.user.id, assetType, fileSize);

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
