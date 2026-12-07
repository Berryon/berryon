/**
 * Presigned Upload URL Route
 * POST /ai-images/presign - Get presigned URL for direct R2 upload
 * POST /ai-images/confirm - Confirm upload completion and save to database
 *
 * This enables client-side direct upload to R2, bypassing the backend
 * and reducing bandwidth costs.
 */

import { zValidator } from "@hono/zod-validator";
import { confirmUploadSchema, ERROR_CODES, presignUploadSchema } from "@repo/shared";
import { Hono } from "hono";
import { getSessionOrMock } from "../../lib/mock-session";
import {
  checkRateLimit,
  getPresignRateLimitKey,
  PRESIGN_LIMIT_HOUR,
  PRESIGN_LIMIT_MINUTE,
  PRESIGN_LIMIT_SECOND,
} from "../../lib/rate-limit";
import { err, errors, ok } from "../../lib/response";
import { checkWorkspaceStorageQuota } from "../../lib/storage-service";
import "../../services/types";
import {
  confirmMediaUpload,
  createMediaUpload,
  MediaUploadError,
} from "../../lib/media-upload-service";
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

    const { projectId, fileSize } = c.req.valid("json");

    // Rate limit — second window first (stops microsecond bursts), then minute, then hour
    const secondCheck = checkRateLimit(
      getPresignRateLimitKey(session.user.id, "s"),
      PRESIGN_LIMIT_SECOND,
    );
    if (secondCheck.limited) {
      return errors.tooManyRequests(c, "Upload rate limit exceeded. Wait a moment and try again.");
    }
    const minuteCheck = checkRateLimit(
      getPresignRateLimitKey(session.user.id, "m"),
      PRESIGN_LIMIT_MINUTE,
    );
    if (minuteCheck.limited) {
      return errors.tooManyRequests(c, "Upload rate limit exceeded. Wait a moment and try again.");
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

    const result = await createMediaUpload(
      { ...c.req.valid("json"), userId: session.user.id },
      r2Service,
    );
    return ok(c, result);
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

    const { projectId, key, purpose } = c.req.valid("json");
    const { error: projectError } = await verifyProjectAccess(c, projectId, session.user.id);
    if (projectError) return projectError;
    try {
      return ok(
        c,
        await confirmMediaUpload(
          { key, projectId, userId: session.user.id, purpose },
          c.var.r2Service,
        ),
        201,
      );
    } catch (error) {
      if (!(error instanceof MediaUploadError)) throw error;
      return err(
        c,
        error.status,
        error.message,
        error.status === 402 ? ERROR_CODES.INSUFFICIENT_STORAGE : ERROR_CODES.VALIDATION_ERROR,
      );
    }
  });

export default presignRoute;
