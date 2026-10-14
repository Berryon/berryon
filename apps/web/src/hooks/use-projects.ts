import type { ApiResponse, CreateProject, ListProjectsResponse, UpdateProject } from "@repo/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import {
  mergeProjectUpdate,
  optimisticRemoveProjectFromProjectLists,
  projectKeys,
  restoreProjectListSnapshots,
} from "./project-cache";

export { projectKeys };

/**
 * Hook to fetch paginated project list
 */
export function useProjects(page = 1, limit = 20, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: projectKeys.list({ page, limit }),
    queryFn: async () => {
      const response = await api.api.projects.list.$post({
        json: { page, limit },
      });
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
 * Hook to fetch single project details
 */
export function useProject(id: string) {
  return useQuery({
    queryKey: projectKeys.detail(id),
    queryFn: async () => {
      const response = await api.api.projects[":id"].$get({
        param: { id },
      });
      const json = await response.json();
      if (!json.success) {
        throw new Error(json.error?.message || "Failed to fetch project");
      }
      return json.data;
    },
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
export function useUpdateProject() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: UpdateProject }) => {
      const response = await api.api.projects[":id"].$patch({
        param: { id },
        query: { response: Object.hasOwn(data, "canvasData") ? "metadata" : "full" },
        json: data,
      });
      const json = await response.json();
      if (!json.success) {
        throw new Error(json.error?.message || "Failed to update project");
      }
      return json.data;
    },
    onSuccess: (updatedProject, { id, data }) => {
      queryClient.setQueryData<NonNullable<ReturnType<typeof useProject>["data"]>>(
        projectKeys.detail(id),
        (current) => mergeProjectUpdate(current, updatedProject, data),
      );
      const canvasOnly = Object.keys(data).length === 1 && Object.hasOwn(data, "canvasData");
      queryClient.invalidateQueries({
        queryKey: projectKeys.lists(),
        ...(canvasOnly ? { refetchType: "none" } : {}),
      });
    },
  });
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
      queryClient.removeQueries({ queryKey: projectKeys.detail(deletedId) });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: projectKeys.lists() });
    },
  });
}
