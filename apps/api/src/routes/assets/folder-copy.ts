import { randomUUID } from "node:crypto";
import { zValidator } from "@hono/zod-validator";
import { type AssetType, copyFolderSchema, ERROR_CODES } from "@repo/shared";
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { Hono } from "hono";
import { getDb } from "../../db";
import {
  assetFolderCopyReceipts,
  assetFolderDeleteReceipts,
  assetFolders,
  assets,
} from "../../db/schema";
import { getSessionOrMock } from "../../lib/mock-session";
import { err, errors, ok } from "../../lib/response";
import {
  checkWorkspaceStorageQuota,
  incrementAssetStorageUsage,
  isMeteredAssetType,
} from "../../lib/storage-service";
import type { IR2Service } from "../../services/types";
import { checkParent, type Folder, folderSubtree, lockOwnerFolders } from "./folder-tree";

type CopyDb = Pick<ReturnType<typeof getDb>, "select">;
type Asset = typeof assets.$inferSelect;
type Snapshot = { folders: Folder[]; assets: Asset[] };
type CopiedAsset = typeof assets.$inferInsert & { type: AssetType; fileSize: number };

class FolderCopyError extends Error {
  constructor(
    readonly status: 400 | 402 | 404 | 409 | 503,
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

async function receipt(db: CopyDb, copyId: string) {
  const [operation] = await db
    .select()
    .from(assetFolderCopyReceipts)
    .where(eq(assetFolderCopyReceipts.copyId, copyId));
  const [folder] = await db.select().from(assetFolders).where(eq(assetFolders.id, copyId));
  const [deleted] = await db
    .select()
    .from(assetFolderDeleteReceipts)
    .where(eq(assetFolderDeleteReceipts.folderId, copyId));
  return { operation, folder, deleted };
}

function replay(
  saved: Awaited<ReturnType<typeof receipt>> | undefined,
  userId: string,
  folderId: string,
  parentId: string | null,
) {
  if (!saved) return null;
  const { operation, folder, deleted } = saved;
  if (!operation) {
    if (folder || deleted) throw new FolderCopyError(409, "Copy ID is already in use");
    return null;
  }
  if (
    operation.userId !== userId ||
    operation.sourceFolderId !== folderId ||
    operation.parentId !== parentId
  )
    throw new FolderCopyError(409, "Copy ID is already bound to another source or destination");
  if (deleted || !folder)
    throw new FolderCopyError(
      409,
      "The copied folder was deleted; use a new copy ID",
      "COPY_RESULT_DELETED",
    );
  if (folder.userId !== userId) throw new FolderCopyError(409, "Copy ID is already in use");
  return { folder, folderCount: operation.folderCount, assetCount: operation.assetCount };
}

function sourceFolders(folders: Map<string, Folder>, folderId: string) {
  const root = folders.get(folderId);
  if (!root) throw new FolderCopyError(404, "Folder not found");
  if (checkParent(folders, root.parentId, folderId))
    throw new FolderCopyError(400, "Source folder parent chain is invalid");
  try {
    return folderSubtree(folders, folderId);
  } catch {
    throw new FolderCopyError(400, "Source folder tree contains a cycle");
  }
}

function checkTarget(folders: Map<string, Folder>, folderId: string, parentId: string | null) {
  const invalid = checkParent(folders, parentId, folderId);
  if (invalid === "missing") throw new FolderCopyError(404, "Parent folder not found");
  if (invalid === "cycle")
    throw new FolderCopyError(400, "Cannot copy a folder into itself or its descendants");
}

async function snapshot(
  db: CopyDb,
  folders: Map<string, Folder>,
  folderId: string,
): Promise<Snapshot> {
  const subtree = sourceFolders(folders, folderId);
  const folderIds = subtree.map(({ id }) => id);
  const members: Asset[] = [];
  for (let offset = 0; offset < folderIds.length; offset += 1000) {
    const batch = await db
      .select()
      .from(assets)
      .where(
        and(
          eq(assets.userId, subtree[0].userId),
          isNull(assets.teamId),
          inArray(assets.folderId, folderIds.slice(offset, offset + 1000)),
        ),
      )
      // Keep the validated members alive through this transaction, including across batches.
      .for("share");
    for (const asset of batch) members.push(asset);
  }
  return { folders: subtree, assets: members };
}

function fingerprint(source: Snapshot) {
  const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);
  return JSON.stringify({
    folders: [...source.folders].sort(byId),
    assets: [...source.assets].sort(byId),
  });
}

function assetType(asset: Asset): AssetType {
  if (!isMeteredAssetType(asset.type))
    throw new FolderCopyError(400, "Source tree contains an unsupported asset type");
  if (!Number.isSafeInteger(asset.fileSize) || asset.fileSize < 0)
    throw new FolderCopyError(400, "Source asset size is invalid");
  // Prompt copies content instead of an object; every media type (image/video/audio) needs one.
  if (asset.type !== "prompt" && !asset.r2Key)
    throw new FolderCopyError(400, "Source media is not stored");
  return asset.type;
}

async function referencedKeys(db: CopyDb, ownerId: string, keys: string[]) {
  const referenced = new Set<string | null>();
  for (let offset = 0; offset < keys.length; offset += 1000) {
    const batch = keys.slice(offset, offset + 1000);
    const rows = await db
      .select({ r2Key: assets.r2Key, thumbnailR2Key: assets.thumbnailR2Key })
      .from(assets)
      .where(
        and(
          eq(assets.userId, ownerId),
          isNull(assets.teamId),
          or(inArray(assets.r2Key, batch), inArray(assets.thumbnailR2Key, batch)),
        ),
      );
    for (const { r2Key, thumbnailR2Key } of rows) {
      referenced.add(r2Key);
      referenced.add(thumbnailR2Key);
    }
  }
  return referenced;
}

const FOLDER_COPY_R2_CONCURRENCY = 8;

async function cleanup(r2: IR2Service, keys: string[], referenced: Set<string | null>) {
  const unreferenced = keys.filter((key) => !referenced.has(key));
  if (unreferenced.length === 0) return;
  if (r2.deleteMany) {
    try {
      await r2.deleteMany(unreferenced);
      return;
    } catch (error) {
      console.error("[Folder Copy] Batched cleanup failed; falling back per key:", error);
    }
  }
  for (let offset = 0; offset < unreferenced.length; offset += FOLDER_COPY_R2_CONCURRENCY) {
    await Promise.all(
      unreferenced.slice(offset, offset + FOLDER_COPY_R2_CONCURRENCY).map(async (key) => {
        try {
          await r2.delete(key);
        } catch (error) {
          console.error("[Folder Copy] Unreferenced attempt requires cleanup:", key, error);
        }
      }),
    );
  }
}

export const folderCopyRoute = new Hono().post(
  "/copy",
  zValidator("json", copyFolderSchema),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);
    const ownerId = session.user.id;
    const { folderId, parentId, copyId, teamId } = c.req.valid("json");
    if (teamId) {
      return errors.badRequest(c, "Team folder copy is not supported yet");
    }
    const db = getDb();
    const r2 = c.var.r2Service;
    const keys: string[] = [];
    try {
      const existing = replay(await receipt(db, copyId), ownerId, folderId, parentId);
      if (existing) return ok(c, existing);
      const preflight = await db.transaction(async (tx) => {
        const folders = await lockOwnerFolders(tx, ownerId);
        if (!folders) throw new FolderCopyError(404, "Copy owner is unavailable");
        const winner = replay(await receipt(tx, copyId), ownerId, folderId, parentId);
        if (winner) return { winner };
        const source = await snapshot(tx, folders, folderId);
        checkTarget(folders, folderId, parentId);
        let bytes = 0;
        for (const asset of source.assets) {
          assetType(asset);
          bytes += asset.fileSize;
        }
        if (!(await checkWorkspaceStorageQuota(ownerId, bytes, tx)).allowed)
          throw new FolderCopyError(402, "Workspace storage limit reached");
        return { source };
      });
      if (preflight.winner) return ok(c, preflight.winner);
      const source = preflight.source;
      if (source.assets.some((asset) => asset.type !== "prompt") && !r2.isConfigured())
        throw new FolderCopyError(503, "Storage is not configured");
      const folderIds = new Map(
        source.folders.map(({ id }) => [id, id === folderId ? copyId : randomUUID()]),
      );
      const prefix = `assets/${ownerId}/folder-copies/${copyId}/${randomUUID()}/`;
      const copiedAssets = new Array<CopiedAsset>(source.assets.length);
      let nextCopyIndex = 0;
      const copyConcurrency = Math.max(
        1,
        Math.min(FOLDER_COPY_R2_CONCURRENCY, source.assets.length),
      );
      let copyFailed = false;
      const copySettled = await Promise.allSettled(
        Array.from({ length: copyConcurrency }, async () => {
          while (!copyFailed) {
            const slot = nextCopyIndex;
            nextCopyIndex += 1;
            const asset = source.assets[slot];
            if (!asset) return;
            try {
              const type = assetType(asset);
              const id = randomUUID();
              let r2Key: string | null = null;
              let r2Url: string | null = null;
              let fileSize = asset.fileSize;
              if (type !== "prompt") {
                const extension = asset.r2Key!.match(/\.([a-z0-9]{1,10})$/i)?.[1] ?? "bin";
                r2Key = `${prefix}${id}.${extension}`;
                keys.push(r2Key);
                r2Url = await r2.copyObject(asset.r2Key!, r2Key);
                const head = await r2.headObject(r2Key);
                if (!head || !Number.isSafeInteger(head.size) || head.size <= 0)
                  throw new Error("Copied media is unavailable");
                fileSize = head.size;
              }
              copiedAssets[slot] = {
                id,
                userId: ownerId,
                folderId: folderIds.get(asset.folderId!)!,
                type,
                title: asset.title,
                content: asset.content,
                fileSize,
                r2Key,
                r2Url,
                thumbnailR2Key: null,
                thumbnailR2Url: null,
                mimeType: asset.mimeType,
                width: asset.width,
                height: asset.height,
                duration: asset.duration,
                sourceAiImageId: asset.sourceAiImageId,
              };
            } catch (copyError) {
              copyFailed = true;
              throw copyError;
            }
          }
        }),
      );
      for (const outcome of copySettled) {
        if (outcome.status === "rejected") throw outcome.reason;
      }
      const bytes = copiedAssets.reduce((sum, asset) => sum + asset.fileSize, 0);
      const result = await db.transaction(async (tx) => {
        const folders = await lockOwnerFolders(tx, ownerId);
        if (!folders) throw new FolderCopyError(404, "Copy owner is unavailable");
        const winner = replay(await receipt(tx, copyId), ownerId, folderId, parentId);
        if (winner)
          return {
            data: winner,
            created: false,
            referenced: await referencedKeys(tx, ownerId, keys),
          };
        let current: Snapshot;
        try {
          current = await snapshot(tx, folders, folderId);
        } catch (error) {
          if (error instanceof FolderCopyError)
            throw new FolderCopyError(409, "Source tree changed; retry with the same copy ID");
          throw error;
        }
        if (fingerprint(current) !== fingerprint(source))
          throw new FolderCopyError(409, "Source tree changed; retry with the same copy ID");
        checkTarget(folders, folderId, parentId);
        if (!(await checkWorkspaceStorageQuota(ownerId, bytes, tx)).allowed)
          throw new FolderCopyError(402, "Workspace storage limit reached");
        const folderRows = source.folders.map((folder) => ({
          id: folderIds.get(folder.id)!,
          userId: ownerId,
          name: folder.name,
          sortOrder: folder.sortOrder,
          parentId: folder.id === folderId ? parentId : folderIds.get(folder.parentId!)!,
        }));
        const inserted: Folder[] = [];
        // Keep every insert below PostgreSQL's bind-parameter limit within this atomic transaction.
        for (let offset = 0; offset < folderRows.length; offset += 500) {
          const batch = await tx
            .insert(assetFolders)
            .values(folderRows.slice(offset, offset + 500))
            .returning();
          inserted.push(...batch);
        }
        for (let offset = 0; offset < copiedAssets.length; offset += 500)
          await tx.insert(assets).values(copiedAssets.slice(offset, offset + 500));
        const storageByType = new Map<CopiedAsset["type"], { bytes: number; count: number }>();
        for (const asset of copiedAssets) {
          const acc = storageByType.get(asset.type) ?? { bytes: 0, count: 0 };
          acc.bytes += asset.fileSize;
          acc.count += 1;
          storageByType.set(asset.type, acc);
        }
        for (const [type, { bytes: totalBytes, count }] of storageByType) {
          await incrementAssetStorageUsage(ownerId, type, totalBytes, tx, count);
        }
        const folderCount = inserted.length;
        const assetCount = copiedAssets.length;
        await tx.insert(assetFolderCopyReceipts).values({
          copyId,
          userId: ownerId,
          sourceFolderId: folderId,
          parentId,
          folderCount,
          assetCount,
        });
        return {
          data: { folder: inserted.find(({ id }) => id === copyId)!, folderCount, assetCount },
          created: true,
          referenced: new Set(keys),
        };
      });
      await cleanup(r2, keys, result.referenced);
      return ok(c, result.data, result.created ? 201 : 200);
    } catch (error) {
      let failure = error;
      let saved: Awaited<ReturnType<typeof receipt>> | undefined;
      try {
        const reconciled = await db.transaction(async (tx) => {
          if (!(await lockOwnerFolders(tx, ownerId))) throw new Error("Copy owner is unavailable");
          return {
            saved: await receipt(tx, copyId),
            referenced: await referencedKeys(tx, ownerId, keys),
          };
        });
        saved = reconciled.saved;
        await cleanup(r2, keys, reconciled.referenced);
      } catch (readError) {
        if (keys.length) {
          console.error("[Folder Copy] Unknown outcome; retaining attempts:", keys, readError);
          return errors.internal(c, "Copy outcome is unknown; retry with the same copy ID");
        }
      }
      try {
        const confirmed = replay(saved, ownerId, folderId, parentId);
        if (confirmed) return ok(c, confirmed);
      } catch (conflict) {
        failure = conflict;
      }
      if (failure instanceof FolderCopyError) {
        const codes = {
          400: "BAD_REQUEST",
          402: ERROR_CODES.INSUFFICIENT_STORAGE,
          404: "NOT_FOUND",
          409: "CONFLICT",
          503: "SERVICE_UNAVAILABLE",
        };
        return err(c, failure.status, failure.message, failure.code ?? codes[failure.status]);
      }
      console.error("[Folder Copy] Failed:", failure);
      return errors.internal(c, "Failed to copy folder");
    }
  },
);
