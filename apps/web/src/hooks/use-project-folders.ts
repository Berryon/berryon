import type { ApiResponse, ProjectFolder } from "@repo/shared";
import type { QueryClient } from "@tanstack/react-query";
import { useQuery } from "@tanstack/react-query";
import { quietApi } from "@/lib/api";
import { projectFolderFromResponse, projectFoldersFromResponse } from "@/lib/project-folder-tree";

export const projectFolderKeys = {
  all: ["project-folders"] as const,
  list: () => [...projectFolderKeys.all, "list"] as const,
};

export interface ProjectFolderDeleteResult {
  deletedFolderCount: number;
  movedProjectCount: number;
}

async function loadProjectFolders(signal: AbortSignal): Promise<ProjectFolder[]> {
  const response = await quietApi.api["project-folders"].list.$post(undefined, {
    init: { signal },
  });
  const json = (await response.json()) as ApiResponse<ProjectFolder[]>;
  if (!json.success) {
    throw new Error(json.error?.message || "Failed to load project folders");
  }
  return projectFoldersFromResponse(json.data);
}

export async function createProjectFolder(input: {
  name: string;
  parentId: string | null;
}): Promise<ProjectFolder> {
  const response = await quietApi.api["project-folders"].create.$post({
    json: { name: input.name, parentId: input.parentId },
  });
  const json = (await response.json()) as ApiResponse<ProjectFolder>;
  if (!json.success) {
    throw new Error(json.error?.message || "Failed to create project folder");
  }
  const folder = projectFolderFromResponse(json.data);
  if (!folder) throw new Error("The created folder response was not usable");
  return folder;
}

export async function updateProjectFolder(input: {
  id: string;
  name?: string;
  parentId?: string | null;
}): Promise<ProjectFolder> {
  const response = await quietApi.api["project-folders"].update.$post({ json: input });
  const json = (await response.json()) as ApiResponse<ProjectFolder>;
  if (!json.success) {
    throw new Error(json.error?.message || "Failed to update project folder");
  }
  const folder = projectFolderFromResponse(json.data);
  if (!folder) throw new Error("The updated folder response was not usable");
  return folder;
}

export async function deleteProjectFolder(id: string): Promise<ProjectFolderDeleteResult> {
  const response = await quietApi.api["project-folders"].delete.$post({ json: { id } });
  const json = (await response.json()) as ApiResponse<Partial<ProjectFolderDeleteResult>>;
  if (!json.success) {
    throw new Error(json.error?.message || "Failed to delete project folder");
  }
  return {
    deletedFolderCount: Number(json.data?.deletedFolderCount ?? 0),
    movedProjectCount: Number(json.data?.movedProjectCount ?? 0),
  };
}

export function invalidateProjectFolders(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ queryKey: projectFolderKeys.all });
}

/**
 * Owner project folders (flat list from the API). Frozen export used by the move dialog as well:
 * callers get plain data plus loading/error, and `refetch` keeps the classic `() => void` shape.
 */
export function useProjectFolders(options?: { enabled?: boolean }): {
  folders: ProjectFolder[];
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
} {
  const query = useQuery({
    queryKey: projectFolderKeys.list(),
    queryFn: ({ signal }) => loadProjectFolders(signal),
    enabled: options?.enabled ?? true,
    retry: false,
  });
  return {
    folders: query.data ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: () => {
      void query.refetch();
    },
  };
}
