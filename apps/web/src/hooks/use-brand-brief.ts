import type {
  BindBrandKit,
  BrandBrief,
  BrandKitSummary,
  BrandManualParseResponse,
  CreateBrandKit,
  DeleteBrandKit,
  SaveBrandBrief,
  UnbindBrandKit,
  UpdateBrandKit,
} from "@repo/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { api, unwrap } from "@/lib/api";
import { normalizeBrandBrief } from "@/lib/brand-brief";

export const brandBriefKeys = {
  all: ["brand-briefs"] as const,
  list: () => [...brandBriefKeys.all, "list"] as const,
  kit: (brandKitId: string) => [...brandBriefKeys.all, "kit", brandKitId] as const,
  detail: (projectId: string) => [...brandBriefKeys.all, projectId] as const,
};

export function useBrandKits() {
  return useQuery({
    queryKey: brandBriefKeys.list(),
    queryFn: async () => {
      const data = await unwrap(api.api["brand-briefs"].list.$post({ json: {} }));
      return data.brandKits as BrandKitSummary[];
    },
  });
}

export async function fetchBrandBrief(projectId: string) {
  const data = await unwrap(
    api.api["brand-briefs"].get.$post({
      json: { projectId },
    }),
  );
  return {
    exists: data.exists,
    brief: normalizeBrandBrief(data.brief),
  };
}

export function useBrandBrief(projectId: string | undefined) {
  return useQuery({
    queryKey: brandBriefKeys.detail(projectId ?? ""),
    queryFn: () => fetchBrandBrief(projectId ?? ""),
    enabled: !!projectId,
    staleTime: 10_000,
    refetchOnWindowFocus: "always",
  });
}

export function useBrandKit(brandKitId: string | undefined) {
  return useQuery({
    queryKey: brandBriefKeys.kit(brandKitId ?? ""),
    queryFn: async () => {
      const data = await unwrap(
        api.api["brand-briefs"]["get-kit"].$post({
          json: { brandKitId: brandKitId ?? "" },
        }),
      );
      return data.brandKit;
    },
    enabled: !!brandKitId,
  });
}

export function useCreateBrandKit() {
  const queryClient = useQueryClient();
  const { t } = useTranslation("brandKits");

  return useMutation({
    mutationFn: async (params: CreateBrandKit) => {
      const data = await unwrap(api.api["brand-briefs"]["create-kit"].$post({ json: params }));
      return data.brandKit;
    },
    onSuccess: (brandKit) => {
      queryClient.invalidateQueries({ queryKey: brandBriefKeys.list() });
      queryClient.setQueryData(brandBriefKeys.kit(brandKit.id), brandKit);
      toast.success(t("toast.created"));
    },
  });
}

export function useUpdateBrandKit() {
  const queryClient = useQueryClient();
  const { t } = useTranslation("brandKits");

  return useMutation({
    mutationFn: async (params: UpdateBrandKit) => {
      const data = await unwrap(api.api["brand-briefs"]["update-kit"].$post({ json: params }));
      return data.brandKit;
    },
    onSuccess: (brandKit) => {
      queryClient.invalidateQueries({ queryKey: brandBriefKeys.all });
      queryClient.setQueryData(brandBriefKeys.kit(brandKit.id), brandKit);
      toast.success(t("toast.updated"));
    },
  });
}

export function useDeleteBrandKit() {
  const queryClient = useQueryClient();
  const { t } = useTranslation("brandKits");

  return useMutation({
    mutationFn: (params: DeleteBrandKit) =>
      unwrap(api.api["brand-briefs"]["delete-kit"].$post({ json: params })),
    onSuccess: (_, { brandKitId }) => {
      queryClient.removeQueries({ queryKey: brandBriefKeys.kit(brandKitId) });
      queryClient.invalidateQueries({ queryKey: brandBriefKeys.list() });
      toast.success(t("toast.deleted"));
    },
    onError: () => toast.error(t("toast.deleteFailed")),
  });
}

export function useSaveBrandBrief() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: SaveBrandBrief) => {
      const data = await unwrap(api.api["brand-briefs"].save.$post({ json: params }));
      return {
        exists: data.exists,
        brief: normalizeBrandBrief(data.brief) as BrandBrief,
      };
    },
    onSuccess: (_, { projectId }) => {
      queryClient.invalidateQueries({ queryKey: brandBriefKeys.list() });
      queryClient.invalidateQueries({ queryKey: brandBriefKeys.detail(projectId) });
    },
  });
}

export function useBindBrandKit() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: BindBrandKit) => {
      const data = await unwrap(api.api["brand-briefs"]["bind-project"].$post({ json: params }));
      return {
        exists: data.exists,
        brief: normalizeBrandBrief(data.brief) as BrandBrief,
      };
    },
    onSuccess: (_, { projectId }) => {
      queryClient.invalidateQueries({ queryKey: brandBriefKeys.detail(projectId) });
      queryClient.invalidateQueries({ queryKey: brandBriefKeys.list() });
    },
  });
}

export function useUnbindBrandKit() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (params: UnbindBrandKit) =>
      unwrap(api.api["brand-briefs"]["unbind-project"].$post({ json: params })),
    onSuccess: (_, { projectId }) => {
      queryClient.invalidateQueries({ queryKey: brandBriefKeys.detail(projectId) });
      queryClient.invalidateQueries({ queryKey: brandBriefKeys.list() });
    },
  });
}

export function useParseBrandManual() {
  return useMutation({
    mutationFn: async ({
      projectId,
      file,
      locale,
    }: {
      projectId?: string;
      file: File;
      locale: "zh-CN" | "en";
    }) =>
      unwrap(
        api.api["brand-briefs"]["parse-manual"].$post({
          form: projectId ? { projectId, file, locale } : { file, locale },
        }),
      ) as Promise<BrandManualParseResponse>,
  });
}
