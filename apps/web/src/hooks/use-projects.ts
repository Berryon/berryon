import type { ApiResponse, CreateProject, ListProjectsResponse, UpdateProject } from "@repo/shared";
import type { NetworkMode } from "@tanstack/react-query";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, quietApi } from "@/lib/api";
import { deleteCachedCanvasProject } from "@/lib/canvas-local-cache";
import {
  mergeProjectUpdate,
  optimisticRemoveProjectFromProjectLists,
  PROJECT_LIST_PAGE_SIZE,
  type ProjectListFilters,
  type ProjectListPage,
  projectKeys,
  projectListNextPageParam,
  projectListRequest,
  resolveProjectListFilters,
  restoreProjectListSnapshots,
} from "./project-cache";

export type { ProjectListFilters } from "./project-cache";
export { projectKeys };

/**
 * Hook to fetch a paginated project list. Filters are server-side query params: the API applies
 * search/sort/order/editorType before pagination, so the UI never filters a single client page.
 */
export function useProjects(
  page = 1,
  limit = 20,
  options?: { enabled?: boolean; ownerId?: string },
  filters: Partial<ProjectListFilters> = {},
) {
  const resolved = resolveProjectListFilters(filters);
  const request = projectListRequest({ page, limit, filters: resolved });
  return useQuery({
    queryKey: options?.ownerId
      ? [...projectKeys.list(request), options.ownerId]
      : projectKeys.list(request),
    queryFn: async ({ signal }) => {
      const response = await api.api.projects.list.$post({ json: request }, { init: { signal } });
      const json = (await response.json()) as ApiResponse<ListProjectsResponse>;
      if (!json.success) {
        throw new Error(json.error?.message || "Failed to fetch projects");
      }
      return json.data;
    },
    enabled: options?.enabled ?? true,
  });
}

/**
 * Infinite project list with server-side search/sort and `pagination.total`-driven load-more.
 * Each page repeats the same filter params, so appended rows cannot mix different sort orders.
 */
export function useInfiniteProjects(
  filters: Partial<ProjectListFilters> = {},
  options?: { enabled?: boolean; limit?: number },
) {
  const resolved = resolveProjectListFilters(filters);
  const limit = options?.limit ?? PROJECT_LIST_PAGE_SIZE;
  return useInfiniteQuery({
    queryKey: projectKeys.infiniteList({
      limit,
      search: resolved.search,
      sort: resolved.sort,
      order: resolved.order,
      editorType: resolved.editorType,
      folderId: resolved.folderId,
    }),
    initialPageParam: 1,
    queryFn: async ({ pageParam, signal }): Promise<ProjectListPage> => {
      const request = projectListRequest({ page: pageParam, limit, filters: resolved });
      const response = await quietApi.api.projects.list.$post(
        { json: request },
        { init: { signal } },
      );
      const json = (await response.json()) as ApiResponse<ListProjectsResponse>;
      if (!json.success) {
        throw new Error(json.error?.message || "Failed to fetch projects");
      }
      return json.data;
    },
    getNextPageParam: (_lastPage, allPages) => projectListNextPageParam(allPages, limit),
    enabled: options?.enabled ?? true,
  });
}

export async function fetchProjectById(id: string, options?: { noStore?: boolean }) {
  const response = await api.api.projects[":id"].$get(
    { param: { id } },
    options?.noStore ? { init: { cache: "no-store" } } : undefined,
  );
  const json = await response.json();
  if (!json.success) {
    throw new Error(json.error?.message || "Failed to fetch project");
  }
  return json.data;
}

/**
 * Hook to fetch single project details
 */
export function useProject(id: string) {
  return useQuery({
    queryKey: projectKeys.detail(id),
    queryFn: () => fetchProjectById(id),
    enabled: !!id,
  });
}

/**
 * Hook to create a new project
 */
export function useCreateProject() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: CreateProject) => {
      const response = await api.api.projects.$post({ json: data });
      const json = await response.json();
      if (!json.success) {
        throw new Error(json.error?.message || "Failed to create project");
      }
      return json.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: projectKeys.lists() });
    },
  });
}

/**
 * Hook to update a project
 */
export function useUpdateProject(options?: { quiet?: boolean; networkMode?: NetworkMode }) {
  const queryClient = useQueryClient();
  const client = options?.quiet ? quietApi : api;
  type Variables = { id: string; data: UpdateProject; localCanvasData?: unknown };
  const merge = (
    updated: Parameters<typeof mergeProjectUpdate>[1],
    { id, data, localCanvasData }: Variables,
  ) => {
    queryClient.setQueryData<NonNullable<ReturnType<typeof useProject>["data"]>>(
      projectKeys.detail(id),
      (current) => mergeProjectUpdate(current, updated, data, localCanvasData),
    );
    const dataKeys = Object.keys(data);
    const canvasOnly =
      dataKeys.length > 0 &&
      dataKeys.every(
        (key) => key === "canvasData" || key === "canvasDelta" || key === "baseRevision",
      );
    queryClient.invalidateQueries({
      queryKey: projectKeys.lists(),
      ...(canvasOnly ? { refetchType: "none" } : {}),
    });
  };

  const mutation = useMutation({
    networkMode: options?.networkMode,
    mutationFn: async ({ id, data }: Variables) => {
      const response = await client.api.projects[":id"].$patch({
        param: { id },
        // Always request lightweight metadata; mergeProjectUpdate preserves cached canvasData
        // without re-downloading multi-MB snapshots on renames, delta patches, or folder moves.
        query: { response: "metadata" },
        json: data,
      });
      const json = await response.json();
      if (!json.success) {
        throw new Error(json.error?.message || "Failed to update project");
      }
      return json.data;
    },
    onSuccess: merge,
  });
  return {
    ...mutation,
    /** A fresh read can acknowledge a lost response, but only after the caller proves equality. */
    confirmUpdate: async (
      variables: Variables,
      matches: (project: { name: string; canvasData: unknown }) => boolean,
    ) => {
      const response = await quietApi.api.projects[":id"].$get(
        { param: { id: variables.id } },
        { init: { cache: "no-store" } },
      );
      const json = await response.json();
      if (!json.success) throw new Error(json.error?.message || "Failed to fetch project");
      if (!matches(json.data)) return false;
      merge(json.data, variables);
      return true;
    },
  };
}

/**
 * Hook to delete a project
 */
export function useDeleteProject() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const response = await api.api.projects[":id"].$delete({
        param: { id },
      });
      const json = await response.json();
      if (!json.success) {
        throw new Error(json.error?.message || "Failed to delete project");
      }
      return json.data;
    },
    onMutate: async (deletedId) => {
      await queryClient.cancelQueries({ queryKey: projectKeys.lists() });
      const previousLists = optimisticRemoveProjectFromProjectLists(queryClient, deletedId);
      const previousDetail = queryClient.getQueryData(projectKeys.detail(deletedId));
      queryClient.removeQueries({ queryKey: projectKeys.detail(deletedId) });
      return { previousLists, previousDetail };
    },
    onError: (_error, deletedId, context) => {
      if (!context) return;
      restoreProjectListSnapshots(queryClient, context.previousLists);
      if (context.previousDetail !== undefined) {
        queryClient.setQueryData(projectKeys.detail(deletedId), context.previousDetail);
      }
    },
    onSuccess: (_, deletedId) => {
      deleteCachedCanvasProject(deletedId);
      queryClient.removeQueries({ queryKey: projectKeys.detail(deletedId) });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: projectKeys.lists() });
    },
  });
}
