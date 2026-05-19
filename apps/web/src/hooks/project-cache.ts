import type { ListProjectsResponse } from "@repo/shared";
import type { QueryClient, QueryKey } from "@tanstack/react-query";

export const projectKeys = {
  all: ["projects"] as const,
  lists: () => [...projectKeys.all, "list"] as const,
  list: (params: { page?: number; limit?: number }) => [...projectKeys.lists(), params] as const,
  details: () => [...projectKeys.all, "detail"] as const,
  detail: (id: string) => [...projectKeys.details(), id] as const,
};

export type ProjectListSnapshot = Array<[QueryKey, ListProjectsResponse | undefined]>;

function removeProjectFromListData(
  data: ListProjectsResponse | undefined,
  deletedProjectId: string,
): ListProjectsResponse | undefined {
  if (!data) return data;

  return {
    ...data,
    projects: data.projects.filter((project) => project.id !== deletedProjectId),
  };
}

export function optimisticRemoveProjectFromProjectLists(
  queryClient: QueryClient,
  deletedProjectId: string,
): ProjectListSnapshot {
  const snapshots = queryClient.getQueriesData<ListProjectsResponse>({
    queryKey: projectKeys.lists(),
  });

  for (const [queryKey] of snapshots) {
    queryClient.setQueryData<ListProjectsResponse | undefined>(queryKey, (current) =>
      removeProjectFromListData(current, deletedProjectId),
    );
  }

  return snapshots;
}

export function restoreProjectListSnapshots(
  queryClient: QueryClient,
  snapshots: ProjectListSnapshot,
) {
  for (const [queryKey, data] of snapshots) {
    queryClient.setQueryData(queryKey, data);
  }
}
