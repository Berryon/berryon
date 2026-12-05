import { randomUUID } from "node:crypto";
import { zValidator } from "@hono/zod-validator";
import { copyAssetToCanvasSchema, ERROR_CODES, saveFromCanvasSchema } from "@repo/shared";
import { and, eq, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { getDb } from "../../db";
import { aiImages, assetFolders, assets, projects, user } from "../../db/schema";
import { assetScopeWhere, resolveLibraryScope } from "../../lib/library-scope";
import { getSessionOrMock } from "../../lib/mock-session";
import { err, errors, ok } from "../../lib/response";
import {
  checkWorkspaceStorageQuota,
  incrementAssetStorageUsage,
  incrementCanvasUpload,
} from "../../lib/storage-service";
import type { IR2Service } from "../../services/types";

function extFromKey(key: string): string {
  const parts = key.split(".");
  return parts.length > 1 ? parts[parts.length - 1] : "png";
}

class CanvasStorageError extends Error {
  constructor(
    readonly status: 402 | 404,
    message: string,
  ) {
    super(message);
  }
}

async function lockOwner(db: Pick<ReturnType<typeof getDb>, "select">, ownerId: string) {
  const [owner] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.id, ownerId))
    .for("update");
  if (!owner) throw new CanvasStorageError(404, "Storage owner is unavailable");
}

async function cleanupCopy(r2: IR2Service, key: string) {
  try {
    await r2.delete(key);
  } catch (error) {
    console.error("[Asset Canvas] Failed to clean uncommitted copy:", key, error);
  }
}

export const canvasRoute = new Hono()
  .post("/save-from-canvas", zValidator("json", saveFromCanvasSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { aiImageId, title, folderId, teamId } = c.req.valid("json");
    if (teamId) {
      return errors.badRequest(c, "Saving into a team library is not supported yet");
    }

    const r2Service = c.var.r2Service;
    if (!r2Service.isConfigured()) {
      return errors.serviceUnavailable(c, "Storage is not configured");
    }

    const db = getDb();

    const [source] = await db
      .select()
      .from(aiImages)
      .where(and(eq(aiImages.id, aiImageId), eq(aiImages.userId, session.user.id)))
      .limit(1);

    if (!source) return errors.notFound(c, "Image not found");

    if (folderId) {
      const [folder] = await db
        .select({ id: assetFolders.id })
        .from(assetFolders)
        .where(
          and(
            eq(assetFolders.id, folderId),
            eq(assetFolders.userId, session.user.id),
            isNull(assetFolders.teamId),
          ),
        )
        .limit(1);
      if (!folder) return errors.notFound(c, "Folder not found");
    }

    const quota = await checkWorkspaceStorageQuota(session.user.id, source.fileSize);
    if (!quota.allowed) {
      return err(c, 402, "Workspace storage limit reached", ERROR_CODES.INSUFFICIENT_STORAGE);
    }

    const ext = extFromKey(source.r2Key);
    const assetKey = r2Service.generateAssetKey(session.user.id, ext);
    try {
      const assetUrl = await r2Service.copyObject(source.r2Key, assetKey);
      const assetType = source.mediaType === "video" ? "video" : "image";
      const assetTitle =
        title ?? source.originalFileName ?? source.prompt?.slice(0, 50) ?? `Untitled ${assetType}`;
      const asset = await db.transaction(async (tx) => {
        await lockOwner(tx, session.user.id);
        if (!(await checkWorkspaceStorageQuota(session.user.id, source.fileSize, tx)).allowed)
          throw new CanvasStorageError(402, "Workspace storage limit reached");
        if (folderId) {
          const [folder] = await tx
            .select({ id: assetFolders.id })
            .from(assetFolders)
            .where(
              and(
                eq(assetFolders.id, folderId),
                eq(assetFolders.userId, session.user.id),
                isNull(assetFolders.teamId),
              ),
            )
            .for("share");
          if (!folder) throw new CanvasStorageError(404, "Folder not found");
        }
        const [saved] = await tx
          .insert(assets)
          .values({
            userId: session.user.id,
            type: assetType,
            title: assetTitle,
            folderId: folderId ?? null,
            r2Key: assetKey,
            r2Url: assetUrl,
            mimeType: source.mimeType,
            width: source.width,
            height: source.height,
            duration: source.duration,
            fileSize: source.fileSize,
            sourceAiImageId: source.id,
          })
          .returning();
        await incrementAssetStorageUsage(session.user.id, assetType, source.fileSize, tx);
        return saved;
      });
      return ok(c, asset, 201);
    } catch (error) {
      try {
        // Wait for any commit to settle before deciding whether this unique key is disposable.
        const saved = await db.transaction(async (tx) => {
          await lockOwner(tx, session.user.id);
          const [row] = await tx
            .select()
            .from(assets)
            .where(
              and(
                eq(assets.r2Key, assetKey),
                eq(assets.userId, session.user.id),
                isNull(assets.teamId),
              ),
            )
            .limit(1);
          return row;
        });
        if (saved) return ok(c, saved, 201);
      } catch (readError) {
        console.error(
          "[Asset Canvas] Save outcome unknown; retaining object:",
          assetKey,
          readError,
        );
        return errors.internal(c, "Save outcome is unknown");
      }
      await cleanupCopy(r2Service, assetKey);
      if (error instanceof CanvasStorageError)
        return err(
          c,
          error.status,
          error.message,
          error.status === 402 ? ERROR_CODES.INSUFFICIENT_STORAGE : "NOT_FOUND",
        );
      console.error("[Asset Canvas] Failed to save copy:", error);
      return errors.internal(c, "Failed to save asset");
    }
  })
  .post("/copy-to-canvas", zValidator("json", copyAssetToCanvasSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const r2Service = c.var.r2Service;
    if (!r2Service.isConfigured()) {
      return errors.serviceUnavailable(c, "Storage is not configured");
    }

    const { assetId, projectId, teamId } = c.req.valid("json");
    const scope = await resolveLibraryScope(session.user.id, teamId);
    if (!scope) return errors.notFound(c, "Team not found");
    const db = getDb();

    const [asset] = await db
      .select()
      .from(assets)
      .where(and(eq(assets.id, assetId), assetScopeWhere(scope)))
      .limit(1);

    if (!asset) return errors.notFound(c, "Asset not found");
    // The canvas renders image and video shapes; audio assets have no canvas representation.
    if (asset.type !== "image" && asset.type !== "video") {
      return errors.badRequest(c, "Only image and video assets can be added to the canvas");
    }
    if (!asset.r2Key) {
      return errors.badRequest(c, "Asset has no associated file");
    }

    // Verify project ownership — aiImages.projectId is NOT NULL and the row
    // must belong to the same user.
    const [project] = await db
      .select({ id: projects.id })
      .from(projects)
      .where(
        and(
          eq(projects.id, projectId),
          eq(projects.userId, session.user.id),
          isNull(projects.deletedAt),
        ),
      )
      .limit(1);
    if (!project) return errors.notFound(c, "Project not found");

    const fileSize = asset.fileSize ?? 0;
    const quota = await checkWorkspaceStorageQuota(session.user.id, fileSize);
    if (!quota.allowed) {
      return err(c, 402, "Workspace storage limit reached", ERROR_CODES.INSUFFICIENT_STORAGE);
    }

    const ext = extFromKey(asset.r2Key);
    const newKey = `projects/${projectId}/images/${randomUUID()}.${ext}`;
    try {
      const newUrl = await r2Service.copyObject(asset.r2Key, newKey);
      const aiImage = await db.transaction(async (tx) => {
        await lockOwner(tx, session.user.id);
        if (!(await checkWorkspaceStorageQuota(session.user.id, fileSize, tx)).allowed)
          throw new CanvasStorageError(402, "Workspace storage limit reached");
        const [ownedProject] = await tx
          .select({ id: projects.id })
          .from(projects)
          .where(
            and(
              eq(projects.id, projectId),
              eq(projects.userId, session.user.id),
              isNull(projects.deletedAt),
            ),
          )
          .for("share");
        if (!ownedProject) throw new CanvasStorageError(404, "Project not found");
        const [saved] = await tx
          .insert(aiImages)
          .values({
            projectId,
            userId: session.user.id,
            source: "upload",
            mediaType: asset.type,
            originalFileName: asset.title,
            r2Key: newKey,
            r2Url: newUrl,
            width: asset.width ?? 0,
            height: asset.height ?? 0,
            fileSize,
            mimeType: asset.mimeType ?? (asset.type === "video" ? "video/mp4" : "image/png"),
            duration: asset.duration ?? null,
            creditsUsed: 0,
            status: "completed",
          })
          .returning();
        await incrementCanvasUpload(session.user.id, fileSize, tx);
        return saved;
      });
      return ok(c, aiImage, 201);
    } catch (error) {
      try {
        const saved = await db.transaction(async (tx) => {
          await lockOwner(tx, session.user.id);
          const [row] = await tx
            .select()
            .from(aiImages)
            .where(and(eq(aiImages.r2Key, newKey), eq(aiImages.userId, session.user.id)))
            .limit(1);
          return row;
        });
        if (saved) return ok(c, saved, 201);
      } catch (readError) {
        console.error("[Asset Canvas] Copy outcome unknown; retaining object:", newKey, readError);
        return errors.internal(c, "Copy outcome is unknown");
      }
      await cleanupCopy(r2Service, newKey);
      if (error instanceof CanvasStorageError)
        return err(
          c,
          error.status,
          error.message,
          error.status === 402 ? ERROR_CODES.INSUFFICIENT_STORAGE : "NOT_FOUND",
        );
      console.error("[Asset Canvas] Failed to copy to canvas:", error);
      return errors.internal(c, "Failed to copy asset to canvas");
    }
  });
