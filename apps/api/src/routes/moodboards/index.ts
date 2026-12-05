import { zValidator } from "@hono/zod-validator";
import {
  addMoodboardFromUrlSchema,
  addMoodboardItemsSchema,
  createMoodboardSchema,
  deleteMoodboardSchema,
  duplicateMoodboardSchema,
  getMoodboardSchema,
  listMoodboardsSchema,
  removeMoodboardItemsSchema,
  reorderMoodboardItemsSchema,
  updateMoodboardSchema,
} from "@repo/shared";
import type { SQL } from "drizzle-orm";
import { and, desc, eq, ilike, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { Hono } from "hono";
import { getDb } from "../../db";
import { assets, moodboardItems, moodboards, user } from "../../db/schema";
import { getSessionOrMock } from "../../lib/mock-session";
import type { UploadResult } from "../../lib/r2";
import { errors, ok } from "../../lib/response";
import { checkWorkspaceStorageQuota, incrementAssetStorageUsage } from "../../lib/storage-service";
import {
  assertMoodboardExists,
  assertOwnedImageAssets,
  loadMoodboardDetail,
  loadMoodboardSummaries,
} from "./read-model";
import { downloadRemoteImage, RemoteImageDownloadError } from "./remote-image";

type MoodboardRow = typeof moodboards.$inferSelect;
type MoodboardCursor = { updatedAt: Date; id: string };

function normalizeTags(tags: string[] | undefined): string[] | undefined {
  if (!tags) return undefined;
  return [...new Set(tags.map((tag) => tag.trim()).filter(Boolean))];
}

function encodeMoodboardCursor(board: MoodboardRow): string {
  const payload = JSON.stringify({ updatedAt: board.updatedAt.toISOString(), id: board.id });
  return Buffer.from(payload, "utf8").toString("base64url");
}

function parseMoodboardCursor(cursor: string): MoodboardCursor | null {
  try {
    const decoded = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as {
      updatedAt?: unknown;
      id?: unknown;
    };
    if (typeof decoded.updatedAt !== "string" || typeof decoded.id !== "string") return null;
    const updatedAt = new Date(decoded.updatedAt);
    if (Number.isNaN(updatedAt.getTime())) return null;
    return { updatedAt, id: decoded.id };
  } catch {
    return null;
  }
}

const moodboardsRoute = new Hono()
  .post("/list", zValidator("json", listMoodboardsSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { search, cursor, limit } = c.req.valid("json");
    const db = getDb();
    const conditions: SQL[] = [
      eq(moodboards.userId, session.user.id),
      isNull(moodboards.deletedAt),
    ];

    if (search) {
      const query = `%${search}%`;
      const searchCondition = or(
        ilike(moodboards.name, query),
        ilike(moodboards.description, query),
        ilike(moodboards.styleSummary, query),
      );
      if (searchCondition) conditions.push(searchCondition);
    }
    if (cursor) {
      const parsedCursor = parseMoodboardCursor(cursor);
      if (!parsedCursor) return errors.badRequest(c, "Invalid moodboard list cursor");
      conditions.push(
        or(
          lt(moodboards.updatedAt, parsedCursor.updatedAt),
          and(eq(moodboards.updatedAt, parsedCursor.updatedAt), lt(moodboards.id, parsedCursor.id)),
        )!,
      );
    }

    const rows = await db
      .select()
      .from(moodboards)
      .where(and(...conditions))
      .orderBy(desc(moodboards.updatedAt), desc(moodboards.id))
      .limit(limit);

    const items = await loadMoodboardSummaries(session.user.id, rows);
    const nextCursor = rows.length === limit ? encodeMoodboardCursor(rows[rows.length - 1]) : null;

    return ok(c, { items, nextCursor });
  })

  .post("/get", zValidator("json", getMoodboardSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { moodboardId } = c.req.valid("json");
    const detail = await loadMoodboardDetail(session.user.id, moodboardId);
    if (!detail) return errors.notFound(c, "Moodboard not found");

    return ok(c, detail);
  })

  .post("/create", zValidator("json", createMoodboardSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const input = c.req.valid("json");
    const assetIds = [...new Set(input.assetIds ?? [])];
    const ownedAssets = await assertOwnedImageAssets(session.user.id, assetIds);
    if (!ownedAssets) return errors.badRequest(c, "Moodboard images must be owned image assets");

    if (input.coverAssetId) {
      const coverAsset = await assertOwnedImageAssets(session.user.id, [input.coverAssetId]);
      if (!coverAsset) return errors.badRequest(c, "Cover image must be an owned image asset");
    }

    const db = getDb();
    const inserted = await db.transaction(async (tx) => {
      const [board] = await tx
        .insert(moodboards)
        .values({
          userId: session.user.id,
          name: input.name.trim(),
          description: input.description?.trim() ?? "",
          tags: normalizeTags(input.tags) ?? [],
          styleSummary: input.styleSummary?.trim() ?? "",
          coverAssetId: input.coverAssetId ?? ownedAssets[0]?.id ?? null,
        })
        .returning();

      if (ownedAssets.length > 0) {
        await tx.insert(moodboardItems).values(
          ownedAssets.map((asset, index) => ({
            moodboardId: board.id,
            assetId: asset.id,
            sortOrder: index,
          })),
        );
      }

      return board;
    });

    const detail = await loadMoodboardDetail(session.user.id, inserted.id);
    return ok(c, detail, 201);
  })

  .post("/update", zValidator("json", updateMoodboardSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const input = c.req.valid("json");
    const board = await assertMoodboardExists(session.user.id, input.moodboardId);
    if (!board) return errors.notFound(c, "Moodboard not found");

    if (input.coverAssetId) {
      const coverAsset = await assertOwnedImageAssets(session.user.id, [input.coverAssetId]);
      if (!coverAsset) return errors.badRequest(c, "Cover image must be an owned image asset");
    }

    const updates: Partial<typeof moodboards.$inferInsert> = { updatedAt: new Date() };
    if (input.name !== undefined) updates.name = input.name.trim();
    if (input.description !== undefined) updates.description = input.description.trim();
    if (input.tags !== undefined) updates.tags = normalizeTags(input.tags) ?? [];
    if (input.styleSummary !== undefined) updates.styleSummary = input.styleSummary.trim();
    if (input.coverAssetId !== undefined) updates.coverAssetId = input.coverAssetId;

    const db = getDb();
    await db.update(moodboards).set(updates).where(eq(moodboards.id, board.id));

    const detail = await loadMoodboardDetail(session.user.id, board.id);
    return ok(c, detail);
  })

  .post("/delete", zValidator("json", deleteMoodboardSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { moodboardId } = c.req.valid("json");
    const db = getDb();
    const [deleted] = await db
      .update(moodboards)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(moodboards.id, moodboardId), eq(moodboards.userId, session.user.id)))
      .returning();

    if (!deleted) return errors.notFound(c, "Moodboard not found");
    return ok(c, { deleted: true });
  })

  .post("/duplicate", zValidator("json", duplicateMoodboardSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { moodboardId, name } = c.req.valid("json");
    const source = await loadMoodboardDetail(session.user.id, moodboardId);
    if (!source) return errors.notFound(c, "Moodboard not found");

    const db = getDb();
    const inserted = await db.transaction(async (tx) => {
      const [board] = await tx
        .insert(moodboards)
        .values({
          userId: session.user.id,
          name: name?.trim() || `${source.name} Copy`,
          description: source.description,
          tags: source.tags,
          styleSummary: source.styleSummary,
          coverAssetId: source.coverImage?.assetId ?? null,
        })
        .returning();

      if (source.items.length > 0) {
        await tx.insert(moodboardItems).values(
          source.items.map((item) => ({
            moodboardId: board.id,
            assetId: item.assetId,
            note: item.note,
            sortOrder: item.sortOrder,
          })),
        );
      }

      return board;
    });

    const detail = await loadMoodboardDetail(session.user.id, inserted.id);
    return ok(c, detail, 201);
  })

  .post("/add-items", zValidator("json", addMoodboardItemsSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { moodboardId, assetIds } = c.req.valid("json");
    const board = await assertMoodboardExists(session.user.id, moodboardId);
    if (!board) return errors.notFound(c, "Moodboard not found");

    const ownedAssets = await assertOwnedImageAssets(session.user.id, assetIds);
    if (!ownedAssets) return errors.badRequest(c, "Moodboard images must be owned image assets");

    const db = getDb();
    await db.transaction(async (tx) => {
      const existing = await tx
        .select({ assetId: moodboardItems.assetId })
        .from(moodboardItems)
        .where(eq(moodboardItems.moodboardId, board.id));
      const existingAssetIds = new Set(existing.map((item) => item.assetId));
      const newAssets = ownedAssets.filter((asset) => !existingAssetIds.has(asset.id));
      const maxSort = await tx
        .select({ value: sql<number>`coalesce(max(${moodboardItems.sortOrder}), -1)::int` })
        .from(moodboardItems)
        .where(eq(moodboardItems.moodboardId, board.id));
      const startSort = (maxSort[0]?.value ?? -1) + 1;

      if (newAssets.length > 0) {
        await tx.insert(moodboardItems).values(
          newAssets.map((asset, index) => ({
            moodboardId: board.id,
            assetId: asset.id,
            sortOrder: startSort + index,
          })),
        );
      }

      await tx.update(moodboards).set({ updatedAt: new Date() }).where(eq(moodboards.id, board.id));
    });

    const detail = await loadMoodboardDetail(session.user.id, board.id);
    return ok(c, detail);
  })

  .post("/add-from-url", zValidator("json", addMoodboardFromUrlSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { moodboardId, url, title } = c.req.valid("json");
    const board = await assertMoodboardExists(session.user.id, moodboardId);
    if (!board) return errors.notFound(c, "Moodboard not found");

    const r2Service = c.var.r2Service;
    if (!r2Service.isConfigured()) {
      return errors.serviceUnavailable(c, "Storage is not configured");
    }

    let image: Awaited<ReturnType<typeof downloadRemoteImage>>;
    try {
      image = await downloadRemoteImage(url, title);
    } catch (error) {
      if (error instanceof RemoteImageDownloadError) {
        return errors.badRequest(c, error.message);
      }
      console.error("[Moodboards] Failed to download linked image:", error);
      return errors.internal(c, "Failed to download linked image");
    }

    const quota = await checkWorkspaceStorageQuota(session.user.id, image.fileSize);
    if (!quota.allowed) {
      return errors.badRequest(c, "Storage limit exceeded");
    }

    const assetKey = r2Service.generateAssetKey(session.user.id, image.ext);
    let uploaded: UploadResult;
    try {
      uploaded = await r2Service.upload({
        key: assetKey,
        data: image.data,
        contentType: image.contentType,
      });
    } catch (error) {
      console.error("[Moodboards] Failed to store linked image:", error);
      return errors.internal(c, "Failed to store linked image");
    }

    const db = getDb();
    const quotaExceeded = new Error("Storage limit exceeded");
    const boardUnavailable = new Error("Moodboard not found");
    try {
      await db.transaction(async (tx) => {
        await tx
          .select({ id: user.id })
          .from(user)
          .where(eq(user.id, session.user.id))
          .for("update");
        if (!(await checkWorkspaceStorageQuota(session.user.id, uploaded.size, tx)).allowed)
          throw quotaExceeded;
        const [currentBoard] = await tx
          .select({ id: moodboards.id })
          .from(moodboards)
          .where(
            and(
              eq(moodboards.id, board.id),
              eq(moodboards.userId, session.user.id),
              isNull(moodboards.deletedAt),
            ),
          )
          .for("update");
        if (!currentBoard) throw boardUnavailable;
        const [asset] = await tx
          .insert(assets)
          .values({
            userId: session.user.id,
            type: "image",
            title: image.title,
            r2Key: assetKey,
            r2Url: uploaded.url,
            mimeType: image.contentType,
            width: image.width,
            height: image.height,
            fileSize: uploaded.size,
          })
          .returning();

        const maxSort = await tx
          .select({ value: sql<number>`coalesce(max(${moodboardItems.sortOrder}), -1)::int` })
          .from(moodboardItems)
          .where(eq(moodboardItems.moodboardId, board.id));

        await tx.insert(moodboardItems).values({
          moodboardId: board.id,
          assetId: asset.id,
          sortOrder: (maxSort[0]?.value ?? -1) + 1,
        });
        await tx
          .update(moodboards)
          .set({ updatedAt: new Date() })
          .where(eq(moodboards.id, board.id));
        await incrementAssetStorageUsage(session.user.id, "image", uploaded.size, tx);
      });
    } catch (error) {
      let stored: typeof assets.$inferSelect | undefined;
      try {
        // The owner lock waits out an uncertain commit before deciding whether cleanup is safe.
        stored = await db.transaction(async (tx) => {
          await tx
            .select({ id: user.id })
            .from(user)
            .where(eq(user.id, session.user.id))
            .for("update");
          const [asset] = await tx.select().from(assets).where(eq(assets.r2Key, assetKey)).limit(1);
          return asset;
        });
      } catch (recoveryError) {
        console.error(
          "[Moodboards] Commit outcome unknown; retaining linked image:",
          assetKey,
          recoveryError,
        );
        if (error === quotaExceeded) return errors.badRequest(c, "Storage limit exceeded");
        if (error === boardUnavailable) return errors.notFound(c, "Moodboard not found");
        return errors.internal(c, "Failed to save linked image");
      }
      if (stored) {
        if (stored.userId !== session.user.id)
          return errors.internal(c, "Failed to save linked image");
      } else {
        try {
          await r2Service.delete(assetKey);
        } catch (deleteError) {
          console.error(
            "[Moodboards] Failed to delete unreferenced linked image:",
            assetKey,
            deleteError,
          );
        }
        if (error === quotaExceeded) return errors.badRequest(c, "Storage limit exceeded");
        if (error === boardUnavailable) return errors.notFound(c, "Moodboard not found");
        console.error("[Moodboards] Failed to save linked image:", error);
        return errors.internal(c, "Failed to save linked image");
      }
    }

    const detail = await loadMoodboardDetail(session.user.id, board.id);
    return ok(c, detail, 201);
  })

  .post("/remove-items", zValidator("json", removeMoodboardItemsSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { moodboardId, itemIds } = c.req.valid("json");
    const board = await assertMoodboardExists(session.user.id, moodboardId);
    if (!board) return errors.notFound(c, "Moodboard not found");

    const db = getDb();
    await db.transaction(async (tx) => {
      await tx
        .delete(moodboardItems)
        .where(and(eq(moodboardItems.moodboardId, board.id), inArray(moodboardItems.id, itemIds)));
      await tx.update(moodboards).set({ updatedAt: new Date() }).where(eq(moodboards.id, board.id));
    });

    const detail = await loadMoodboardDetail(session.user.id, board.id);
    return ok(c, detail);
  })

  .post("/reorder-items", zValidator("json", reorderMoodboardItemsSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { moodboardId, items } = c.req.valid("json");
    const board = await assertMoodboardExists(session.user.id, moodboardId);
    if (!board) return errors.notFound(c, "Moodboard not found");

    const db = getDb();
    const existing = await db
      .select({ id: moodboardItems.id })
      .from(moodboardItems)
      .where(
        and(
          eq(moodboardItems.moodboardId, board.id),
          inArray(
            moodboardItems.id,
            items.map((item) => item.itemId),
          ),
        ),
      );
    if (existing.length !== items.length) {
      return errors.badRequest(c, "All reordered items must belong to the moodboard");
    }

    await db.transaction(async (tx) => {
      for (const item of items) {
        await tx
          .update(moodboardItems)
          .set({ sortOrder: item.sortOrder, updatedAt: new Date() })
          .where(and(eq(moodboardItems.moodboardId, board.id), eq(moodboardItems.id, item.itemId)));
      }
      await tx.update(moodboards).set({ updatedAt: new Date() }).where(eq(moodboards.id, board.id));
    });

    const detail = await loadMoodboardDetail(session.user.id, board.id);
    return ok(c, detail);
  });

export default moodboardsRoute;
