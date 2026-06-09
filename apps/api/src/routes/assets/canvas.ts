import { zValidator } from "@hono/zod-validator";
import { ERROR_CODES, copyAssetToCanvasSchema, saveFromCanvasSchema } from "@repo/shared";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { getDb } from "../../db";
import { aiImages, assets, projects } from "../../db/schema";
import { getSessionOrMock } from "../../lib/mock-session";
import { err, errors, ok } from "../../lib/response";
import {
  checkWorkspaceStorageQuota,
  incrementAssetStorageUsage,
  incrementCanvasUpload,
} from "../../lib/storage-service";
import "../../services/types";

function extFromKey(key: string): string {
  const parts = key.split(".");
  return parts.length > 1 ? parts[parts.length - 1] : "png";
}

export const canvasRoute = new Hono()
  .post("/save-from-canvas", zValidator("json", saveFromCanvasSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const r2Service = c.var.r2Service;
    if (!r2Service.isConfigured()) {
      return errors.serviceUnavailable(c, "Storage is not configured");
    }

    const { aiImageId, title } = c.req.valid("json");
    const db = getDb();

    const [source] = await db
      .select()
      .from(aiImages)
      .where(and(eq(aiImages.id, aiImageId), eq(aiImages.userId, session.user.id)))
      .limit(1);

    if (!source) return errors.notFound(c, "Image not found");

    const quota = await checkWorkspaceStorageQuota(session.user.id, source.fileSize);
    if (!quota.allowed) {
      return err(c, 402, "Workspace storage limit reached", ERROR_CODES.INSUFFICIENT_STORAGE);
    }

    const ext = extFromKey(source.r2Key);
    const assetKey = r2Service.generateAssetKey(session.user.id, ext);
    const assetUrl = await r2Service.copyObject(source.r2Key, assetKey);

    const assetType = source.mediaType === "video" ? "video" : "image";
    const assetTitle =
      title ?? source.originalFileName ?? source.prompt?.slice(0, 50) ?? `Untitled ${assetType}`;

    const [asset] = await db
      .insert(assets)
      .values({
        userId: session.user.id,
        type: assetType,
        title: assetTitle,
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

    await incrementAssetStorageUsage(session.user.id, assetType, source.fileSize);

    return ok(c, asset, 201);
  })
  .post("/copy-to-canvas", zValidator("json", copyAssetToCanvasSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const r2Service = c.var.r2Service;
    if (!r2Service.isConfigured()) {
      return errors.serviceUnavailable(c, "Storage is not configured");
    }

    const { assetId, projectId } = c.req.valid("json");
    const db = getDb();

    const [asset] = await db
      .select()
      .from(assets)
      .where(and(eq(assets.id, assetId), eq(assets.userId, session.user.id)))
      .limit(1);

    if (!asset) return errors.notFound(c, "Asset not found");
    if (asset.type !== "image" && asset.type !== "video") {
      return errors.badRequest(c, "Cannot add prompt asset to canvas");
    }
    if (!asset.r2Key) {
      return errors.badRequest(c, "Asset has no associated file");
    }

    // Verify project ownership — aiImages.projectId is NOT NULL and the row
    // must belong to the same user.
    const [project] = await db
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.userId, session.user.id)))
      .limit(1);
    if (!project) return errors.notFound(c, "Project not found");

    const fileSize = asset.fileSize ?? 0;
    const quota = await checkWorkspaceStorageQuota(session.user.id, fileSize);
    if (!quota.allowed) {
      return err(c, 402, "Workspace storage limit reached", ERROR_CODES.INSUFFICIENT_STORAGE);
    }

    const ext = extFromKey(asset.r2Key);
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 8);
    const newKey = `projects/${projectId}/images/${timestamp}-${random}.${ext}`;
    const newUrl = await r2Service.copyObject(asset.r2Key, newKey);

    const [aiImage] = await db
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

    await incrementCanvasUpload(session.user.id, fileSize);

    return ok(c, aiImage, 201);
  });
