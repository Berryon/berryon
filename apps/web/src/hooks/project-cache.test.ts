import assert from "node:assert/strict";
import test from "node:test";
import type { ListProjectsResponse, ProjectSummary } from "@repo/shared";
import { QueryClient } from "@tanstack/react-query";
import {
  optimisticRemoveProjectFromProjectLists,
  projectKeys,
  restoreProjectListSnapshots,
} from "./project-cache";

function makeProject(id: string, name: string): ProjectSummary {
  return {
    id,
    userId: "user-1",
    name,
    description: null,
    thumbnail: null,
    isPublic: false,
    createdAt: "2026-05-19T00:00:00.000Z",
    updatedAt: "2026-05-19T00:00:00.000Z",
    images: [],
  };
}

function makeList(projects: ProjectSummary[], page: number): ListProjectsResponse {
  return {
    projects,
    pagination: { page, limit: 20 },
  };
}

test("optimistic project delete removes the project from every cached list and can roll back", () => {
  const queryClient = new QueryClient();
  const deletedProject = makeProject("project-delete", "Delete me");
  const keptProject = makeProject("project-keep", "Keep me");

  queryClient.setQueryData(
    projectKeys.list({ page: 1, limit: 20 }),
    makeList([deletedProject, keptProject], 1),
  );
  queryClient.setQueryData(projectKeys.list({ page: 2, limit: 20 }), makeList([deletedProject], 2));

  const snapshots = optimisticRemoveProjectFromProjectLists(queryClient, deletedProject.id);

  assert.deepEqual(
    queryClient
      .getQueryData<ListProjectsResponse>(projectKeys.list({ page: 1, limit: 20 }))
      ?.projects.map((project) => project.id),
    [keptProject.id],
  );
  assert.deepEqual(
    queryClient
      .getQueryData<ListProjectsResponse>(projectKeys.list({ page: 2, limit: 20 }))
      ?.projects.map((project) => project.id),
    [],
  );

  restoreProjectListSnapshots(queryClient, snapshots);

  assert.deepEqual(
    queryClient
      .getQueryData<ListProjectsResponse>(projectKeys.list({ page: 1, limit: 20 }))
      ?.projects.map((project) => project.id),
    [deletedProject.id, keptProject.id],
  );
  assert.deepEqual(
    queryClient
      .getQueryData<ListProjectsResponse>(projectKeys.list({ page: 2, limit: 20 }))
      ?.projects.map((project) => project.id),
    [deletedProject.id],
  );
});
