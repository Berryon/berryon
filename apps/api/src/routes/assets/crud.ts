import { zValidator } from "@hono/zod-validator";
import {
  assetIdsSchema,
  createPromptAssetSchema,
  listAssetsSchema,
  updateAssetSchema,
} from "@repo/shared";
import { and, desc, eq, ilike, isNotNull, isNull, lt } from "drizzle-orm";
import { Hono } from "hono";
import { getDb } from "../../db";
import { assets } from "../../db/schema";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";
import {
  checkStorageQuota,
  decrementStorageUsage,
  incrementStorageUsage,
} from "../../lib/storage-service";
import "../../services/types";

export const crudRoute = new Hono()
  .post("/list", zValidator("json", listAssetsSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { folderId, type, search, cursor, limit, trash } = c.req.valid("json");
    const db = getDb();

    const conditions = [eq(assets.userId, session.user.id)];

    if (trash) {
      conditions.push(isNotNull(assets.deletedAt));
    } else {
      conditions.push(isNull(assets.deletedAt));
    }

    if (type) conditions.push(eq(assets.type, type));
    if (folderId) conditions.push(eq(assets.folderId, folderId));
    if (search) conditions.push(ilike(assets.title, `%${search}%`));
    if (cursor) conditions.push(lt(assets.id, cursor));

    const rows = await db
      .select()
      .from(assets)
      .where(and(...conditions))
      .orderBy(desc(assets.createdAt))
      .limit(limit);

    const nextCursor = rows.length === limit ? rows[rows.length - 1].id : null;

    return ok(c, { items: rows, nextCursor });
  })

  .post("/create-prompt", zValidator("json", createPromptAssetSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { title, content } = c.req.valid("json");
    const db = getDb();
    const fileSize = new TextEncoder().encode(content).length;

    const quota = await checkStorageQuota(session.user.id, fileSize);
    if (!quota.allowed) {
      return errors.badRequest(c, "Storage limit exceeded");
    }

    const [asset] = await db
      .insert(assets)
      .values({
        userId: session.user.id,
        type: "prompt",
        title,
        content,
        fileSize,
      })
      .returning();

    await incrementStorageUsage(session.user.id, "prompt", fileSize);

    return ok(c, asset, 201);
  })

  .post("/update", zValidator("json", updateAssetSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { assetId, title, folderId } = c.req.valid("json");
    const db = getDb();

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (title !== undefined) updates.title = title;
    if (folderId !== undefined) updates.folderId = folderId;

    const [updated] = await db
      .update(assets)
      .set(updates)
      .where(and(eq(assets.id, assetId), eq(assets.userId, session.user.id)))
      .returning();

    if (!updated) return errors.notFound(c, "Asset not found");

    return ok(c, updated);
  })

  .post("/delete", zValidator("json", assetIdsSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { assetIds } = c.req.valid("json");
    const db = getDb();

    for (const id of assetIds) {
      await db
        .update(assets)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(assets.id, id), eq(assets.userId, session.user.id)));
    }

    return ok(c, { deleted: assetIds.length });
  })

  .post("/restore", zValidator("json", assetIdsSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { assetIds } = c.req.valid("json");
    const db = getDb();

    for (const id of assetIds) {
      await db
        .update(assets)
        .set({ deletedAt: null, updatedAt: new Date() })
        .where(and(eq(assets.id, id), eq(assets.userId, session.user.id)));
    }

    return ok(c, { restored: assetIds.length });
  })

  .post("/delete-permanent", zValidator("json", assetIdsSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const r2Service = c.var.r2Service;
    const { assetIds } = c.req.valid("json");
    const db = getDb();

    for (const id of assetIds) {
      const [asset] = await db
        .select()
        .from(assets)
        .where(and(eq(assets.id, id), eq(assets.userId, session.user.id)))
        .limit(1);

      if (!asset) continue;

      if (asset.r2Key && r2Service.isConfigured()) {
        try {
          await r2Service.delete(asset.r2Key);
        } catch (error) {
          console.error(`[Asset] Failed to delete R2 object ${asset.r2Key}:`, error);
        }
      }

      await db.delete(assets).where(eq(assets.id, id));
      await decrementStorageUsage(
        session.user.id,
        asset.type as "image" | "video" | "prompt",
        asset.fileSize,
      );
    }

    return ok(c, { deleted: assetIds.length });
  });
