/**
 * Presigned Upload URL Route
 * POST /ai-images/presign - Get presigned URL for direct R2 upload
 * POST /ai-images/confirm - Confirm upload completion and save to database
 *
 * This enables client-side direct upload to R2, bypassing the backend
 * and reducing bandwidth costs.
 */

import { zValidator } from "@hono/zod-validator";
import { ERROR_CODES, confirmUploadSchema, presignUploadSchema } from "@repo/shared";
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
import { rejectConfirmedUploadIfStorageQuotaExceeded } from "../upload-storage-quota";
import { verifyProjectAccess } from "./helpers";

const presignRoute = new Hono()
  /**
   * Get presigned upload URL
   * Returns a URL that client can use to PUT file directly to R2
   */
  .post("/", zValidator("json", presignUploadSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const r2Service = c.var.r2Service;
    if (!r2Service.isConfigured()) {
      return errors.serviceUnavailable(c, "Image storage is not configured");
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

    // Generate R2 key
    const key = r2Service.generateImageKey(session.user.id, projectId, contentType);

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
      console.error("[Presign] Failed to generate presigned URL:", error);
      return errors.internal(c, "Failed to generate upload URL");
    }
  })

  /**
   * Confirm upload completion
   * Called after client successfully uploads to R2
   * Creates database record for the uploaded image
   */
  .post("/confirm", zValidator("json", confirmUploadSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { projectId, key, filename, contentType, fileSize, width, height } = c.req.valid("json");

    // Verify project access
    const { error: projectError } = await verifyProjectAccess(c, projectId, session.user.id);
    if (projectError) return projectError;

    // Verify the key belongs to this project (security check)
    if (!key.startsWith(`projects/${projectId}/images/`)) {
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
        console.error("[Presign Confirm] Failed to delete oversize object:", deleteErr);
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
      logPrefix: "[Presign Confirm]",
    });
    if (quotaError) return quotaError;

    // Get CDN URL from key
    const cdnDomain = process.env.R2_CDN_DOMAIN || "img.berryon.art";
    const r2Url = `https://${cdnDomain}/${key}`;

    // Save to database
    const [imageRecord] = await db
      .insert(aiImages)
      .values({
        projectId,
        userId: session.user.id,
        source: "upload",
        originalFileName: filename,
        r2Key: key,
        r2Url,
        width,
        height,
        fileSize: actualSize,
        mimeType: contentType,
        creditsUsed: 0,
        status: "completed",
      })
      .returning();

    await incrementCanvasUpload(session.user.id, actualSize);

    return ok(
      c,
      {
        id: imageRecord.id,
        r2Url: imageRecord.r2Url,
        width: imageRecord.width,
        height: imageRecord.height,
        fileSize: imageRecord.fileSize,
        mimeType: imageRecord.mimeType,
        originalFileName: imageRecord.originalFileName,
      },
      201,
    );
  });

export default presignRoute;
