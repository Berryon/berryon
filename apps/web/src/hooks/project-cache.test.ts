import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test, { mock } from "node:test";
import { runInNewContext } from "node:vm";
import type { ListProjectsResponse, ProjectSummary, UpdateProject } from "@repo/shared";
import { QueryClient } from "@tanstack/react-query";
import { transformSync } from "esbuild";
import {
  projectKeys as keysForOwner,
  mergeProjectUpdate,
  optimisticRemoveProjectFromProjectLists,
  removeProjectFromListData,
  restoreProjectListSnapshots,
} from "./project-cache";

const projectKeys = keysForOwner("user-1");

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
    pagination: { page, limit: 20, total: projects.length },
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

  const other = keysForOwner("user-2");
  const otherKey = other.list({ page: 1, limit: 20 });
  queryClient.setQueryData(otherKey, makeList([deletedProject], 1));
  const snapshots = optimisticRemoveProjectFromProjectLists(
    queryClient,
    "user-1",
    deletedProject.id,
  );
  assert.equal(queryClient.getQueryData<ListProjectsResponse>(otherKey)?.projects.length, 1);
  queryClient.setQueryData(otherKey, makeList([keptProject], 1));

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
  assert.equal(
    queryClient.getQueryData<ListProjectsResponse>(otherKey)?.projects[0]?.id,
    keptProject.id,
  );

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

test("optimistic delete prunes infinite pages and decrements the shared total once", () => {
  const [projectA, projectB] = [makeProject("project-a", "A"), makeProject("project-b", "B")];
  const infinite = {
    pages: [
      { projects: [projectA], pagination: { page: 1, limit: 20, total: 2 } },
      { projects: [projectB], pagination: { page: 2, limit: 20, total: 2 } },
    ],
    pageParams: [1, 2],
  };
  const pruned = removeProjectFromListData(infinite, projectB.id) as typeof infinite;
  assert.deepEqual(
    pruned.pages.map((page) => page.projects.map((project) => project.id)),
    [["project-a"], []],
  );
  assert.deepEqual(
    pruned.pages.map((page) => page.pagination.total),
    [1, 1],
  );
  assert.deepEqual(pruned.pageParams, [1, 2]);
  // A missing id leaves the cached shape untouched instead of rewriting pages.
  assert.equal(removeProjectFromListData(infinite, "missing"), infinite);
});

function makeDetail() {
  return {
    ...makeProject("project-save", "Canvas"),
    reviewRevision: 0,
    canvasData: { document: "initial", session: {} },
    images: [{ id: "image-existing", prompt: "preserve image history" }],
  };
}

test("compact saves merge their submitted snapshot and preserve cached image history", () => {
  const current = makeDetail();
  const canvasData = { document: "saved", session: {} };
  const updated = mergeProjectUpdate(
    current,
    { reviewRevision: 1, name: "Server name" },
    { canvasData },
  );
  assert.equal(updated?.canvasData, canvasData);
  assert.equal(updated?.images, current.images);
  assert.equal(updated?.name, "Server name");
  assert.equal(current.canvasData.document, "initial");
});

test("mutation responses do not create incomplete project details without a cached GET", () => {
  assert.equal(mergeProjectUpdate(undefined, { reviewRevision: 1 }, { canvasData: [] }), undefined);
  assert.equal(mergeProjectUpdate(undefined, { reviewRevision: 1, canvasData: [] }, {}), undefined);
});

test("two compact saves reject an older response arriving last", () => {
  const latest = mergeProjectUpdate(makeDetail(), { reviewRevision: 2 }, { canvasData: "save B" });
  assert.equal(mergeProjectUpdate(latest, { reviewRevision: 1 }, { canvasData: "save A" }), latest);
  assert.equal(latest?.canvasData, "save B");
});

test("a full rename response keeps saved canvas data when an older compact save arrives last", () => {
  const renamed = mergeProjectUpdate(
    makeDetail(),
    { reviewRevision: 2, name: "Renamed", canvasData: "save A" },
    { name: "Renamed" },
  );
  const lateSave = mergeProjectUpdate(
    renamed,
    { reviewRevision: 1, name: "Canvas" },
    { canvasData: "save A" },
  );
  assert.equal(lateSave, renamed);
  assert.equal(lateSave?.name, "Renamed");
  assert.equal(lateSave?.canvasData, "save A");
  const latestSave = mergeProjectUpdate(renamed, { reviewRevision: 3 }, { canvasData: "save C" });
  assert.equal(mergeProjectUpdate(latestSave, renamed ?? {}, { name: "Renamed" }), latestSave);
});

test("older APIs returning full project data keep their authoritative canvas snapshot", () => {
  const current = makeDetail();
  const result = mergeProjectUpdate(
    current,
    { name: "Legacy API", canvasData: "server canvas" },
    { canvasData: "submitted canvas" },
  );
  assert.equal(result?.canvasData, "server canvas");
  assert.equal(result?.images, current.images);
});

test("the update hook opts canvas saves into metadata and leaves lists stale without refetching", async () => {
  const queryClient = new QueryClient();
  const detail = makeDetail();
  const detailKey = projectKeys.detail(detail.id);
  const listKey = projectKeys.list({ page: 1, limit: 20 });
  queryClient.setQueryData(detailKey, detail);
  queryClient.setQueryData(listKey, makeList([makeProject(detail.id, detail.name)], 1));
  const other = keysForOwner("user-2");
  queryClient.setQueryData(other.detail(detail.id), { name: "Unrelated project" });
  queryClient.setQueryData(other.infiniteList(), { pages: [] });
  const invalidation = mock.method(queryClient, "invalidateQueries");
  const requests: Array<{ query: { response: string }; json: UpdateProject }> = [];
  let serverData: Record<string, unknown> = { reviewRevision: 1, name: detail.name };
  const module = { exports: {} };
  const source = readFileSync(new URL("./use-projects.ts", import.meta.url), "utf8");
  runInNewContext(transformSync(source, { loader: "ts", format: "cjs" }).code, {
    module,
    exports: module.exports,
    require(specifier: string) {
      if (specifier === "@/lib/auth-client")
        return { useSession: () => ({ data: { user: { id: "user-1" } } }) };
      if (specifier === "@tanstack/react-query") {
        return { useQueryClient: () => queryClient, useMutation: (options: unknown) => options };
      }
      if (specifier === "./project-cache") {
        return {
          projectKeys: keysForOwner,
          mergeProjectUpdate,
          optimisticRemoveProjectFromProjectLists,
          restoreProjectListSnapshots,
        };
      }
      if (specifier === "@/lib/canvas-local-cache") {
        return { deleteCachedCanvasProject: () => undefined };
      }
      if (specifier === "@/lib/api") {
        return {
          api: {
            api: {
              projects: {
                ":id": {
                  $patch: async (request: (typeof requests)[number]) => {
                    requests.push(request);
                    return { json: async () => ({ success: true, data: serverData }) };
                  },
                },
              },
            },
          },
        };
      }
      throw new Error(`Unexpected dependency: ${specifier}`);
    },
  });
  type Variables = { id: string; data: UpdateProject };
  const { useUpdateProject } = module.exports as {
    useUpdateProject: () => {
      mutationFn: (variables: Variables) => Promise<Record<string, unknown>>;
      onSuccess: (updated: Record<string, unknown>, variables: Variables) => void;
    };
  };
  const mutation = useUpdateProject();
  const save = { id: detail.id, data: { canvasData: "submitted snapshot" } };
  mutation.onSuccess(await mutation.mutationFn(save), save);
  assert.equal(requests[0].query.response, "metadata");
  assert.equal(
    queryClient.getQueryData<typeof detail>(detailKey)?.canvasData,
    "submitted snapshot",
  );
  assert.deepEqual(queryClient.getQueryData<typeof detail>(detailKey)?.images, detail.images);
  assert.equal(invalidation.mock.calls[0].arguments[0]?.refetchType, "none");
  assert.equal(queryClient.getQueryState(listKey)?.isInvalidated, true);

  serverData = { reviewRevision: 2, name: "Renamed" };
  const rename = { id: detail.id, data: { name: "Renamed" } };
  mutation.onSuccess(await mutation.mutationFn(rename), rename);
  assert.equal(requests[1].query.response, "metadata");
  assert.equal(
    queryClient.getQueryData<typeof detail>(detailKey)?.canvasData,
    "submitted snapshot",
  );
  assert.equal(invalidation.mock.calls[1].arguments[0]?.refetchType, undefined);
  assert.equal(queryClient.getQueryData<typeof detail>(detailKey)?.name, "Renamed");

  serverData = {
    reviewRevision: 3,
    name: "Renamed",
    thumbnail: "https://fixture.invalid/preview.png",
  };
  const preview = {
    id: detail.id,
    data: { canvasData: "snapshot with preview", thumbnail: "https://fixture.invalid/preview.png" },
  };
  mutation.onSuccess(await mutation.mutationFn(preview), preview);
  assert.equal(requests[2].query.response, "metadata");
  assert.equal(invalidation.mock.calls[2].arguments[0]?.refetchType, undefined);

  serverData = { reviewRevision: 4 };
  const deltaSave = {
    id: detail.id,
    data: { canvasDelta: { baseRevision: 3, updated: { "shape:1": { x: 1 } } } },
    localCanvasData: "local delta snapshot",
  } as Variables & { localCanvasData: unknown };
  mutation.onSuccess(await mutation.mutationFn(deltaSave), deltaSave);
  assert.equal(requests[3].query.response, "metadata");
  assert.equal(
    queryClient.getQueryData<typeof detail>(detailKey)?.canvasData,
    "local delta snapshot",
  );
  assert.equal(invalidation.mock.calls[3].arguments[0]?.refetchType, "none");
  assert.deepEqual(queryClient.getQueryData(other.detail(detail.id)), {
    name: "Unrelated project",
  });
  assert.equal(queryClient.getQueryState(other.infiniteList())?.isInvalidated, false);
  invalidation.mock.restore();
  queryClient.clear();
});

test("quiet flow writes use the requested network mode and exact fresh confirmation merges the detail cache", async () => {
  const queryClient = new QueryClient();
  const detail = makeDetail();
  queryClient.setQueryData(projectKeys.detail(detail.id), detail);
  let normalWrites = 0;
  let quietWrites = 0;
  const reads: unknown[] = [];
  let remote = {
    ...detail,
    name: "Confirmed",
    reviewRevision: 2,
    canvasData: { document: "committed", session: {} },
  };
  let offline = false;
  const module = { exports: {} };
  const source = readFileSync(new URL("./use-projects.ts", import.meta.url), "utf8");
  const response = () => ({ json: async () => ({ success: true, data: remote }) });
  runInNewContext(transformSync(source, { loader: "ts", format: "cjs" }).code, {
    module,
    exports: module.exports,
    require(specifier: string) {
      if (specifier === "@/lib/auth-client")
        return { useSession: () => ({ data: { user: { id: "user-1" } } }) };
      if (specifier === "@tanstack/react-query")
        return { useQueryClient: () => queryClient, useMutation: (options: unknown) => options };
      if (specifier === "./project-cache")
        return {
          projectKeys: keysForOwner,
          mergeProjectUpdate,
          optimisticRemoveProjectFromProjectLists,
          restoreProjectListSnapshots,
        };
      if (specifier === "@/lib/canvas-local-cache")
        return { deleteCachedCanvasProject: () => undefined };
      if (specifier === "@/lib/api")
        return {
          api: {
            api: {
              projects: {
                ":id": {
                  $patch: async () => {
                    normalWrites++;
                    return response();
                  },
                },
              },
            },
          },
          quietApi: {
            api: {
              projects: {
                ":id": {
                  $patch: async () => {
                    quietWrites++;
                    return response();
                  },
                  $get: async (...args: unknown[]) => {
                    reads.push(args);
                    if (offline) throw new Error("offline");
                    return response();
                  },
                },
              },
            },
          },
        };
      throw new Error(`Unexpected dependency: ${specifier}`);
    },
  });
  type Variables = { id: string; data: UpdateProject };
  const { useUpdateProject } = module.exports as {
    useUpdateProject: (options?: { quiet?: boolean; networkMode?: string }) => {
      networkMode?: string;
      mutationFn: (variables: Variables) => Promise<unknown>;
      confirmUpdate: (
        variables: Variables,
        matches: (value: typeof remote) => boolean,
      ) => Promise<boolean>;
    };
  };
  const variables = { id: detail.id, data: { name: remote.name, canvasData: remote.canvasData } };
  await useUpdateProject().mutationFn(variables);
  const flow = useUpdateProject({ quiet: true, networkMode: "always" });
  assert.equal(flow.networkMode, "always");
  await flow.mutationFn(variables);
  assert.equal(normalWrites, 1);
  assert.equal(quietWrites, 1);
  assert.equal(await flow.confirmUpdate(variables, () => false), false);
  assert.equal(queryClient.getQueryData(projectKeys.detail(detail.id)), detail);
  assert.equal(await flow.confirmUpdate(variables, (value) => value.name === "Confirmed"), true);
  const confirmed = queryClient.getQueryData<typeof remote>(projectKeys.detail(detail.id));
  assert.equal(confirmed?.name, "Confirmed");
  assert.equal(confirmed?.reviewRevision, 2);
  assert.deepEqual(confirmed?.canvasData, remote.canvasData);
  assert.deepEqual(confirmed?.images, detail.images);
  assert.deepEqual(JSON.parse(JSON.stringify(reads[0])), [
    { param: { id: detail.id } },
    { init: { cache: "no-store" } },
  ]);
  remote = { ...remote, reviewRevision: 1 };
  await flow.confirmUpdate(variables, () => true);
  assert.equal(
    queryClient.getQueryData(projectKeys.detail(detail.id)),
    confirmed,
    "existing merge guards newer cache entries",
  );
  offline = true;
  await assert.rejects(
    flow.confirmUpdate(variables, () => true),
    /offline/,
  );
  assert.equal(queryClient.getQueryData(projectKeys.detail(detail.id)), confirmed);
  queryClient.clear();
});

test("project list cache keys keep all, unfiled, and a specific folder distinct", () => {
  const keys = [
    projectKeys.infiniteList({ sort: "updatedAt", order: "desc" }),
    projectKeys.infiniteList({ sort: "updatedAt", order: "desc", folderId: null }),
    projectKeys.infiniteList({ sort: "updatedAt", order: "desc", folderId: "folder-1" }),
    projectKeys.list({ page: 1, limit: 20 }),
    projectKeys.list({ page: 1, limit: 20, folderId: null }),
    projectKeys.list({ page: 1, limit: 20, folderId: "folder-1" }),
  ];
  assert.equal(new Set(keys.map((key) => JSON.stringify(key))).size, keys.length);
});
