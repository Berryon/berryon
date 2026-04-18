import { zValidator } from "@hono/zod-validator";
import { insertToCanvasSchema, saveFromCanvasSchema } from "@repo/shared";
import { and, eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import { getDb } from "../../db";
import { aiImages, assets, projects } from "../../db/schema";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { checkStorageQuota, incrementStorageUsage } from "../../lib/storage-service";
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

    const quota = await checkStorageQuota(session.user.id, source.fileSize);
    if (!quota.allowed) {
      return errors.badRequest(c, "Storage limit exceeded");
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

    await incrementStorageUsage(session.user.id, assetType, source.fileSize);

    return ok(c, asset, 201);
  })

  .post("/insert-to-canvas", zValidator("json", insertToCanvasSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const r2Service = c.var.r2Service;
    if (!r2Service.isConfigured()) {
      return errors.serviceUnavailable(c, "Storage is not configured");
    }

    const { assetIds, projectId } = c.req.valid("json");
    const db = getDb();

    const [project] = await db
      .select()
      .from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.userId, session.user.id)))
      .limit(1);

    if (!project) return errors.notFound(c, "Project not found");

    const sourceAssets = await db
      .select()
      .from(assets)
      .where(and(inArray(assets.id, assetIds), eq(assets.userId, session.user.id)));

    const mediaAssets = sourceAssets.filter((a) => a.type !== "prompt");
    if (mediaAssets.length === 0) {
      return errors.badRequest(c, "No media assets to insert");
    }

    const inserted = [];
    for (const asset of mediaAssets) {
      if (!asset.r2Key) continue;

      const ext = extFromKey(asset.r2Key);
      const projectKey = r2Service.generateImageKey(session.user.id, projectId);
      const finalKey = projectKey.replace(/\.png$/, `.${ext}`);
      const cdnUrl = await r2Service.copyObject(asset.r2Key, finalKey);

      const [newImage] = await db
        .insert(aiImages)
        .values({
          projectId,
          userId: session.user.id,
          source: "upload",
          mediaType: asset.type === "video" ? "video" : "image",
          originalFileName: asset.title,
          r2Key: finalKey,
          r2Url: cdnUrl,
          width: asset.width ?? 512,
          height: asset.height ?? 512,
          fileSize: asset.fileSize,
          mimeType: asset.mimeType ?? "image/png",
          duration: asset.duration,
          creditsUsed: 0,
        })
        .returning();

      inserted.push({
        aiImageId: newImage.id,
        assetId: asset.id,
        r2Url: newImage.r2Url,
        width: newImage.width,
        height: newImage.height,
        mediaType: newImage.mediaType,
      });
    }

    return ok(c, { inserted });
  });
