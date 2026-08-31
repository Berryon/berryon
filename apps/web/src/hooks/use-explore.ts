import { api, unwrap } from "@/lib/api";
import {
  getMockExploreCategoriesWithDelay,
  listMockExploreWorksWithDelay,
  shouldUseMockExplore,
} from "@/lib/mock-explore";
import type {
  DeleteExploreWork,
  GetExploreWorkDetail,
  ListExploreProjectMedia,
  ListExploreWorks,
  PublishExploreWork,
  RemixExploreAsset,
  SaveExploreWork,
  UpdateExploreAssets,
  UpdateExploreWork,
} from "@repo/shared";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { invalidateProfileQueries } from "./use-profile";

export const exploreKeys = {
  all: ["explore"] as const,
  categories: () => [...exploreKeys.all, "categories"] as const,
  lists: () => [...exploreKeys.all, "list"] as const,
  list: (params: ListExploreWorks) => [...exploreKeys.lists(), params] as const,
  infiniteList: (params: Omit<ListExploreWorks, "cursor">) =>
    [...exploreKeys.lists(), "infinite", params] as const,
  details: () => [...exploreKeys.all, "detail"] as const,
  detail: (params: GetExploreWorkDetail) => [...exploreKeys.details(), params] as const,
  projectMediaLists: () => [...exploreKeys.all, "project-media"] as const,
  projectMedia: (params: ListExploreProjectMedia) =>
    [...exploreKeys.projectMediaLists(), params] as const,
};

export function useExploreCategories() {
  const mockExploreEnabled = shouldUseMockExplore();

  return useQuery({
    queryKey: mockExploreEnabled ? [...exploreKeys.categories(), "mock"] : exploreKeys.categories(),
    queryFn: () =>
      mockExploreEnabled
        ? getMockExploreCategoriesWithDelay()
        : unwrap(api.api.explore.categories.$post()),
  });
}

export function useExploreWorks(params: ListExploreWorks) {
  const mockExploreEnabled = shouldUseMockExplore();

  return useQuery({
    queryKey: mockExploreEnabled ? [...exploreKeys.list(params), "mock"] : exploreKeys.list(params),
    queryFn: () =>
      mockExploreEnabled
        ? listMockExploreWorksWithDelay(params)
        : unwrap(api.api.explore.list.$post({ json: params })),
  });
}

export function useInfiniteExploreWorks(params: Omit<ListExploreWorks, "cursor">) {
  const mockExploreEnabled = shouldUseMockExplore();

  return useInfiniteQuery({
    queryKey: mockExploreEnabled
      ? [...exploreKeys.infiniteList(params), "mock"]
      : exploreKeys.infiniteList(params),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      mockExploreEnabled
        ? listMockExploreWorksWithDelay({ ...params, cursor: pageParam })
        : unwrap(api.api.explore.list.$post({ json: { ...params, cursor: pageParam } })),
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });
}

export function useExploreWorkDetail(params: GetExploreWorkDetail) {
  return useQuery({
    queryKey: exploreKeys.detail(params),
    queryFn: () => unwrap(api.api.explore.detail.$post({ json: params })),
    enabled: Boolean(params.slug || params.workId),
  });
}

export function usePublishExploreWork() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: PublishExploreWork) => unwrap(api.api.explore.publish.$post({ json: data })),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: exploreKeys.lists() });
    },
  });
}

export function useUpdateExploreWork() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: UpdateExploreWork) => unwrap(api.api.explore.update.$post({ json: data })),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: exploreKeys.lists() });
      queryClient.invalidateQueries({ queryKey: exploreKeys.details() });
      queryClient.invalidateQueries({
        queryKey: exploreKeys.detail({ workId: variables.workId }),
      });
      invalidateProfileQueries(queryClient);
    },
  });
}

export function useDeleteExploreWork() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: DeleteExploreWork) => unwrap(api.api.explore.delete.$post({ json: data })),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: exploreKeys.lists() });
      queryClient.invalidateQueries({ queryKey: exploreKeys.details() });
      queryClient.removeQueries({ queryKey: exploreKeys.detail({ workId: variables.workId }) });
      invalidateProfileQueries(queryClient);
    },
  });
}

export function useHideShowcaseWork() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: { workId: string }) =>
      unwrap(api.api.admin.showcase.hide.$post({ json: data })),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: exploreKeys.lists() });
      queryClient.invalidateQueries({ queryKey: exploreKeys.details() });
      queryClient.removeQueries({ queryKey: exploreKeys.detail({ workId: variables.workId }) });
      invalidateProfileQueries(queryClient);
    },
  });
}

export function useExploreProjectMedia(params: ListExploreProjectMedia) {
  return useQuery({
    queryKey: exploreKeys.projectMedia(params),
    queryFn: () => unwrap(api.api.explore["project-media"].$post({ json: params })),
    enabled: Boolean(params.workId),
  });
}

export function useUpdateExploreAssets() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: UpdateExploreAssets) =>
      unwrap(api.api.explore["update-assets"].$post({ json: data })),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: exploreKeys.lists() });
      queryClient.invalidateQueries({ queryKey: exploreKeys.details() });
      queryClient.invalidateQueries({ queryKey: exploreKeys.projectMediaLists() });
      invalidateProfileQueries(queryClient);
    },
  });
}

export function useSaveExploreWork() {
  return useMutation({
    mutationFn: (data: SaveExploreWork) => unwrap(api.api.explore.save.$post({ json: data })),
  });
}

export function useRemixExploreAsset() {
  return useMutation({
    mutationFn: (data: RemixExploreAsset) => unwrap(api.api.explore.remix.$post({ json: data })),
  });
}

export function useOpenExploreAsCanvas() {
  return useMutation({
    mutationFn: (data: GetExploreWorkDetail) =>
      unwrap(api.api.explore["open-as-canvas"].$post({ json: data })),
  });
}
