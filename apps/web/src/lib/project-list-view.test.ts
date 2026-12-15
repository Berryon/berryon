import assert from "node:assert/strict";
import test from "node:test";
import type { ProjectSummary } from "@repo/shared";
import { projectKeys } from "../hooks/project-cache";
import {
  mergeProjectListPages,
  type ProjectListPage,
  projectListNextPageParam,
  projectListPagination,
  projectListRequest,
  projectRoute,
  resolveProjectListFilters,
} from "./project-list-view";

test("project links use the right editor, including designs saved before editorType", () => {
  assert.equal(projectRoute({ id: "poster" }), "/canvas/poster");
  assert.equal(projectRoute({ id: "poster", editorType: "canvas" }), "/canvas/poster");
  assert.equal(projectRoute({ id: "trailer", editorType: "flow" }), "/flows/trailer");
});

test("editor and design search filters survive pagination and isolate the list caches", () => {
  const design = resolveProjectListFilters({
    editorType: "canvas",
    search: "  poster  ",
    folderId: null,
  });
  const video = resolveProjectListFilters({ editorType: "flow" });
  for (const page of [1, 2]) {
    assert.deepEqual(projectListRequest({ page, limit: 20, filters: design }), {
      page,
      limit: 20,
      search: "poster",
      editorType: "canvas",
      folderId: null,
      sort: "updatedAt",
      order: "desc",
    });
    assert.deepEqual(projectListRequest({ page, limit: 20, filters: video }), {
      page,
      limit: 20,
      editorType: "flow",
      sort: "updatedAt",
      order: "desc",
    });
  }
  assert.notDeepEqual(
    projectKeys("owner").infiniteList(video),
    projectKeys("owner").infiniteList({ ...video, editorType: "canvas" }),
  );
});

function row(id: string): ProjectSummary {
  return {
    id,
    name: id,
    userId: "owner",
    editorType: "flow",
    isPublic: false,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    description: null,
    thumbnail: null,
    images: [],
  };
}

test("load more keeps server order, deduplicates overlapping pages and stops at the total", () => {
  const pages: ProjectListPage[] = [
    { projects: [row("a"), row("b")], pagination: { page: 1, limit: 2, total: 3 } },
  ];
  assert.equal(projectListNextPageParam(pages, 2), 2);
  assert.equal(projectListPagination(pages, 2).remaining, 1);
  pages.push({ projects: [row("b"), row("c")], pagination: { page: 2, limit: 2, total: 3 } });
  assert.deepEqual(
    mergeProjectListPages(pages).map((project) => project.id),
    ["a", "b", "c"],
  );
  assert.equal(projectListNextPageParam(pages, 2), undefined);
  assert.equal(projectListPagination(pages, 2).remaining, 0);
});

test("load more uses the latest total and stops even if an empty page reports more", () => {
  const pages: ProjectListPage[] = [
    {
      projects: Array.from({ length: 20 }, (_, i) => row(String(i))),
      pagination: { page: 1, limit: 20, total: 23 },
    },
    { projects: [row("20"), row("21")], pagination: { page: 2, limit: 20, total: 22 } },
  ];
  assert.deepEqual(projectListPagination(pages), {
    loaded: 22,
    total: 22,
    remaining: 0,
    hasMore: false,
  });
  assert.equal(projectListNextPageParam(pages), undefined);
  pages.push({ projects: [], pagination: { page: 3, limit: 20, total: 100 } });
  assert.equal(projectListPagination(pages).remaining, 0);
  assert.equal(projectListNextPageParam(pages), undefined);
  pages.push({ projects: [], pagination: { page: 4, limit: 20, total: 0 } });
  assert.deepEqual(mergeProjectListPages(pages), []);
  assert.deepEqual(projectListPagination(pages), {
    loaded: 0,
    total: 0,
    remaining: 0,
    hasMore: false,
  });
});

test("overlapping pages respect server offsets and a growing total, including legacy lists", () => {
  const pages: ProjectListPage[] = [
    { projects: [row("a"), row("b")], pagination: { page: 1, limit: 2, total: 3 } },
    { projects: [row("b"), row("c")], pagination: { page: 2, limit: 2, total: 5 } },
  ];
  assert.equal(projectListNextPageParam(pages, 2), 3);
  assert.equal(projectListPagination(pages, 2).remaining, 1);
  pages.push({ projects: [row("d")], pagination: { page: 3, limit: 2, total: 5 } });
  assert.equal(projectListNextPageParam(pages, 2), undefined);
  const legacy = pages.map(({ projects, pagination: { page, limit } }) => ({
    projects,
    pagination: { page, limit },
  }));
  assert.equal(projectListNextPageParam(legacy.slice(0, 2), 2), 3);
  assert.equal(projectListNextPageParam(legacy, 2), undefined);
});
