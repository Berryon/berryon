/**
 * Presigned Video Upload URL Route
 * POST /ai-videos/presign         - Get presigned URL for direct R2 upload
 * POST /ai-videos/presign/confirm - Confirm upload completion and save to database
 *
 * Parallels /ai-images/presign for user-uploaded videos (mp4/webm/mov).
 * Database records land in the ai_images table with mediaType="video".
 */

import { zValidator } from "@hono/zod-validator";
import { ERROR_CODES, confirmVideoUploadSchema, presignVideoUploadSchema } from "@repo/shared";
import { Hono } from "hono";
import { db } from "../../db";
import { aiImages } from "../../db/schema";
import { getSessionOrMock } from "../../lib/mock-session";
import {
  PRESIGN_LIMIT_HOUR,
  PRESIGN_LIMIT_MINUTE,
  PRESIGN_LIMIT_SECOND,
  checkRateLimit,
  getPresignRateLimitKey,
} from "../../lib/rate-limit";
import { err, errors, ok } from "../../lib/response";
import { checkWorkspaceStorageQuota, incrementCanvasUpload } from "../../lib/storage-service";
import "../../services/types";
import { verifyProjectAccess } from "../ai-images/helpers";
import { rejectConfirmedUploadIfStorageQuotaExceeded } from "../upload-storage-quota";

const presignRoute = new Hono()
  /**
   * Get presigned upload URL for a video
   * Returns a URL that client can use to PUT the video file directly to R2
   */
  .post("/", zValidator("json", presignVideoUploadSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const r2Service = c.var.r2Service;
    if (!r2Service.isConfigured()) {
      return errors.serviceUnavailable(c, "Video storage is not configured");
    }

    const { projectId, contentType, fileSize } = c.req.valid("json");

    // Rate limit — second window first (stops microsecond bursts), then minute, then hour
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

    // Verify project access
    const { error: projectError } = await verifyProjectAccess(c, projectId, session.user.id);
    if (projectError) return projectError;

    // Soft quota — workspace storage
    const quota = await checkWorkspaceStorageQuota(session.user.id, fileSize);
    if (!quota.allowed) {
      return err(c, 402, "Workspace storage limit reached", ERROR_CODES.INSUFFICIENT_STORAGE);
    }

    // Generate R2 key under projects/{projectId}/videos/
    const key = r2Service.generateUploadedVideoKey(session.user.id, projectId, contentType);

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
      console.error("[Presign Video] Failed to generate presigned URL:", error);
      return errors.internal(c, "Failed to generate upload URL");
    }
  })

  /**
   * Confirm video upload completion
   * Called after client successfully uploads to R2.
   * Creates a DB record in ai_images with mediaType="video".
   */
  .post("/confirm", zValidator("json", confirmVideoUploadSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { projectId, key, filename, contentType, fileSize, width, height, duration } =
      c.req.valid("json");

    // Verify project access
    const { error: projectError } = await verifyProjectAccess(c, projectId, session.user.id);
    if (projectError) return projectError;

    // Verify the key belongs to this project under the videos/ prefix (security check).
    // Reject keys under images/ — those belong to the image confirm route.
    if (!key.startsWith(`projects/${projectId}/videos/`)) {
      return errors.forbidden(c, "Invalid upload key for this project");
    }

    // HEAD audit — verify what R2 actually received
    const r2Service = c.var.r2Service;
    const head = await r2Service.headObject(key);
    if (!head) {
      return errors.badRequest(c, "Uploaded object not found in storage");
    }

    if (head.size > fileSize) {
      // Actual upload is bigger than declared — refuse and clean up
      try {
        await r2Service.delete(key);
      } catch (deleteErr) {
        console.error("[Presign Confirm Video] Failed to delete oversize object:", deleteErr);
      }
      return err(
        c,
        400,
        "Uploaded file size does not match declared size",
        ERROR_CODES.UPLOAD_SIZE_MISMATCH,
      );
    }

    const actualSize = head.size; // equals or smaller than declared
    const quotaError = await rejectConfirmedUploadIfStorageQuotaExceeded(c, {
      userId: session.user.id,
      key,
      actualSize,
      r2Service,
      logPrefix: "[Presign Confirm Video]",
    });
    if (quotaError) return quotaError;

    // Get CDN URL from key
    const cdnDomain = process.env.R2_CDN_DOMAIN || "img.berryon.art";
    const r2Url = `https://${cdnDomain}/${key}`;

    // Save to database. ai_images table is multi-media: mediaType + duration exist.
    const [videoRecord] = await db
      .insert(aiImages)
      .values({
        projectId,
        userId: session.user.id,
        source: "upload",
        mediaType: "video",
        originalFileName: filename,
        r2Key: key,
        r2Url,
        width,
        height,
        fileSize: actualSize,
        mimeType: contentType,
        duration: Math.round(duration),
        creditsUsed: 0,
        status: "completed",
      })
      .returning();

    await incrementCanvasUpload(session.user.id, actualSize);

    return ok(
      c,
      {
        id: videoRecord.id,
        r2Url: videoRecord.r2Url,
        width: videoRecord.width,
        height: videoRecord.height,
        fileSize: videoRecord.fileSize,
        mimeType: videoRecord.mimeType,
        originalFileName: videoRecord.originalFileName,
        duration: videoRecord.duration ?? Math.round(duration),
      },
      201,
    );
  });

export default presignRoute;
