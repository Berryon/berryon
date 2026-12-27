import { zValidator } from "@hono/zod-validator";
import {
  assetIdsSchema,
  createPromptAssetSchema,
  ERROR_CODES,
  listAssetsSchema,
  updateAssetSchema,
} from "@repo/shared";
import { and, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Hono } from "hono";
import { getDb } from "../../db";
import { assetFolders, assets, user } from "../../db/schema";
import { mediaCdnUrl, resolveStoredMediaUrl } from "../../lib/media-url";
import { getSessionOrMock } from "../../lib/mock-session";
import { err, errors, ok } from "../../lib/response";
import {
  checkWorkspaceStorageQuota,
  decrementAssetStorageUsage,
  incrementAssetStorageUsage,
  isMeteredAssetType,
} from "../../lib/storage-service";
import "../../services/types";
import {
  assetOwnerValues,
  assetScopeWhere,
  canWriteLibrary,
  folderScopeWhere,
  LIBRARY_FORBIDDEN_MESSAGE,
  resolveLibraryScope,
} from "../../lib/library-scope";
import { lockLibraryFolders } from "./folder-tree";

export const crudRoute = new Hono()
  .post("/list", zValidator("json", listAssetsSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { folderId, type, search, favoriteOnly, cursor, limit, teamId } = c.req.valid("json");
    const scope = await resolveLibraryScope(session.user.id, teamId);
    if (!scope) return errors.notFound(c, "Team not found");
    const db = getDb();

    const conditions = [assetScopeWhere(scope)];

    if (type) conditions.push(eq(assets.type, type));
    if (folderId === null) conditions.push(isNull(assets.folderId));
    else if (folderId !== undefined) conditions.push(eq(assets.folderId, folderId));
    if (search) conditions.push(ilike(assets.title, `%${search}%`));
    // Favorites are cross-folder: this composes with the other filters instead of replacing them.
    if (favoriteOnly === true) conditions.push(eq(assets.isFavorite, true));
    if (cursor) {
      const cursorAsset = alias(assets, "cursor_asset");
      const cursorRow = db
        .select({ createdAt: cursorAsset.createdAt, id: cursorAsset.id })
        .from(cursorAsset)
        .where(
          and(
            eq(cursorAsset.id, cursor),
            scope.kind === "personal"
              ? and(eq(cursorAsset.userId, scope.userId), isNull(cursorAsset.teamId))
              : eq(cursorAsset.teamId, scope.teamId),
          ),
        );
      // Compare inside PostgreSQL: JS Date would truncate the cursor's microseconds.
      // An absent or foreign cursor yields NULL, so no rows match the comparison.
      conditions.push(sql`(${assets.createdAt}, ${assets.id}) < ${cursorRow}`);
    }

    const rows = await db
      .select()
      .from(assets)
      .where(and(...conditions))
      .orderBy(desc(assets.createdAt), desc(assets.id))
      .limit(limit + 1);

    const items = rows.slice(0, limit);
    const nextCursor = rows.length > limit ? items[items.length - 1].id : null;
    // Keys are durable; stored URLs only serve legacy rows.
    const withUrls = items.map((asset) => ({
      ...asset,
      r2Url: asset.r2Key ? mediaCdnUrl(asset.r2Key) : asset.r2Url,
      thumbnailR2Url: asset.thumbnailR2Key
        ? mediaCdnUrl(asset.thumbnailR2Key)
        : asset.thumbnailR2Url,
    }));

    return ok(c, { items: withUrls, nextCursor });
  })

  .post("/create-prompt", zValidator("json", createPromptAssetSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { title, content, teamId } = c.req.valid("json");
    const scope = await resolveLibraryScope(session.user.id, teamId);
    if (!scope) return errors.notFound(c, "Team not found");
    if (!canWriteLibrary(scope)) return errors.forbidden(c, LIBRARY_FORBIDDEN_MESSAGE);
    const db = getDb();
    const fileSize = new TextEncoder().encode(content).length;

    const result = await db.transaction(async (tx) => {
      const [owner] = await tx
        .select({ id: user.id })
        .from(user)
        .where(eq(user.id, session.user.id))
        .for("update");
      if (!owner) return { status: "missing" } as const;
      if (!(await checkWorkspaceStorageQuota(session.user.id, fileSize, tx)).allowed)
        return { status: "quota" } as const;
      const [asset] = await tx
        .insert(assets)
        .values({
          ...assetOwnerValues(scope),
          type: "prompt",
          title,
          content,
          fileSize,
        })
        .returning();
      await incrementAssetStorageUsage(session.user.id, "prompt", fileSize, tx);
      return { status: "created", asset } as const;
    });
    if (result.status === "missing") return errors.notFound(c, "Storage owner is unavailable");
    if (result.status === "quota")
      return err(c, 402, "Workspace storage limit reached", ERROR_CODES.INSUFFICIENT_STORAGE);
    const { asset } = result;

    return ok(c, asset, 201);
  })

  .post("/update", zValidator("json", updateAssetSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const { assetId, title, folderId, isFavorite, width, height, teamId } = c.req.valid("json");
    const scope = await resolveLibraryScope(session.user.id, teamId);
    if (!scope) return errors.notFound(c, "Team not found");
    if (!canWriteLibrary(scope)) return errors.forbidden(c, LIBRARY_FORBIDDEN_MESSAGE);
    const db = getDb();

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (title !== undefined) updates.title = title;
    if (folderId !== undefined) updates.folderId = folderId;
    if (isFavorite !== undefined) updates.isFavorite = isFavorite;

    return db.transaction(async (tx) => {
      const owner = await lockLibraryFolders(tx, scope);
      if (!owner) return errors.notFound(c, "Asset not found");
      const [current] = await tx
        .select({ width: assets.width, height: assets.height })
        .from(assets)
        .where(and(eq(assets.id, assetId), assetScopeWhere(scope)))
        .limit(1);
      if (!current) return errors.notFound(c, "Asset not found");
      // Backfill-only dimensions: a known value is never overwritten, legacy null rows are filled.
      if (width !== undefined && current.width === null) updates.width = width;
      if (height !== undefined && current.height === null) updates.height = height;
      if (folderId) {
        const [folder] = await tx
          .select({ id: assetFolders.id })
          .from(assetFolders)
          .where(and(eq(assetFolders.id, folderId), folderScopeWhere(scope)))
          .limit(1);
        if (!folder) return errors.notFound(c, "Folder not found");
      }
      const [updated] = await tx
        .update(assets)
        .set(updates)
        .where(and(eq(assets.id, assetId), assetScopeWhere(scope)))
        .returning();
      if (!updated) return errors.notFound(c, "Asset not found");
      return ok(c, {
        ...updated,
        r2Url: updated.r2Key
          ? mediaCdnUrl(updated.r2Key)
          : updated.r2Url
            ? resolveStoredMediaUrl(updated.r2Url)
            : updated.r2Url,
        thumbnailR2Url: updated.thumbnailR2Key
          ? mediaCdnUrl(updated.thumbnailR2Key)
          : updated.thumbnailR2Url
            ? resolveStoredMediaUrl(updated.thumbnailR2Url)
            : updated.thumbnailR2Url,
      });
    });
  })

  .post("/delete", zValidator("json", assetIdsSchema), async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);

    const r2Service = c.var.r2Service;
    const { assetIds, teamId } = c.req.valid("json");
    const scope = await resolveLibraryScope(session.user.id, teamId);
    if (!scope) return errors.notFound(c, "Team not found");
    if (!canWriteLibrary(scope)) return errors.forbidden(c, LIBRARY_FORBIDDEN_MESSAGE);
    const db = getDb();
    const uniqueIds = [...new Set(assetIds)];
    if (uniqueIds.length === 0) return ok(c, { deleted: 0 });

    // Batch fetch all matching assets in one query instead of N roundtrips.
    const foundAssets = await db
      .select()
      .from(assets)
      .where(and(inArray(assets.id, uniqueIds), assetScopeWhere(scope)));

    if (foundAssets.length === 0) return ok(c, { deleted: 0 });

    const allKeys = [
      ...new Set(
        foundAssets.flatMap((asset) =>
          [asset.thumbnailR2Key, asset.r2Key].filter((key): key is string => Boolean(key)),
        ),
      ),
    ];

    if (allKeys.length > 0) {
      if (!r2Service.isConfigured()) {
        return errors.serviceUnavailable(c, "Asset storage is unavailable");
      }
      try {
        if (r2Service.deleteMany) {
          await r2Service.deleteMany(allKeys);
        } else {
          await Promise.all(allKeys.map((key) => r2Service.delete(key)));
        }
      } catch (error) {
        console.error("[Asset] Failed to delete media batch:", error);
        return errors.internal(c, "Asset files could not be deleted. Please retry.");
      }
    }

    const deleted = await db.transaction(async (tx) => {
      const owner = await lockLibraryFolders(tx, scope);
      if (!owner) return 0;
      // Preserve exact per-asset r2Key guard so an older request never deletes replacement media.
      const guardConditions = foundAssets.map((asset) =>
        and(
          eq(assets.id, asset.id),
          asset.r2Key === null ? isNull(assets.r2Key) : eq(assets.r2Key, asset.r2Key),
        ),
      );
      const removed = await tx
        .delete(assets)
        .where(and(assetScopeWhere(scope), or(...guardConditions)))
        .returning();
      if (removed.length === 0) return 0;

      const bytesByOwnerAndType = new Map<
        string,
        {
          userId: string;
          type: "image" | "video" | "audio" | "prompt";
          bytes: number;
          count: number;
        }
      >();
      for (const item of removed) {
        if (!isMeteredAssetType(item.type)) {
          console.error(`[Asset] Unknown asset type for storage release: ${item.type}`);
          continue;
        }
        const bucketKey = `${item.userId}:${item.type}`;
        const acc = bytesByOwnerAndType.get(bucketKey);
        if (acc) {
          acc.bytes += item.fileSize;
          acc.count += 1;
        } else {
          bytesByOwnerAndType.set(bucketKey, {
            userId: item.userId,
            type: item.type,
            bytes: item.fileSize,
            count: 1,
          });
        }
      }
      for (const { userId, type, bytes, count } of bytesByOwnerAndType.values()) {
        await decrementAssetStorageUsage(userId, type, bytes, tx, count);
      }
      return removed.length;
    });

    return ok(c, { deleted });
  });
