import { api } from "@/lib/api";
import type { AssetType } from "@repo/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

const ASSETS_KEY = "assets";
const FOLDERS_KEY = "asset-folders";
const USAGE_KEY = "asset-usage";

export function useAssetList(params: {
  folderId?: string | null;
  type?: AssetType | null;
  search?: string;
  trash?: boolean;
}) {
  return useQuery({
    queryKey: [ASSETS_KEY, params],
    queryFn: async () => {
      const res = await api.api.assets.list.$post({
        json: {
          folderId: params.folderId ?? undefined,
          type: params.type ?? undefined,
          search: params.search || undefined,
          trash: params.trash ?? false,
        },
      });
      const json = await res.json();
      if (!json.success) throw new Error("Failed to list assets");
      return json.data;
    },
  });
}

export function useAssetFolders() {
  return useQuery({
    queryKey: [FOLDERS_KEY],
    queryFn: async () => {
      const res = await api.api.assets.folders.list.$post();
      const json = await res.json();
      if (!json.success) throw new Error("Failed to list folders");
      return json.data;
    },
  });
}

export function useStorageUsage() {
  return useQuery({
    queryKey: [USAGE_KEY],
    queryFn: async () => {
      const res = await api.api.assets.usage.$post();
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
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [ASSETS_KEY] });
      toast.success(t("toast.deleted"));
    },
  });
}

export function useRestoreAssets() {
  const qc = useQueryClient();
  const { t } = useTranslation("assets");

  return useMutation({
    mutationFn: async (assetIds: string[]) => {
      const res = await api.api.assets.restore.$post({ json: { assetIds } });
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [ASSETS_KEY] });
      toast.success(t("toast.restored"));
    },
  });
}

export function usePermanentDeleteAssets() {
  const qc = useQueryClient();
  const { t } = useTranslation("assets");

  return useMutation({
    mutationFn: async (assetIds: string[]) => {
      const res = await api.api.assets["delete-permanent"].$post({ json: { assetIds } });
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [ASSETS_KEY] });
      qc.invalidateQueries({ queryKey: [USAGE_KEY] });
      toast.success(t("toast.deletedPermanently"));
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

export function useSaveFromCanvas() {
  const qc = useQueryClient();
  const { t } = useTranslation("assets");

  return useMutation({
    mutationFn: async (params: { aiImageId: string; title?: string }) => {
      const res = await api.api.assets["save-from-canvas"].$post({ json: params });
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [ASSETS_KEY] });
      qc.invalidateQueries({ queryKey: [USAGE_KEY] });
      toast.success(t("toast.savedToAssets"));
    },
  });
}

export function useInsertToCanvas() {
  return useMutation({
    mutationFn: async (params: { assetIds: string[]; projectId: string }) => {
      const res = await api.api.assets["insert-to-canvas"].$post({ json: params });
      const json = await res.json();
      if (!json.success) throw new Error("Failed to insert to canvas");
      return json.data;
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
