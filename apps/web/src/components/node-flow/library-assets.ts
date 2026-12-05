import { infiniteQueryOptions } from "@tanstack/react-query";
import type { NodeFlowLibraryAsset } from "./library-types";

export interface LibraryAssetRequest {
  folderId?: string | null;
  search?: string;
  favoriteOnly?: boolean;
  cursor?: string;
  limit: number;
}
export interface LibraryAssetPage {
  items: readonly unknown[];
  nextCursor: string | null;
}

/** Cross-folder favorites list; search and page cursor still compose with it. */
export const LIBRARY_FAVORITES_LOCATION = "favorites";

function libraryAssetScope(
  folderId: string | null | undefined,
  query: string,
  favoriteOnly: boolean,
) {
  const scope: { search?: string; folderId?: string | null; favoriteOnly?: boolean } = {};
  if (favoriteOnly) scope.favoriteOnly = true;
  if (query) scope.search = query;
  // Omitted folderId means every folder; favorites are always cross-folder.
  else if (!favoriteOnly && folderId !== undefined) scope.folderId = folderId;
  return scope;
}

export function libraryAssetRequest(
  folderId: string | null | undefined,
  search: string,
  cursor?: string,
  favoriteOnly = false,
): LibraryAssetRequest {
  return {
    ...libraryAssetScope(folderId, search.trim(), favoriteOnly),
    ...(cursor && { cursor }),
    limit: 50,
  };
}

export function libraryAssetsFromPages(pages: readonly LibraryAssetPage[]): NodeFlowLibraryAsset[] {
  const seen = new Set<string>();
  return pages.flatMap((page) =>
    page.items.flatMap((record) => {
      if (!record || typeof record !== "object") return [];
      const item = record as Partial<NodeFlowLibraryAsset>;
      if (
        typeof item.id !== "string" ||
        !item.id ||
        seen.has(item.id) ||
        typeof item.title !== "string" ||
        (item.type !== "image" && item.type !== "video") ||
        typeof item.r2Url !== "string" ||
        (item.folderId !== null && typeof item.folderId !== "string")
      )
        return [];
      try {
        const url = new URL(item.r2Url);
        if (url.protocol !== "https:" && url.protocol !== "http:") return [];
      } catch {
        return [];
      }
      seen.add(item.id);
      // Older API payloads and malformed values fall back to non-favorite.
      return [{ ...(item as NodeFlowLibraryAsset), isFavorite: item.isFavorite === true }];
    }),
  );
}

export function libraryAssetRootKey(ownerId: string, scopeKey: string) {
  return ["assets", "node-flow-library", ownerId, scopeKey] as const;
}

function libraryAssetLocation(folderId: string | null | undefined, query: string) {
  return query || folderId === undefined ? "all" : folderId;
}

export function libraryAssetListKey({
  ownerId,
  scopeKey,
  folderId,
  search,
  favoriteOnly = false,
}: {
  ownerId: string | null;
  scopeKey: string;
  folderId: string | null | undefined;
  search: string;
  favoriteOnly?: boolean;
}) {
  const query = search.trim();
  const location = favoriteOnly
    ? LIBRARY_FAVORITES_LOCATION
    : libraryAssetLocation(folderId, query);
  return [
    "assets",
    "node-flow-library",
    ownerId,
    scopeKey,
    location,
    favoriteOnly ? "" : query,
  ] as const;
}

export function isLibraryFavoriteListKey(key: readonly unknown[]) {
  return (
    key[0] === "assets" && key[1] === "node-flow-library" && key[4] === LIBRARY_FAVORITES_LOCATION
  );
}

export function libraryAssetQueryOptions({
  ownerId,
  scopeKey,
  folderId,
  search,
  favoriteOnly = false,
  enabled,
  load,
}: {
  ownerId: string | null;
  scopeKey: string;
  folderId: string | null | undefined;
  search: string;
  favoriteOnly?: boolean;
  enabled: boolean;
  load: (request: LibraryAssetRequest, signal: AbortSignal) => Promise<LibraryAssetPage>;
}) {
  const query = search.trim();
  return infiniteQueryOptions({
    queryKey: libraryAssetListKey({ ownerId, scopeKey, folderId, search: query, favoriteOnly }),
    enabled: enabled && ownerId !== null,
    retry: false,
    gcTime: 0,
    networkMode: "always",
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => {
      if (!ownerId) throw new Error("Library assets require an owner");
      return load(libraryAssetRequest(folderId, query, pageParam, favoriteOnly), signal);
    },
    getNextPageParam: (page: LibraryAssetPage) => page.nextCursor ?? undefined,
  });
}
