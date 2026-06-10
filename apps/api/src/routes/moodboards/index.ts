import { zValidator } from "@hono/zod-validator";
import type { MoodboardDetail, MoodboardImage, MoodboardSummary } from "@repo/shared";
import {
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
import { and, asc, desc, eq, ilike, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { Hono } from "hono";
import { getDb } from "../../db";
import { assets, moodboardItems, moodboards } from "../../db/schema";
import { getSessionOrMock } from "../../lib/mock-session";
import { errors, ok } from "../../lib/response";

type AssetRow = typeof assets.$inferSelect;
type MoodboardRow = typeof moodboards.$inferSelect;
type MoodboardItemRow = typeof moodboardItems.$inferSelect;
type JoinedMoodboardItem = { item: MoodboardItemRow; asset: AssetRow };
type MoodboardCursor = { updatedAt: Date; id: string };

function toIso(value: Date): string {
  return value.toISOString();
}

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

function toMoodboardImage(asset: AssetRow): MoodboardImage {
  return {
    assetId: asset.id,
    title: asset.title,
    url: asset.r2Url ?? "",
    thumbnailUrl: asset.thumbnailR2Url ?? null,
    width: asset.width,
    height: asset.height,
  };
}

function buildMoodboardSummary(
  board: MoodboardRow,
  groupedItems: Map<string, JoinedMoodboardItem[]>,
  coverAssets: Map<string, AssetRow>,
): MoodboardSummary {
  const items = groupedItems.get(board.id) ?? [];
  const previewImages = items.slice(0, 4).map(({ asset }) => toMoodboardImage(asset));
  const coverAsset = board.coverAssetId ? coverAssets.get(board.coverAssetId) : null;

  return {
    id: board.id,
    name: board.name,
    description: board.description,
    tags: board.tags,
    styleSummary: board.styleSummary,
    imageCount: items.length,
    coverImage: coverAsset ? toMoodboardImage(coverAsset) : (previewImages[0] ?? null),
    previewImages,
    createdAt: toIso(board.createdAt),
    updatedAt: toIso(board.updatedAt),
  };
}

function buildMoodboardDetail(
  board: MoodboardRow,
  groupedItems: Map<string, JoinedMoodboardItem[]>,
  coverAssets: Map<string, AssetRow>,
): MoodboardDetail {
  const summary = buildMoodboardSummary(board, groupedItems, coverAssets);
  const items = (groupedItems.get(board.id) ?? []).map(({ item, asset }) => ({
    id: item.id,
    assetId: item.assetId,
    note: item.note,
    sortOrder: item.sortOrder,
    image: toMoodboardImage(asset),
    createdAt: toIso(item.createdAt),
    updatedAt: toIso(item.updatedAt),
  }));

  return { ...summary, items };
}

async function loadMoodboardRows(userId: string, boardIds: string[]) {
  if (boardIds.length === 0) {
    return {
      groupedItems: new Map<string, JoinedMoodboardItem[]>(),
      coverAssets: new Map<string, AssetRow>(),
    };
  }

  const db = getDb();
  const rows = await db
    .select({ item: moodboardItems, asset: assets })
    .from(moodboardItems)
    .innerJoin(assets, eq(moodboardItems.assetId, assets.id))
    .where(and(inArray(moodboardItems.moodboardId, boardIds), eq(assets.userId, userId)))
    .orderBy(asc(moodboardItems.sortOrder), asc(moodboardItems.createdAt));

  const groupedItems = new Map<string, JoinedMoodboardItem[]>();
  for (const row of rows) {
    const list = groupedItems.get(row.item.moodboardId) ?? [];
    list.push(row);
    groupedItems.set(row.item.moodboardId, list);
  }

  return { groupedItems, coverAssets: new Map<string, AssetRow>() };
}

async function loadCoverAssets(userId: string, boards: MoodboardRow[]) {
  const coverIds = [
    ...new Set(boards.map((board) => board.coverAssetId).filter((id): id is string => Boolean(id))),
  ];
  if (coverIds.length === 0) return new Map<string, AssetRow>();

  const db = getDb();
  const rows = await db
    .select()
    .from(assets)
    .where(and(eq(assets.userId, userId), inArray(assets.id, coverIds), eq(assets.type, "image")));

  return new Map(rows.map((asset) => [asset.id, asset]));
}

async function loadMoodboardDetail(userId: string, moodboardId: string) {
  const db = getDb();
  const [board] = await db
    .select()
    .from(moodboards)
    .where(
      and(
        eq(moodboards.id, moodboardId),
        eq(moodboards.userId, userId),
        isNull(moodboards.deletedAt),
      ),
    )
    .limit(1);

  if (!board) return null;

  const { groupedItems } = await loadMoodboardRows(userId, [board.id]);
  const coverAssets = await loadCoverAssets(userId, [board]);
  return buildMoodboardDetail(board, groupedItems, coverAssets);
}

async function assertOwnedImageAssets(userId: string, assetIds: string[]) {
  const uniqueIds = [...new Set(assetIds)];
  if (uniqueIds.length === 0) return [];

  const db = getDb();
  const rows = await db
    .select()
    .from(assets)
    .where(and(eq(assets.userId, userId), eq(assets.type, "image"), inArray(assets.id, uniqueIds)));

  if (rows.length !== uniqueIds.length) {
    return null;
  }

  const assetsById = new Map(rows.map((asset) => [asset.id, asset]));
  return uniqueIds
    .map((id) => assetsById.get(id))
    .filter((asset): asset is AssetRow => Boolean(asset));
}

async function assertMoodboardExists(userId: string, moodboardId: string) {
  const db = getDb();
  const [board] = await db
    .select()
    .from(moodboards)
    .where(
      and(
        eq(moodboards.id, moodboardId),
        eq(moodboards.userId, userId),
        isNull(moodboards.deletedAt),
      ),
    )
    .limit(1);
  return board ?? null;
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

    const boardIds = rows.map((board) => board.id);
    const { groupedItems } = await loadMoodboardRows(session.user.id, boardIds);
    const coverAssets = await loadCoverAssets(session.user.id, rows);
    const items = rows.map((board) => buildMoodboardSummary(board, groupedItems, coverAssets));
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
