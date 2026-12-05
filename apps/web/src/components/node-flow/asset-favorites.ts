import type { QueryClient } from "@tanstack/react-query";
import {
  isLibraryFavoriteListKey,
  type LibraryAssetPage,
  libraryAssetRootKey,
} from "./library-assets";

export interface LibraryFavoriteChange {
  assetId: string;
  isFavorite: boolean;
}

export interface LibraryFavoriteToggleSnapshot {
  pendingIds: string[];
  failed: LibraryFavoriteChange | null;
}

interface FavoritePages {
  pages: readonly LibraryAssetPage[];
  pageParams: readonly unknown[];
}

interface FavoriteRecordLocation {
  queryKey: readonly unknown[];
  record: Record<string, unknown> | null;
  pageIndex: number;
  itemIndex: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object";
}

function isFavoritePages(value: unknown): value is FavoritePages {
  if (!isRecord(value) || !Array.isArray(value.pages)) return false;
  return value.pages.every((page) => isRecord(page) && Array.isArray(page.items));
}

function recordId(value: unknown) {
  return isRecord(value) && typeof value.id === "string" ? value.id : null;
}

/**
 * Patch one asset's favorite flag inside infinite-query pages. Unfavoriting also drops the row
 * from the cross-folder favorites list so that view matches the server immediately; folder and
 * search lists keep the row and only flip the flag.
 */
export function patchLibraryFavoritePages(
  data: unknown,
  change: LibraryFavoriteChange,
  favoriteList: boolean,
): unknown {
  if (!isFavoritePages(data)) return data;
  let changed = false;
  const pages = data.pages.map((page) => {
    const matches = page.items.some((item) => recordId(item) === change.assetId);
    if (!matches) return page;
    changed = true;
    const items = page.items.flatMap((item) => {
      if (recordId(item) !== change.assetId) return [item];
      if (favoriteList && !change.isFavorite) return [];
      return [isRecord(item) ? { ...item, isFavorite: change.isFavorite } : item];
    });
    return { ...page, items };
  });
  return changed ? { ...data, pages } : data;
}

function locateFavoriteRecord(data: unknown, assetId: string) {
  if (!isFavoritePages(data)) return null;
  for (const [pageIndex, page] of data.pages.entries()) {
    for (const [itemIndex, item] of page.items.entries()) {
      if (recordId(item) === assetId && isRecord(item))
        return { record: item, pageIndex, itemIndex };
    }
  }
  return null;
}

function restoreFavoriteRecord(
  data: unknown,
  assetId: string,
  location: Omit<FavoriteRecordLocation, "queryKey">,
): unknown {
  if (!isFavoritePages(data)) return data;
  const pages = data.pages.map((page) => ({
    ...page,
    items: page.items.filter((item) => recordId(item) !== assetId),
  }));
  const record = location.record;
  if (!record || pages.length === 0) return { ...data, pages };
  const pageIndex = Math.min(location.pageIndex, pages.length - 1);
  const page = pages[pageIndex];
  const items = [...page.items];
  items.splice(Math.min(location.itemIndex, items.length), 0, record);
  pages[pageIndex] = { ...page, items };
  return { ...data, pages };
}

/**
 * Optimistically flip an asset everywhere the library is cached for this owner/opening and
 * return a rollback that restores only that asset (concurrent toggles stay intact).
 */
export function applyLibraryFavoriteToCache(
  client: QueryClient,
  {
    ownerId,
    scopeKey,
    change,
  }: { ownerId: string; scopeKey: string; change: LibraryFavoriteChange },
): () => void {
  const snapshots: FavoriteRecordLocation[] = [];
  for (const query of client.getQueryCache().findAll({
    queryKey: libraryAssetRootKey(ownerId, scopeKey),
  })) {
    const previous = client.getQueryData(query.queryKey);
    const location = locateFavoriteRecord(previous, change.assetId);
    if (location) snapshots.push({ queryKey: query.queryKey, ...location });
    const favoriteList = isLibraryFavoriteListKey(query.queryKey);
    client.setQueryData(query.queryKey, (data) =>
      patchLibraryFavoritePages(data, change, favoriteList),
    );
  }
  return () => {
    for (const snapshot of snapshots) {
      const { queryKey, ...location } = snapshot;
      client.setQueryData(queryKey, (data) =>
        restoreFavoriteRecord(data, change.assetId, location),
      );
    }
  };
}

/**
 * Owns favorite toggles for one library session: no duplicate requests per asset, an optimistic
 * patch that rolls back on failure, and one retryable failure for the last failed toggle.
 */
export function createLibraryFavoriteController({
  update,
  apply,
  notify,
}: {
  update: (assetId: string, isFavorite: boolean) => Promise<unknown>;
  apply: (change: LibraryFavoriteChange) => () => void;
  notify: () => void;
}) {
  let disposed = false;
  const pending = new Set<string>();
  let failed: LibraryFavoriteChange | null = null;
  const toggle = async (change: LibraryFavoriteChange) => {
    if (disposed || pending.has(change.assetId)) return false;
    if (failed?.assetId === change.assetId) failed = null;
    pending.add(change.assetId);
    const rollback = apply(change);
    notify();
    try {
      await update(change.assetId, change.isFavorite);
      return true;
    } catch {
      rollback();
      if (!disposed) failed = change;
      return false;
    } finally {
      pending.delete(change.assetId);
      if (!disposed) notify();
    }
  };
  return {
    toggle,
    retry: () => (failed ? toggle(failed) : Promise.resolve(false)),
    snapshot: (): LibraryFavoriteToggleSnapshot => ({ pendingIds: [...pending], failed }),
    mount() {
      disposed = false;
    },
    dispose() {
      disposed = true;
      failed = null;
      pending.clear();
    },
  };
}
