import type {
  AddMoodboardFromUrl,
  AddMoodboardItems,
  CreateMoodboard,
  DuplicateMoodboard,
  RemoveMoodboardItems,
  ReorderMoodboardItems,
  UpdateMoodboard,
} from "@repo/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { api, unwrap } from "@/lib/api";

export const MOODBOARDS_KEY = "moodboards";

export function useMoodboardList(params?: { search?: string; enabled?: boolean }) {
  return useQuery({
    queryKey: [MOODBOARDS_KEY, { search: params?.search ?? "" }],
    enabled: params?.enabled ?? true,
    queryFn: () =>
      unwrap(
        api.api.moodboards.list.$post({
          json: { search: params?.search || undefined },
        }),
      ),
  });
}

export function useMoodboardDetail(moodboardId?: string | null, enabled = true) {
  return useQuery({
    queryKey: [MOODBOARDS_KEY, "detail", moodboardId ?? null],
    enabled: enabled && Boolean(moodboardId),
    queryFn: () =>
      unwrap(
        api.api.moodboards.get.$post({
          json: { moodboardId: moodboardId ?? "" },
        }),
      ),
  });
}

export function useCreateMoodboard() {
  const qc = useQueryClient();
  const { t } = useTranslation("assets");

  return useMutation({
    mutationFn: (params: CreateMoodboard) =>
      unwrap(api.api.moodboards.create.$post({ json: params })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [MOODBOARDS_KEY] });
      toast.success(t("moodboards.toast.created"));
    },
  });
}

export function useUpdateMoodboard() {
  const qc = useQueryClient();
  const { t } = useTranslation("assets");

  return useMutation({
    mutationFn: (params: UpdateMoodboard) =>
      unwrap(api.api.moodboards.update.$post({ json: params })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [MOODBOARDS_KEY] });
      toast.success(t("moodboards.toast.updated"));
    },
  });
}

export function useDeleteMoodboard() {
  const qc = useQueryClient();
  const { t } = useTranslation("assets");

  return useMutation({
    mutationFn: (moodboardId: string) =>
      unwrap(api.api.moodboards.delete.$post({ json: { moodboardId } })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [MOODBOARDS_KEY] });
      toast.success(t("moodboards.toast.deleted"));
    },
  });
}

export function useDuplicateMoodboard() {
  const qc = useQueryClient();
  const { t } = useTranslation("assets");

  return useMutation({
    mutationFn: (params: DuplicateMoodboard) =>
      unwrap(api.api.moodboards.duplicate.$post({ json: params })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [MOODBOARDS_KEY] });
      toast.success(t("moodboards.toast.duplicated"));
    },
  });
}

export function useAddMoodboardItems() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (params: AddMoodboardItems) =>
      unwrap(api.api.moodboards["add-items"].$post({ json: params })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [MOODBOARDS_KEY] });
    },
  });
}

export function useAddMoodboardFromUrl() {
  const qc = useQueryClient();
  const { t } = useTranslation("assets");

  return useMutation({
    mutationFn: (params: AddMoodboardFromUrl) =>
      unwrap(api.api.moodboards["add-from-url"].$post({ json: params })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [MOODBOARDS_KEY] });
      qc.invalidateQueries({ queryKey: ["assets"] });
      qc.invalidateQueries({ queryKey: ["asset-usage"] });
      toast.success(t("moodboards.toast.linkAdded"));
    },
  });
}

export function useRemoveMoodboardItems() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (params: RemoveMoodboardItems) =>
      unwrap(api.api.moodboards["remove-items"].$post({ json: params })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [MOODBOARDS_KEY] });
    },
  });
}

export function useReorderMoodboardItems() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (params: ReorderMoodboardItems) =>
      unwrap(api.api.moodboards["reorder-items"].$post({ json: params })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [MOODBOARDS_KEY] });
    },
  });
}
