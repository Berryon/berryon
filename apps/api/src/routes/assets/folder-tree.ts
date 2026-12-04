import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { getDb } from "../../db";
import { assetFolders, assets, teams, user } from "../../db/schema";
import type { LibraryScope } from "../../lib/library-scope";

export type Folder = typeof assetFolders.$inferSelect;
type FolderDb = Pick<ReturnType<typeof getDb>, "select">;
export const FOLDER_QUERY_BATCH_SIZE = 1000;

export class FolderTreeError extends Error {
  constructor(readonly reason: "cycle") {
    super("Folder tree contains a cycle");
  }
}

/** Read the folder map for a scope without acquiring a write lock (for read-only endpoints). */
export async function readLibraryFolders(db: FolderDb, scope: LibraryScope) {
  if (scope.kind === "personal") {
    const folders = await db
      .select()
      .from(assetFolders)
      .where(and(eq(assetFolders.userId, scope.userId), isNull(assetFolders.teamId)))
      .orderBy(asc(assetFolders.sortOrder), asc(assetFolders.name), asc(assetFolders.id));
    return new Map(folders.map((folder) => [folder.id, folder]));
  }
  const folders = await db
    .select()
    .from(assetFolders)
    .where(eq(assetFolders.teamId, scope.teamId))
    .orderBy(asc(assetFolders.sortOrder), asc(assetFolders.name), asc(assetFolders.id));
  return new Map(folders.map((folder) => [folder.id, folder]));
}

/** Lock the folder scope (user row for personal, team row for a team) and load its folder map. */
export async function lockLibraryFolders(db: FolderDb, scope: LibraryScope) {
  if (scope.kind === "personal") {
    const [owner] = await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.id, scope.userId))
      .for("update");
    if (!owner) return null;
    const folders = await db
      .select()
      .from(assetFolders)
      .where(and(eq(assetFolders.userId, scope.userId), isNull(assetFolders.teamId)))
      .orderBy(asc(assetFolders.sortOrder), asc(assetFolders.name), asc(assetFolders.id));
    return new Map(folders.map((folder) => [folder.id, folder]));
  }
  const [team] = await db
    .select({ id: teams.id })
    .from(teams)
    .where(eq(teams.id, scope.teamId))
    .for("update");
  if (!team) return null;
  const folders = await db
    .select()
    .from(assetFolders)
    .where(eq(assetFolders.teamId, scope.teamId))
    .orderBy(asc(assetFolders.sortOrder), asc(assetFolders.name), asc(assetFolders.id));
  return new Map(folders.map((folder) => [folder.id, folder]));
}

/** Call inside a transaction; all personal library tree/storage writes take this owner lock first. */
export async function lockOwnerFolders(db: FolderDb, ownerId: string) {
  const [owner] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.id, ownerId))
    .for("update");
  if (!owner) return null;
  const folders = await db
    .select()
    .from(assetFolders)
    .where(and(eq(assetFolders.userId, ownerId), isNull(assetFolders.teamId)))
    .orderBy(asc(assetFolders.sortOrder), asc(assetFolders.name), asc(assetFolders.id));
  return new Map(folders.map((folder) => [folder.id, folder]));
}

export function checkParent(
  folders: Map<string, Folder>,
  parentId: string | null,
  folderId?: string,
) {
  const visited = new Set<string>();
  let ancestorId = parentId;
  while (ancestorId !== null) {
    if (ancestorId === folderId || visited.has(ancestorId)) return "cycle";
    visited.add(ancestorId);
    const ancestor = folders.get(ancestorId);
    if (!ancestor) return "missing";
    ancestorId = ancestor.parentId;
  }
  return null;
}

/** Root-first traversal without recursion or pagination; missing/foreign roots have no members. */
export function folderSubtree(folders: Map<string, Folder>, folderId: string): Folder[] {
  const root = folders.get(folderId);
  if (!root) return [];
  const children = new Map<string, Folder[]>();
  for (const folder of folders.values()) {
    if (!folder.parentId) continue;
    const siblings = children.get(folder.parentId) ?? [];
    siblings.push(folder);
    children.set(folder.parentId, siblings);
  }
  const result: Folder[] = [];
  const visited = new Set<string>();
  const pending = [root];
  while (pending.length) {
    const folder = pending.pop();
    if (!folder) continue;
    if (visited.has(folder.id)) throw new FolderTreeError("cycle");
    visited.add(folder.id);
    result.push(folder);
    const descendants = children.get(folder.id) ?? [];
    for (let index = descendants.length - 1; index >= 0; --index) pending.push(descendants[index]);
  }
  return result;
}

export async function folderSubtreeAssets(
  db: FolderDb,
  scope: LibraryScope,
  folders: readonly Folder[],
) {
  const rows: { asset: typeof assets.$inferSelect; createdAtOrder: string }[] = [];
  for (let offset = 0; offset < folders.length; offset += FOLDER_QUERY_BATCH_SIZE) {
    const folderIds = folders.slice(offset, offset + FOLDER_QUERY_BATCH_SIZE).map(({ id }) => id);
    const batch = await db
      .select({
        asset: assets,
        // JS dates truncate microseconds; keep the database's exact ordering across batches.
        createdAtOrder: sql<string>`to_char(${assets.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS.US')`,
      })
      .from(assets)
      .where(
        and(
          scope.kind === "personal"
            ? and(eq(assets.userId, scope.userId), isNull(assets.teamId))
            : eq(assets.teamId, scope.teamId),
          inArray(assets.folderId, folderIds),
        ),
      );
    for (const row of batch) rows.push(row);
  }
  rows.sort(
    (a, b) =>
      a.createdAtOrder.localeCompare(b.createdAtOrder) || a.asset.id.localeCompare(b.asset.id),
  );
  return rows.map(({ asset }) => asset);
}
