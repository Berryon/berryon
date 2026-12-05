import { randomUUID } from "node:crypto";
import { zValidator } from "@hono/zod-validator";
import { copyAssetSchema, ERROR_CODES } from "@repo/shared";
import { and, eq, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { getDb } from "../../db";
import { assetCopyReceipts, assetFolders, assets, user } from "../../db/schema";
import { getSessionOrMock } from "../../lib/mock-session";
import { err, errors, ok } from "../../lib/response";
import {
  checkWorkspaceStorageQuota,
  incrementAssetStorageUsage,
  isMeteredAssetType,
} from "../../lib/storage-service";
import type { IR2Service } from "../../services/types";

type Asset = typeof assets.$inferSelect;
type CopyDb = Pick<ReturnType<typeof getDb>, "select">;

class AssetCopyError extends Error {
  constructor(
    readonly status: 400 | 402 | 404 | 409 | 503,
    message: string,
  ) {
    super(message);
  }
}

async function receipt(db: CopyDb, copyId: string) {
  const [operation] = await db
    .select()
    .from(assetCopyReceipts)
    .where(eq(assetCopyReceipts.copyId, copyId))
    .limit(1);
  const [asset] = await db.select().from(assets).where(eq(assets.id, copyId)).limit(1);
  return { operation, asset };
}

function matchingReceipt(
  saved: Awaited<ReturnType<typeof receipt>> | undefined,
  ownerId: string,
  sourceAssetId: string,
  folderId: string | null,
  prefix: string,
) {
  if (!saved) return null;
  const { operation, asset } = saved;
  if (!operation) {
    if (asset) throw new AssetCopyError(409, "Copy ID is already in use");
    return null;
  }
  if (
    operation.userId !== ownerId ||
    operation.sourceAssetId !== sourceAssetId ||
    operation.folderId !== folderId
  )
    throw new AssetCopyError(409, "Copy ID is already bound to another source or destination");
  if (!asset) throw new AssetCopyError(409, "The copied asset was deleted; use a new copy ID");
  if (asset.userId !== ownerId || !asset.r2Key?.startsWith(prefix))
    throw new AssetCopyError(409, "Copy ID is already bound to another source or destination");
  return asset;
}

async function lockOwner(db: CopyDb, ownerId: string) {
  const [owner] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.id, ownerId))
    .for("update");
  if (!owner) throw new AssetCopyError(404, "Copy owner is unavailable");
}

async function checkFolder(db: CopyDb, ownerId: string, folderId: string | null, lock = false) {
  if (!folderId) return;
  const query = db
    .select({ id: assetFolders.id })
    .from(assetFolders)
    .where(
      and(
        eq(assetFolders.id, folderId),
        eq(assetFolders.userId, ownerId),
        isNull(assetFolders.teamId),
      ),
    )
    .limit(1);
  const [folder] = await (lock ? query.for("share") : query);
  if (!folder) throw new AssetCopyError(404, "Folder not found");
}

async function cleanupAttempt(r2: IR2Service, key: string, referenced?: Asset) {
  if (key === referenced?.r2Key || key === referenced?.thumbnailR2Key) return;
  try {
    await r2.delete(key);
  } catch (error) {
    console.error("[Asset Copy] Unreferenced attempt requires cleanup:", key, error);
  }
}

export const copyRoute = new Hono().post(
  "/copy",
  zValidator("json", copyAssetSchema),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);
    const ownerId = session.user.id;
    const { assetId, folderId, copyId, teamId } = c.req.valid("json");
    if (teamId) {
      return errors.badRequest(c, "Team asset copy is not supported yet");
    }
    // The receipt key binds the immutable operation identity; each physical attempt has its own key.
    const prefix = `assets/${ownerId}/copies/${assetId}/${folderId ?? "unfiled"}/${copyId}/`;
    const db = getDb();
    const r2 = c.var.r2Service;
    let attemptKey: string | undefined;
    try {
      const existing = matchingReceipt(
        await receipt(db, copyId),
        ownerId,
        assetId,
        folderId,
        prefix,
      );
      if (existing) return ok(c, existing);
      if (!r2.isConfigured()) throw new AssetCopyError(503, "Storage is not configured");
      const [source] = await db
        .select()
        .from(assets)
        .where(and(eq(assets.id, assetId), eq(assets.userId, ownerId), isNull(assets.teamId)))
        .limit(1);
      if (!source) throw new AssetCopyError(404, "Asset not found");
      // Prompt assets carry text instead of stored objects; every metered media type can be copied.
      if (!isMeteredAssetType(source.type) || source.type === "prompt" || !source.r2Key)
        throw new AssetCopyError(400, "Only stored image, video, and audio assets can be copied");
      await checkFolder(db, ownerId, folderId);
      const quota = await checkWorkspaceStorageQuota(ownerId, source.fileSize);
      if (!quota.allowed) throw new AssetCopyError(402, "Workspace storage limit reached");

      const extension = source.r2Key.match(/\.([a-z0-9]{1,10})$/i)?.[1] ?? "bin";
      attemptKey = `${prefix}${randomUUID()}/media.${extension}`;
      const r2Url = await r2.copyObject(source.r2Key, attemptKey);
      const object = await r2.headObject(attemptKey);
      if (!object || object.size <= 0) throw new Error("Copied object is unavailable");
      const fileSize = object.size;
      const type = source.type;
      const key = attemptKey;
      const result = await db.transaction(async (tx) => {
        await lockOwner(tx, ownerId);
        const winner = matchingReceipt(
          await receipt(tx, copyId),
          ownerId,
          assetId,
          folderId,
          prefix,
        );
        if (winner) return { asset: winner, created: false };
        await checkFolder(tx, ownerId, folderId, true);
        if (!(await checkWorkspaceStorageQuota(ownerId, fileSize, tx)).allowed)
          throw new AssetCopyError(402, "Workspace storage limit reached");
        const [asset] = await tx
          .insert(assets)
          .values({
            id: copyId,
            userId: ownerId,
            folderId,
            type,
            title: source.title,
            r2Key: key,
            r2Url,
            mimeType: source.mimeType,
            width: source.width,
            height: source.height,
            duration: source.duration,
            fileSize,
            sourceAiImageId: source.sourceAiImageId,
            // Derived thumbnails are omitted so the copy never depends on the source's storage.
            thumbnailR2Key: null,
            thumbnailR2Url: null,
          })
          .returning();
        await incrementAssetStorageUsage(ownerId, type, fileSize, tx);
        await tx
          .insert(assetCopyReceipts)
          .values({ copyId, userId: ownerId, sourceAssetId: assetId, folderId });
        return { asset, created: true };
      });
      await cleanupAttempt(r2, attemptKey, result.asset);
      return ok(c, result.asset, result.created ? 201 : 200);
    } catch (error) {
      let failure = error;
      let saved: Awaited<ReturnType<typeof receipt>> | undefined;
      try {
        // Wait for concurrent commits before returning a preflight error or cleaning up an attempt.
        saved = await db.transaction(async (tx) => {
          await lockOwner(tx, ownerId);
          return receipt(tx, copyId);
        });
      } catch (readError) {
        if (attemptKey) {
          console.error(
            "[Asset Copy] Copy outcome is unknown; retaining attempt:",
            attemptKey,
            readError,
          );
          return errors.internal(c, "Copy outcome is unknown; retry with the same copy ID");
        }
      }
      if (attemptKey) await cleanupAttempt(r2, attemptKey, saved?.asset);
      try {
        const confirmed = matchingReceipt(saved, ownerId, assetId, folderId, prefix);
        if (confirmed) return ok(c, confirmed);
      } catch (conflict) {
        failure = conflict;
      }
      if (failure instanceof AssetCopyError) {
        const codes = {
          400: "BAD_REQUEST",
          402: ERROR_CODES.INSUFFICIENT_STORAGE,
          404: "NOT_FOUND",
          409: "CONFLICT",
          503: "SERVICE_UNAVAILABLE",
        };
        return err(c, failure.status, failure.message, codes[failure.status]);
      }
      console.error("[Asset Copy] Failed:", failure);
      return errors.internal(c, "Failed to copy asset");
    }
  },
);
