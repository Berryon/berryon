import { MEDIA_CANONICAL_CDN_HOST } from "@repo/shared";
/**
 * Presigned Video Upload URL Route
 * POST /ai-videos/presign         - Get presigned URL for direct R2 upload
 * POST /ai-videos/presign/confirm - Confirm upload completion and save to database
 *
 * Parallels /ai-images/presign for user-uploaded videos (mp4/webm/mov).
 * Database records land in the ai_images table with mediaType="video".
 */

import { zValidator } from "@hono/zod-validator";
import { confirmVideoUploadSchema, ERROR_CODES, presignVideoUploadSchema } from "@repo/shared";
import { and, eq, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { db } from "../../db";
import { aiImages, projects, user } from "../../db/schema";
import { getSessionOrMock } from "../../lib/mock-session";
import {
  checkRateLimit,
  getPresignRateLimitKey,
  PRESIGN_LIMIT_HOUR,
  PRESIGN_LIMIT_MINUTE,
  PRESIGN_LIMIT_SECOND,
} from "../../lib/rate-limit";
import { err, errors, ok } from "../../lib/response";
import { checkWorkspaceStorageQuota, incrementCanvasUpload } from "../../lib/storage-service";
import { generateUploadVideoCover } from "../../lib/upload-video-cover";
import "../../services/types";
import { verifyProjectAccess } from "../ai-images/helpers";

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

    const r2Service = c.var.r2Service;
    const result = await db.transaction(async (tx) => {
      const [owner] = await tx
        .select({ id: user.id })
        .from(user)
        .where(eq(user.id, session.user.id))
        .for("update");
      if (!owner) return errors.unauthorized(c);

      const [project] = await tx
        .select({ userId: projects.userId })
        .from(projects)
        .where(and(eq(projects.id, projectId), isNull(projects.deletedAt)))
        .for("share");
      if (!project) return errors.notFound(c, "Project not found");
      if (project.userId !== session.user.id)
        return errors.forbidden(c, "You don't have access to this project");

      const [existing] = await tx.select().from(aiImages).where(eq(aiImages.r2Key, key)).limit(1);
      if (existing) {
        if (
          existing.userId !== session.user.id ||
          existing.projectId !== projectId ||
          existing.mediaType !== "video" ||
          existing.source !== "upload"
        ) {
          return errors.conflict(c, "Upload key is already in use");
        }
        return ok(c, {
          id: existing.id,
          r2Url: existing.r2Url,
          width: existing.width,
          height: existing.height,
          fileSize: existing.fileSize,
          mimeType: existing.mimeType,
          originalFileName: existing.originalFileName,
          duration: existing.duration ?? Math.round(duration),
        });
      }

      // R2 inspection and rejection cleanup share the owner admission lock so
      // another confirm cannot insert using metadata read before a deletion.
      const head = await r2Service.headObject(key);
      if (!head) return errors.badRequest(c, "Uploaded object not found in storage");
      if (head.size > fileSize) {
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
      const quota = await checkWorkspaceStorageQuota(session.user.id, head.size, tx);
      if (!quota.allowed) {
        try {
          await r2Service.delete(key);
        } catch (deleteErr) {
          console.error("[Presign Confirm Video] Failed to delete over-quota object:", deleteErr);
        }
        return err(c, 402, "Workspace storage limit reached", ERROR_CODES.INSUFFICIENT_STORAGE);
      }

      const cdnDomain = process.env.R2_CDN_DOMAIN || MEDIA_CANONICAL_CDN_HOST;
      const [videoRecord] = await tx
        .insert(aiImages)
        .values({
          projectId,
          userId: session.user.id,
          source: "upload",
          mediaType: "video",
          originalFileName: filename,
          r2Key: key,
          r2Url: `https://${cdnDomain}/${key}`,
          width,
          height,
          fileSize: head.size,
          mimeType: contentType,
          duration: Math.round(duration),
          creditsUsed: 0,
          status: "completed",
        })
        .returning();
      await incrementCanvasUpload(session.user.id, head.size, tx);
      return { created: videoRecord };
    });

    if (result instanceof Response) return result;

    const created = result.created;
    let coverUrl: string | null = null;
    if (created.r2Url) {
      const cover = await generateUploadVideoCover({
        videoUrl: created.r2Url,
        key: created.r2Key,
        durationSeconds: created.duration,
        r2: r2Service,
      });
      if (cover) {
        coverUrl = cover.coverUrl;
        await db
          .update(aiImages)
          .set({ coverR2Url: cover.coverUrl })
          .where(eq(aiImages.id, created.id));
      }
    }

    return ok(
      c,
      {
        id: created.id,
        r2Url: created.r2Url,
        width: created.width,
        height: created.height,
        fileSize: created.fileSize,
        mimeType: created.mimeType,
        originalFileName: created.originalFileName,
        duration: created.duration ?? Math.round(duration),
        ...(coverUrl ? { coverUrl } : {}),
      },
      201,
    );
  });

export default presignRoute;
