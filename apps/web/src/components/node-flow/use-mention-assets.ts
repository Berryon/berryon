import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useReducer, useRef, useState } from "react";
import { quietApi, unwrap } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import {
  mentionAssetCacheOptions,
  mentionAssetRequest,
  mentionFolderCacheOptions,
  mentionRecentCacheOptions,
  readMentionAssetSettlement,
  readMentionSearchSnapshot,
  subscribeMentionSnapshotInvalidation,
} from "./mention-assets-cache";
import {
  emptyMentionDisplay,
  mentionDisplayReducer,
  mentionDisplayScope,
  startMentionDisplay,
} from "./mention-display-state";
import { type MentionAsset, mentionAssetsFromRecords } from "./mention-library-model";

// Source FCe / PCe: linked rows filter immediately; asset search waits 300ms.
const ASSET_SEARCH_DELAY = 300;
interface MentionRequest {
  ownerId: string;
  scope: string;
  epoch: number;
  search: string;
  folderId: string | null | undefined;
}

export function useMentionAssets({
  open,
  query,
  folderId,
}: {
  open: boolean;
  query: string;
  folderId: string | null | undefined;
}) {
  const client = useQueryClient();
  const { data: session, isPending: sessionPending } = useSession();
  const userId = !sessionPending && session?.user.id ? session.user.id : null;
  const active = open && userId !== null;
  const search = query.trim();
  const { mode, scope } = mentionDisplayScope(search, search ? undefined : folderId);
  const [display, dispatch] = useReducer(mentionDisplayReducer, emptyMentionDisplay);
  const [request, setRequest] = useState<MentionRequest | null>(null);
  const epoch = useRef(0);
  const live = useRef({ active, userId, scope });
  live.current = { active, userId, scope };

  // This disabled observer retains only the user's most recent display snapshot, without TTL.
  useQuery(mentionRecentCacheOptions(userId));
  useEffect(() => {
    if (!userId) return;
    return subscribeMentionSnapshotInvalidation(client, userId, () => {
      dispatch({ type: "invalidate", ownerId: userId });
    });
  }, [client, userId]);

  const folders = useQuery({
    ...mentionFolderCacheOptions(userId, active),
    queryFn: ({ signal }) => {
      if (!userId) throw new Error("Asset mentions require a session");
      return unwrap(
        quietApi.api.assets.folders.initialize.$post({ json: {} }, { init: { signal } }),
      );
    },
  });
  useEffect(() => {
    if (!active) return;
    const key = mentionFolderCacheOptions(userId, true).queryKey;
    return () => {
      void client.cancelQueries({ queryKey: key, exact: true });
    };
  }, [active, client, userId]);

  useEffect(() => {
    const currentEpoch = ++epoch.current;
    const options = mentionAssetCacheOptions({ userId, open: active, folderId, search });
    const cached =
      client.getQueryState(options.queryKey)?.status === "error"
        ? []
        : client.getQueryData<MentionAsset[]>(options.queryKey);
    dispatch({
      type: "start",
      input: {
        ownerId: active ? userId : null,
        scope,
        mode,
        epoch: currentEpoch,
        query: search,
        recent: readMentionSearchSnapshot(client, userId),
        folderCache: cached,
      },
    });
    setRequest(null);
    if (!active || !userId || mode === "root") return;
    const startRequest = () => {
      if (
        epoch.current !== currentEpoch ||
        !live.current.active ||
        live.current.userId !== userId ||
        live.current.scope !== scope
      )
        return;
      dispatch({ type: "request", ownerId: userId, scope, epoch: currentEpoch });
      setRequest({ ownerId: userId, scope, epoch: currentEpoch, search, folderId });
    };
    const timer = search ? setTimeout(startRequest, ASSET_SEARCH_DELAY) : undefined;
    if (!search) startRequest();
    return () => {
      clearTimeout(timer);
      ++epoch.current;
      void client.cancelQueries({ queryKey: options.queryKey, exact: true });
    };
  }, [active, client, folderId, mode, scope, search, userId]);

  const requestCurrent = Boolean(active && request?.ownerId === userId && request.scope === scope);
  const assetOptions = mentionAssetCacheOptions({
    userId: request?.ownerId ?? null,
    open: requestCurrent,
    folderId: request?.folderId,
    search: request?.search ?? "",
  });
  const assets = useQuery({
    ...assetOptions,
    queryFn: async ({ signal }) => {
      if (!request) throw new Error("Asset mentions require an active request");
      const result = await unwrap(
        quietApi.api.assets.list.$post(
          { json: mentionAssetRequest(request.folderId, request.search) },
          { init: { signal } },
        ),
      );
      return mentionAssetsFromRecords(result.items);
    },
  });
  useEffect(() => {
    // Re-read settlement after cache writes too, even when status flags are unchanged.
    void assets.data;
    if (!requestCurrent || !request || assets.isFetching || (!assets.isSuccess && !assets.isError))
      return;
    if (
      epoch.current !== request.epoch ||
      !live.current.active ||
      live.current.userId !== request.ownerId ||
      live.current.scope !== request.scope
    )
      return;
    const key = mentionAssetCacheOptions({
      userId: request.ownerId,
      open: true,
      folderId: request.folderId,
      search: request.search,
    }).queryKey;
    const items = readMentionAssetSettlement(client, key);
    if (items === undefined) return;
    dispatch({ type: "settle", ...request, items });
    if (request.search) {
      client.setQueryData(mentionRecentCacheOptions(request.ownerId).queryKey, {
        query: request.search,
        items,
      });
    } else if (assets.isError) {
      // Folder wrappers have no transport TTL; preserve the settled empty display on re-entry.
      client.setQueryData(
        mentionAssetCacheOptions({
          userId: request.ownerId,
          open: true,
          folderId: request.folderId,
          search: "",
        }).queryKey,
        items,
      );
    }
  }, [
    assets.data,
    assets.isError,
    assets.isFetching,
    assets.isSuccess,
    client,
    request,
    requestCurrent,
  ]);

  // Gate the render itself, before effects, so account/scope changes cannot flash private rows.
  let visible = display;
  if (!active || display.ownerId !== userId || display.scope !== scope) {
    const key = mentionAssetCacheOptions({ userId, open: active, folderId, search }).queryKey;
    visible = startMentionDisplay(display, {
      ownerId: active ? userId : null,
      scope,
      mode,
      epoch: epoch.current,
      query: search,
      recent: readMentionSearchSnapshot(client, userId),
      folderCache:
        client.getQueryState(key)?.status === "error"
          ? []
          : client.getQueryData<MentionAsset[]>(key),
    });
  }
  let loading: "root" | "search" | "folder" | null = null;
  if (active && mode === "root" && folders.isPending) loading = "root";
  else if (active && visible.phase === "loading") loading = mode === "folder" ? "folder" : "search";
  return {
    folders: active && folders.isSuccess ? folders.data : [],
    canBrowseFolders: active && folders.isSuccess,
    items: active ? visible.items : [],
    loading,
  };
}
