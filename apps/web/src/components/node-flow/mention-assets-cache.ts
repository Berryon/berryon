import type { QueryClient, QueryKey } from "@tanstack/react-query";
import type { MentionAsset } from "./mention-library-model";

const requestPolicy = {
  retry: false,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
  refetchInterval: false,
  // Alova attempts offline requests too; a cold offline query settles as empty.
  networkMode: "always",
} as const;

/** Keep mention responses distinct from ordinary lists, inside existing mutation families. */
export function mentionFolderCacheOptions(userId: string | null, open: boolean) {
  return {
    queryKey: ["asset-folders", "node-flow-mentions", userId] as const,
    enabled: open && userId !== null,
    staleTime: 0,
    ...requestPolicy,
  };
}

export function mentionAssetCacheOptions({
  userId,
  open,
  folderId,
  search,
}: {
  userId: string | null;
  open: boolean;
  folderId: string | null | undefined;
  search: string;
}) {
  const normalized = search.trim();
  const scopeFolder = normalized ? undefined : folderId;
  return {
    queryKey: [
      "assets",
      "node-flow-mentions",
      {
        userId,
        type: "image",
        folderId: scopeFolder,
        search: normalized,
        limit: normalized ? 20 : 50,
      },
    ] as const,
    enabled: open && userId !== null && (Boolean(normalized) || scopeFolder !== undefined),
    staleTime: normalized ? 300_000 : 0,
    ...requestPolicy,
  };
}

export interface MentionSearchSnapshot {
  query: string;
  items: MentionAsset[];
}

export function mentionRecentCacheOptions(userId: string | null) {
  return {
    queryKey: ["assets", "node-flow-mention-recent-search", userId] as const,
    enabled: false,
    queryFn: () => null,
    initialData: null,
    staleTime: Infinity,
    gcTime: Infinity,
  };
}

export function readMentionSearchSnapshot(client: QueryClient, userId: string | null) {
  if (!userId) return null;
  const key = mentionRecentCacheOptions(userId).queryKey;
  if (client.getQueryState(key)?.isInvalidated) return null;
  return client.getQueryData<MentionSearchSnapshot | null>(key) ?? null;
}

/** Invalidated old successes must not refill the display; terminal failures still clear it. */
export function readMentionAssetSettlement(client: QueryClient, key: QueryKey) {
  const state = client.getQueryState<MentionAsset[]>(key);
  if (state?.fetchStatus !== "idle") return undefined;
  if (state.status === "error") return [];
  if (state.status === "success" && !state.isInvalidated) return state.data;
  return undefined;
}

/** Disabled recent observers do not refetch; explicitly discard their mutation-invalidated display. */
export function subscribeMentionSnapshotInvalidation(
  client: QueryClient,
  userId: string,
  onInvalidate: () => void,
) {
  const key = mentionRecentCacheOptions(userId).queryKey;
  const invalidate = () => {
    client.setQueryData(key, null);
    onInvalidate();
  };
  if (client.getQueryState(key)?.isInvalidated) invalidate();
  return client.getQueryCache().subscribe((event) => {
    if (
      event.type === "updated" &&
      event.action.type === "invalidate" &&
      event.query.queryKey[0] === key[0] &&
      event.query.queryKey[1] === key[1] &&
      event.query.queryKey[2] === userId
    )
      invalidate();
  });
}

/** Omission searches every folder; explicit null requests only unfiled images. */
export function mentionAssetRequest(folderId: string | null | undefined, search: string) {
  const normalized = search.trim();
  return {
    type: "image" as const,
    limit: normalized ? 20 : 50,
    ...(!normalized && folderId !== undefined ? { folderId } : {}),
    ...(normalized ? { search: normalized } : {}),
  };
}
