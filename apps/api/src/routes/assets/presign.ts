import { zValidator } from "@hono/zod-validator";
import {
  assetConfirmSchema,
  assetPresignSchema,
  ERROR_CODES,
  MAX_ASSET_AUDIO_SIZE,
  MAX_ASSET_IMAGE_SIZE,
  MAX_ASSET_VIDEO_SIZE,
} from "@repo/shared";
import { and, eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { getDb } from "../../db";
import { assetFolderDeleteReceipts, assets, user } from "../../db/schema";
import { confirmWithRelay } from "../../lib/confirm-relay-upload";
import {
  assetOwnerValues,
  assetScopeWhere,
  canWriteLibrary,
  LIBRARY_FORBIDDEN_MESSAGE,
  resolveLibraryScope,
} from "../../lib/library-scope";
import { mediaCdnUrl, resolveStoredMediaUrl } from "../../lib/media-url";
import { getSessionOrMock } from "../../lib/mock-session";
import {
  checkRateLimit,
  getPresignRateLimitKey,
  PRESIGN_LIMIT_HOUR,
  PRESIGN_LIMIT_MINUTE,
  PRESIGN_LIMIT_SECOND,
} from "../../lib/rate-limit";
import { err, errors, ok } from "../../lib/response";
import { checkWorkspaceStorageQuota, incrementAssetStorageUsage } from "../../lib/storage-service";
import { isValidUploadKey } from "../../lib/upload-key";
import { presignRelay } from "../../lib/upload-relay";
import { generateUploadVideoCover } from "../../lib/upload-video-cover";
import "../../services/types";

function assetByteLimit(contentType: string) {
  return contentType.startsWith("audio/")
    ? MAX_ASSET_AUDIO_SIZE
    : contentType.startsWith("video/")
      ? MAX_ASSET_VIDEO_SIZE
      : MAX_ASSET_IMAGE_SIZE;
}

function extFromMime(mime: string): string {
  const map: Record<string, string> = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/webp": "webp",
    "image/gif": "gif",
    "video/mp4": "mp4",
    "video/webm": "webm",
    "audio/mpeg": "mp3",
    "audio/mp3": "mp3",
    "audio/wav": "wav",
    "audio/x-wav": "wav",
    "audio/ogg": "ogg",
    "audio/mp4": "m4a",
    "audio/aac": "aac",
    "audio/webm": "webm",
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

    const { contentType, fileSize, teamId } = c.req.valid("json");
    const scope = await resolveLibraryScope(session.user.id, teamId);
    if (!scope) return errors.notFound(c, "Team not found");
    if (!canWriteLibrary(scope)) return errors.forbidden(c, LIBRARY_FORBIDDEN_MESSAGE);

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

    const maxSize = assetByteLimit(contentType);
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
        ...(await presignRelay(c.req.raw.headers, key, contentType, fileSize, result.expiresIn)),
      });
    } catch (error) {
      console.error("[Asset Presign] Failed:", error);
      return errors.internal(c, "Failed to generate upload URL");
    }
  })

  .post("/confirm", zValidator("json", assetConfirmSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { key, filename, contentType, fileSize, width, height, duration, contentHash, teamId } =
      c.req.valid("json");
    const scope = await resolveLibraryScope(session.user.id, teamId);
    if (!scope) return errors.notFound(c, "Team not found");
    if (!canWriteLibrary(scope)) return errors.forbidden(c, LIBRARY_FORBIDDEN_MESSAGE);

    if (!isValidUploadKey(key, `assets/${session.user.id}/`)) {
      return errors.forbidden(c, "Invalid upload key");
    }

    const r2Service = c.var.r2Service;
    const assetType = contentType.startsWith("video/")
      ? "video"
      : contentType.startsWith("audio/")
        ? "audio"
        : "image";
    const confirm = () =>
      getDb().transaction(async (tx) => {
        const [owner] = await tx
          .select({ id: user.id })
          .from(user)
          .where(eq(user.id, session.user.id))
          .for("update");
        if (!owner) return errors.unauthorized(c);

        // A confirmed folder deletion owns this key even while object cleanup is still pending.
        // Team folder deletion is not implemented yet, so this receipt check is personal-only.
        if (scope.kind === "personal") {
          const [deletedUpload] = await tx
            .select({ folderId: assetFolderDeleteReceipts.folderId })
            .from(assetFolderDeleteReceipts)
            .where(
              and(
                eq(assetFolderDeleteReceipts.userId, session.user.id),
                sql`${assetFolderDeleteReceipts.objectKeys} @> ${JSON.stringify([key])}::jsonb`,
              ),
            )
            .limit(1);
          if (deletedUpload)
            return errors.conflict(c, "This upload was deleted; upload a new file");
        }

        const [existing] = await tx.select().from(assets).where(eq(assets.r2Key, key)).limit(1);
        if (existing) {
          const sameScope =
            existing.teamId === (scope.kind === "team" ? scope.teamId : null) &&
            existing.userId === session.user.id;
          if (!sameScope || existing.type !== assetType) {
            return errors.conflict(c, "Upload key is already in use");
          }
          return ok(c, {
            id: existing.id,
            r2Url: existing.r2Url ? resolveStoredMediaUrl(existing.r2Url) : existing.r2Url,
            type: existing.type,
            title: existing.title,
          });
        }

        // Identical bytes already confirmed by this owner: reuse the stored asset instead of
        // inserting a second row or counting the storage twice. The user row lock above serializes
        // confirms per owner, so this check and the insert below cannot race within the API process.
        if (contentHash) {
          const [duplicate] = await tx
            .select()
            .from(assets)
            .where(and(assetScopeWhere(scope), eq(assets.contentHash, contentHash)))
            .limit(1);
          if (duplicate) {
            try {
              await r2Service.delete(key);
            } catch (deleteErr) {
              console.error(
                "[Asset Presign Confirm] Failed to delete duplicate object:",
                deleteErr,
              );
            }
            return ok(c, {
              id: duplicate.id,
              r2Url: duplicate.r2Url ? resolveStoredMediaUrl(duplicate.r2Url) : duplicate.r2Url,
              type: duplicate.type,
              title: duplicate.title,
              deduplicated: true,
            });
          }
        }

        // Keep HEAD and cleanup DELETE under the owner lock so admission and deletion never race.
        const head = await r2Service.headObject(key);
        if (!head) return errors.badRequest(c, "Uploaded object not found in storage");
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

        const quota = await checkWorkspaceStorageQuota(session.user.id, head.size, tx);
        if (!quota.allowed) {
          try {
            await r2Service.delete(key);
          } catch (deleteErr) {
            console.error("[Asset Presign Confirm] Failed to delete over-quota object:", deleteErr);
          }
          return err(c, 402, "Workspace storage limit reached", ERROR_CODES.INSUFFICIENT_STORAGE);
        }

        const [asset] = await tx
          .insert(assets)
          .values({
            ...assetOwnerValues(scope),
            type: assetType,
            title: filename,
            r2Key: key,
            r2Url: mediaCdnUrl(key),
            mimeType: contentType,
            width,
            height,
            duration: duration ?? null,
            fileSize: head.size,
            contentHash: contentHash ?? null,
          })
          .returning();
        await incrementAssetStorageUsage(session.user.id, assetType, head.size, tx);
        return { created: asset };
      });

    const result = await confirmWithRelay(
      {
        table: assets,
        userId: session.user.id,
        key,
        contentType,
        fileSize,
        maxBytes: assetByteLimit(contentType),
        r2: r2Service,
      },
      confirm,
      () =>
        err(
          c,
          400,
          "Uploaded file size does not match declared size",
          ERROR_CODES.UPLOAD_SIZE_MISMATCH,
        ),
    );
    if (result instanceof Response) return result;

    const created = result.created;
    let coverUrl: string | null = null;
    if (created.type === "video" && created.r2Url && created.r2Key) {
      const cover = await generateUploadVideoCover({
        videoUrl: created.r2Url,
        key: created.r2Key,
        durationSeconds: created.duration,
        r2: r2Service,
      });
      if (cover) {
        coverUrl = cover.coverUrl;
        await getDb()
          .update(assets)
          .set({ thumbnailR2Key: cover.coverKey, thumbnailR2Url: cover.coverUrl })
          .where(eq(assets.id, created.id));
      }
    }

    return ok(
      c,
      {
        id: created.id,
        r2Url: created.r2Url,
        type: created.type,
        title: created.title,
        ...(coverUrl ? { coverUrl } : {}),
      },
      201,
    );
  });
