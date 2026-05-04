import { api, unwrap } from "@/lib/api";
import type {
  ApiSuccess,
  ExploreWorkDetail,
  GetExploreWorkDetail,
  ListExploreWorks,
  ListExploreWorksResponse,
  PublishExploreWork,
  PublishExploreWorkResponse,
  RemixExploreAsset,
  RemixExploreAssetResponse,
  SaveExploreWork,
} from "@repo/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

type ExploreDetailResponse = {
  work: ExploreWorkDetail;
};

type SaveExploreWorkResponse = {
  saved: boolean;
  userId: string;
  workId: string;
  assetId: string | null;
};

export const exploreKeys = {
  all: ["explore"] as const,
  lists: () => [...exploreKeys.all, "list"] as const,
  list: (params: ListExploreWorks) => [...exploreKeys.lists(), params] as const,
  details: () => [...exploreKeys.all, "detail"] as const,
  detail: (params: GetExploreWorkDetail) => [...exploreKeys.details(), params] as const,
};

export function useExploreWorks(params: ListExploreWorks) {
  return useQuery({
    queryKey: exploreKeys.list(params),
    queryFn: () =>
      unwrap<ApiSuccess<ListExploreWorksResponse>>(api.api.explore.list.$post({ json: params })),
  });
}

export function useExploreWorkDetail(params: GetExploreWorkDetail) {
  return useQuery({
    queryKey: exploreKeys.detail(params),
    queryFn: () =>
      unwrap<ApiSuccess<ExploreDetailResponse>>(api.api.explore.detail.$post({ json: params })),
    enabled: Boolean(params.slug || params.workId),
  });
}

export function usePublishExploreWork() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: PublishExploreWork) =>
      unwrap<ApiSuccess<PublishExploreWorkResponse>>(api.api.explore.publish.$post({ json: data })),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: exploreKeys.lists() });
    },
  });
}

export function useSaveExploreWork() {
  return useMutation({
    mutationFn: (data: SaveExploreWork) =>
      unwrap<ApiSuccess<SaveExploreWorkResponse>>(api.api.explore.save.$post({ json: data })),
  });
}

export function useRemixExploreAsset() {
  return useMutation({
    mutationFn: (data: RemixExploreAsset) =>
      unwrap<ApiSuccess<RemixExploreAssetResponse>>(api.api.explore.remix.$post({ json: data })),
  });
}

export function useOpenExploreAsCanvas() {
  return useMutation({
    mutationFn: (data: GetExploreWorkDetail) =>
      unwrap<ApiSuccess<unknown>>(api.api.explore["open-as-canvas"].$post({ json: data })),
  });
}
