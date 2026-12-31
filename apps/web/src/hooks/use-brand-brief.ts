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
import { api, quietApi, unwrap } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { normalizeBrandBrief } from "@/lib/brand-brief";
import { uploadBrandManual } from "@/lib/upload-brand-manual";

export function brandBriefKeys(ownerId: string | undefined) {
  const all = ["brand-briefs", ownerId ?? null] as const;
  return {
    all,
    list: () => [...all, "list"] as const,
    kit: (brandKitId: string) => [...all, "kit", brandKitId] as const,
    detail: (projectId: string) => [...all, "project", projectId] as const,
  };
}

function useBrandBriefKeys() {
  const { data: session } = useSession();
  return brandBriefKeys(session?.user.id);
}

export function useBrandKits() {
  const keys = useBrandBriefKeys();
  return useQuery({
    queryKey: keys.list(),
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
  const keys = useBrandBriefKeys();
  return useQuery({
    queryKey: keys.detail(projectId ?? ""),
    queryFn: () => fetchBrandBrief(projectId ?? ""),
    enabled: !!projectId,
    staleTime: 10_000,
    refetchOnWindowFocus: "always",
  });
}

export function useBrandKit(brandKitId: string | undefined) {
  const keys = useBrandBriefKeys();
  return useQuery({
    queryKey: keys.kit(brandKitId ?? ""),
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
  const keys = useBrandBriefKeys();
  const { t } = useTranslation("brandKits");

  return useMutation({
    mutationFn: async (params: CreateBrandKit) => {
      const data = await unwrap(api.api["brand-briefs"]["create-kit"].$post({ json: params }));
      return data.brandKit;
    },
    onSuccess: (brandKit) => {
      queryClient.invalidateQueries({ queryKey: keys.list() });
      queryClient.setQueryData(keys.kit(brandKit.id), brandKit);
      toast.success(t("toast.created"));
    },
  });
}

export function useUpdateBrandKit() {
  const queryClient = useQueryClient();
  const keys = useBrandBriefKeys();
  const { t } = useTranslation("brandKits");

  return useMutation({
    mutationFn: async (params: UpdateBrandKit) => {
      const data = await unwrap(api.api["brand-briefs"]["update-kit"].$post({ json: params }));
      return data.brandKit;
    },
    onSuccess: (brandKit) => {
      queryClient.invalidateQueries({ queryKey: keys.all });
      queryClient.setQueryData(keys.kit(brandKit.id), brandKit);
      toast.success(t("toast.updated"));
    },
  });
}

export function useDeleteBrandKit() {
  const queryClient = useQueryClient();
  const keys = useBrandBriefKeys();
  const { t } = useTranslation("brandKits");

  return useMutation({
    mutationFn: (params: DeleteBrandKit) =>
      unwrap(api.api["brand-briefs"]["delete-kit"].$post({ json: params })),
    onSuccess: (_, { brandKitId }) => {
      queryClient.removeQueries({ queryKey: keys.kit(brandKitId) });
      queryClient.invalidateQueries({ queryKey: keys.list() });
      toast.success(t("toast.deleted"));
    },
    onError: () => toast.error(t("toast.deleteFailed")),
  });
}

export function useSaveBrandBrief() {
  const queryClient = useQueryClient();
  const keys = useBrandBriefKeys();

  return useMutation({
    mutationFn: async (params: SaveBrandBrief) => {
      const data = await unwrap(api.api["brand-briefs"].save.$post({ json: params }));
      return {
        exists: data.exists,
        brief: normalizeBrandBrief(data.brief) as BrandBrief,
      };
    },
    onSuccess: (_, { projectId }) => {
      queryClient.invalidateQueries({ queryKey: keys.list() });
      queryClient.invalidateQueries({ queryKey: keys.detail(projectId) });
    },
  });
}

export function useBindBrandKit() {
  const queryClient = useQueryClient();
  const keys = useBrandBriefKeys();

  return useMutation({
    mutationFn: async (params: BindBrandKit) => {
      const data = await unwrap(api.api["brand-briefs"]["bind-project"].$post({ json: params }));
      return {
        exists: data.exists,
        brief: normalizeBrandBrief(data.brief) as BrandBrief,
      };
    },
    onSuccess: (_, { projectId }) => {
      queryClient.invalidateQueries({ queryKey: keys.detail(projectId) });
      queryClient.invalidateQueries({ queryKey: keys.list() });
    },
  });
}

export function useUnbindBrandKit() {
  const queryClient = useQueryClient();
  const keys = useBrandBriefKeys();

  return useMutation({
    mutationFn: (params: UnbindBrandKit) =>
      unwrap(api.api["brand-briefs"]["unbind-project"].$post({ json: params })),
    onSuccess: (_, { projectId }) => {
      queryClient.invalidateQueries({ queryKey: keys.detail(projectId) });
      queryClient.invalidateQueries({ queryKey: keys.list() });
    },
  });
}

export function useParseBrandManual() {
  return useMutation({
    retry: false,
    mutationFn: ({
      projectId,
      file,
      locale,
    }: {
      projectId?: string;
      file: File;
      locale: "zh-CN" | "en";
    }) =>
      uploadBrandManual(
        file,
        (fileSize) =>
          unwrap(quietApi.api["brand-briefs"]["manual-upload"].$post({ json: { fileSize } })),
        (source) =>
          unwrap(
            api.api["brand-briefs"]["parse-manual"].$post({
              form: projectId ? { projectId, ...source, locale } : { ...source, locale },
            }),
          ) as Promise<BrandManualParseResponse>,
      ),
  });
}
