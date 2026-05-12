import { api, unwrap } from "@/lib/api";
import { normalizeBrandBrief } from "@/lib/brand-brief";
import type { BrandBrief, SaveBrandBrief } from "@repo/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export const brandBriefKeys = {
  all: ["brand-briefs"] as const,
  detail: (projectId: string) => [...brandBriefKeys.all, projectId] as const,
};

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
      queryClient.invalidateQueries({ queryKey: brandBriefKeys.detail(projectId) });
    },
  });
}
