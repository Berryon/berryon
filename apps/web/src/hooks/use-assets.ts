import type { AssetType, SaveFromCanvas } from "@repo/shared";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { api, quietApi, unwrap } from "@/lib/api";
import { accountRequest, useConfirmedUserId } from "@/lib/auth-client";

const ASSETS_KEY = "assets";
const FOLDERS_KEY = "asset-folders";
const USAGE_KEY = "asset-usage";

// Keep the visible input and its pending request scoped to this library opening.
export function useAssetSearch(enabled: boolean) {
  const [search, setSearch] = useState("");
  const [settled, setSettled] = useState("");
  const query = search.trim();
  useEffect(() => {
    if (!enabled) setSearch("");
    if (!enabled || !query) {
      setSettled("");
      return;
    }
    const timer = setTimeout(() => setSettled(query), 300);
    return () => clearTimeout(timer);
  }, [enabled, query]);
  return { search, setSearch, query: query ? settled : "", waiting: !!query && query !== settled };
}

export function useMoodboardAssetPages(query: string, enabled: boolean) {
  const ownerId = useConfirmedUserId();
  return useInfiniteQuery({
    queryKey: [ASSETS_KEY, "moodboard-images", ownerId, query],
    enabled: enabled && !!ownerId,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        quietApi.api.assets.list.$post(
          { json: { type: "image", search: query || undefined, cursor: pageParam } },
          accountRequest(ownerId, signal),
        ),
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
}

export function useAssetList(params: {
  folderId?: string | null;
  type?: AssetType | null;
  search?: string;
  enabled?: boolean;
}) {
  const ownerId = useConfirmedUserId();
  return useQuery({
    queryKey: [
      ASSETS_KEY,
      ownerId,
      { folderId: params.folderId ?? null, type: params.type ?? null, search: params.search ?? "" },
    ],
    enabled: !!ownerId && (params.enabled ?? true),
    queryFn: async ({ signal }) => {
      const res = await api.api.assets.list.$post(
        {
          json: {
            folderId: params.folderId ?? undefined,
            type: params.type ?? undefined,
            search: params.search || undefined,
          },
        },
        accountRequest(ownerId, signal),
      );
      const json = await res.json();
      if (!json.success) throw new Error("Failed to list assets");
      return json.data;
    },
  });
}

export function useAssetFolders() {
  const ownerId = useConfirmedUserId();
  return useQuery({
    queryKey: [FOLDERS_KEY, ownerId],
    enabled: !!ownerId,
    queryFn: async ({ signal }) => {
      const res = await api.api.assets.folders.list.$post(
        { json: {} },
        accountRequest(ownerId, signal),
      );
      const json = await res.json();
      if (!json.success) throw new Error("Failed to list folders");
      return json.data;
    },
  });
}

export function useStorageUsage() {
  const ownerId = useConfirmedUserId();
  return useQuery({
    queryKey: [USAGE_KEY, ownerId],
    enabled: !!ownerId,
    queryFn: async ({ signal }) => {
      const res = await api.api.assets.usage.$post(undefined, accountRequest(ownerId, signal));
      const json = await res.json();
      if (!json.success) throw new Error("Failed to get storage usage");
      return json.data;
    },
  });
}

export function useDeleteAssets() {
  const qc = useQueryClient();
  const { t } = useTranslation("assets");

  return useMutation({
    mutationFn: async (assetIds: string[]) => {
      const res = await api.api.assets.delete.$post({ json: { assetIds } });
      return res.json();
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: [ASSETS_KEY] });
      qc.invalidateQueries({ queryKey: [USAGE_KEY] });
    },
    onSuccess: () => {
      toast.success(t("toast.deleted"));
    },
  });
}

export function useCreateFolder() {
  const qc = useQueryClient();
  const { t } = useTranslation("assets");

  return useMutation({
    mutationFn: async (name: string) => {
      const res = await api.api.assets.folders.create.$post({ json: { name } });
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [FOLDERS_KEY] });
      toast.success(t("toast.folderCreated"));
    },
  });
}

export function useUpdateAsset() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (params: { assetId: string; title?: string; folderId?: string | null }) => {
      const res = await api.api.assets.update.$post({ json: params });
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [ASSETS_KEY] });
    },
  });
}

export function useCreatePromptAsset() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (params: { title: string; content: string }) => {
      const res = await api.api.assets["create-prompt"].$post({ json: params });
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [ASSETS_KEY] });
      qc.invalidateQueries({ queryKey: [USAGE_KEY] });
    },
  });
}

export function useSaveFromCanvas(options?: { showToast?: boolean }) {
  const qc = useQueryClient();
  const { t } = useTranslation("assets");
  const showToast = options?.showToast ?? true;

  return useMutation({
    mutationFn: async (params: SaveFromCanvas) => {
      return unwrap(api.api.assets["save-from-canvas"].$post({ json: params }));
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [ASSETS_KEY] });
      qc.invalidateQueries({ queryKey: [USAGE_KEY] });
      if (showToast) {
        toast.success(t("toast.savedToAssets"));
      }
    },
  });
}

export function useCopyAssetToCanvas(options: { quiet?: boolean } = {}) {
  const qc = useQueryClient();
  const client = options.quiet ? quietApi : api;

  return useMutation({
    retry: false,
    mutationFn: async (params: { assetId: string; projectId: string; teamId?: string }) => {
      const res = await client.api.assets["copy-to-canvas"].$post({ json: params });
      const json = await res.json();
      if (!json.success) throw new Error("Failed to copy asset to canvas");
      return json.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [USAGE_KEY] });
    },
  });
}

export function useDeleteFolder() {
  const qc = useQueryClient();
  const { t } = useTranslation("assets");

  return useMutation({
    mutationFn: async (folderId: string) => {
      const res = await api.api.assets.folders.delete.$post({ json: { folderId } });
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [FOLDERS_KEY] });
      qc.invalidateQueries({ queryKey: [ASSETS_KEY] });
      toast.success(t("toast.folderDeleted"));
    },
  });
}
