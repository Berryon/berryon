import { zValidator } from "@hono/zod-validator";
import { saveFromCanvasSchema } from "@repo/shared";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { getDb } from "../../db";
import { aiImages, assets } from "../../db/schema";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import { checkStorageQuota, incrementStorageUsage } from "../../lib/storage-service";
import "../../services/types";

function extFromKey(key: string): string {
  const parts = key.split(".");
  return parts.length > 1 ? parts[parts.length - 1] : "png";
}

export const canvasRoute = new Hono().post(
  "/save-from-canvas",
  zValidator("json", saveFromCanvasSchema),
  async (c) => {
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
  },
);
