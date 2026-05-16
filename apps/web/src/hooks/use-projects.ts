import { api } from "@/lib/api";
import type { ApiResponse, CreateProject, ListProjectsResponse, UpdateProject } from "@repo/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export const projectKeys = {
  all: ["projects"] as const,
  lists: () => [...projectKeys.all, "list"] as const,
  list: (params: { page?: number; limit?: number }) => [...projectKeys.lists(), params] as const,
  details: () => [...projectKeys.all, "detail"] as const,
  detail: (id: string) => [...projectKeys.details(), id] as const,
};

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
        json: data,
      });
      const json = await response.json();
      if (!json.success) {
        throw new Error(json.error?.message || "Failed to update project");
      }
      return json.data;
    },
    onSuccess: (updatedProject, { id }) => {
      queryClient.setQueryData(projectKeys.detail(id), updatedProject);
      queryClient.invalidateQueries({ queryKey: projectKeys.lists() });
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
    onSuccess: (_, deletedId) => {
      queryClient.removeQueries({ queryKey: projectKeys.detail(deletedId) });
      queryClient.invalidateQueries({ queryKey: projectKeys.lists() });
    },
  });
}
