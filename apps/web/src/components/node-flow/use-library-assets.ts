import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { quietApi, unwrap } from "@/lib/api";
import {
  applyLibraryFavoriteToCache,
  createLibraryFavoriteController,
  type LibraryFavoriteChange,
} from "./asset-favorites";
import {
  libraryAssetQueryOptions,
  libraryAssetRootKey,
  libraryAssetsFromPages,
} from "./library-assets";
import type { NodeFlowLibraryAsset } from "./library-types";

export function useLibraryAssets({
  ownerId,
  scopeKey,
  folderId,
  search = "",
  favoriteOnly = false,
  enabled = true,
}: {
  ownerId: string | null;
  scopeKey: string;
  folderId: string | null | undefined;
  search?: string;
  favoriteOnly?: boolean;
  enabled?: boolean;
}) {
  const query = search.trim();
  const [settledSearch, setSettledSearch] = useState("");
  useEffect(() => {
    if (!query) {
      setSettledSearch("");
      return;
    }
    const timer = setTimeout(() => setSettledSearch(query), 300);
    return () => clearTimeout(timer);
  }, [query]);
  const ready = !query || settledSearch === query;
  const result = useInfiniteQuery(
    libraryAssetQueryOptions({
      ownerId,
      scopeKey,
      folderId,
      search: query,
      favoriteOnly,
      enabled: enabled && ready,
      load: (json, signal) =>
        unwrap(quietApi.api.assets.list.$post({ json }, { init: { signal } })),
    }),
  );
  return {
    ...result,
    items: ownerId && ready && enabled ? libraryAssetsFromPages(result.data?.pages ?? []) : [],
    waiting: !ready || result.isLoading,
  };
}

export interface LibraryFavoriteActions {
  pendingIds: string[];
  failed: LibraryFavoriteChange | null;
  toggle: (asset: NodeFlowLibraryAsset) => Promise<boolean>;
  retry: () => Promise<boolean>;
}

/**
 * Favorite toggles scoped to one library opening. The optimistic patch covers every cached
 * library page for this owner/opening so the row, the favorites view, and search stay in sync.
 */
export function useLibraryAssetFavorites({
  ownerId,
  scopeKey,
}: {
  ownerId: string;
  scopeKey: string;
}): LibraryFavoriteActions {
  const client = useQueryClient();
  const [, refresh] = useReducer((value: number) => value + 1, 0);
  const live = useRef({ client, ownerId, scopeKey });
  live.current = { client, ownerId, scopeKey };
  const controller = useRef<ReturnType<typeof createLibraryFavoriteController> | null>(null);
  if (!controller.current)
    controller.current = createLibraryFavoriteController({
      update: (assetId, isFavorite) =>
        unwrap(quietApi.api.assets.update.$post({ json: { assetId, isFavorite } })),
      apply: (change) =>
        applyLibraryFavoriteToCache(live.current.client, {
          ownerId: live.current.ownerId,
          scopeKey: live.current.scopeKey,
          change,
        }),
      notify: refresh,
    });
  const favorites = controller.current;
  useLayoutEffect(() => {
    favorites.mount();
    return () => favorites.dispose();
  }, [favorites]);
  const snapshot = favorites.snapshot();
  return {
    pendingIds: snapshot.pendingIds,
    failed: snapshot.failed,
    toggle: async (asset) => {
      // A stale in-flight list response must not overwrite the optimistic flag.
      await client.cancelQueries({
        queryKey: libraryAssetRootKey(live.current.ownerId, live.current.scopeKey),
      });
      return favorites.toggle({ assetId: asset.id, isFavorite: !asset.isFavorite });
    },
    retry: favorites.retry,
  };
}

export function useLibraryFolders(ownerId: string, scopeKey: string) {
  const queryKey = ["asset-folders", "node-flow-library", ownerId, scopeKey] as const;
  const result = useQuery({
    queryKey,
    retry: false,
    gcTime: 0,
    networkMode: "always",
    queryFn: ({ signal }) =>
      unwrap(quietApi.api.assets.folders.initialize.$post({ json: {} }, { init: { signal } })),
  });
  return {
    ...result,
    queryKey,
    createFolder: (name: string, parentId?: string | null) =>
      unwrap(
        quietApi.api.assets.folders.create.$post({
          json: { name, ...(parentId !== undefined ? { parentId } : {}) },
        }),
      ),
  };
}
