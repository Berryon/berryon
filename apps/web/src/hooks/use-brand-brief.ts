import { api, unwrap } from "@/lib/api";
import { normalizeBrandBrief } from "@/lib/brand-brief";
import type {
  BindBrandKit,
  BrandBrief,
  BrandKitSummary,
  BrandManualParseResponse,
  SaveBrandBrief,
} from "@repo/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export const brandBriefKeys = {
  all: ["brand-briefs"] as const,
  list: () => [...brandBriefKeys.all, "list"] as const,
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

export function useBrandBrief(projectId: string | undefined) {
  return useQuery({
    queryKey: brandBriefKeys.detail(projectId ?? ""),
    queryFn: async () => {
      const data = await unwrap(
        api.api["brand-briefs"].get.$post({
          json: { projectId: projectId ?? "" },
        }),
      );
      return {
        exists: data.exists,
        brief: normalizeBrandBrief(data.brief),
      };
    },
    enabled: !!projectId,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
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
      projectId: string;
      file: File;
      locale: "zh-CN" | "en";
    }) =>
      unwrap(
        api.api["brand-briefs"]["parse-manual"].$post({
          form: { projectId, file, locale },
        }),
      ) as Promise<BrandManualParseResponse>,
  });
}
