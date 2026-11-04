import assert from "node:assert/strict";
import test from "node:test";
import type { ProjectSummary } from "@repo/shared";
import {
  DEFAULT_PROJECT_LIST_FILTERS,
  mergeProjectListPages,
  normalizeProjectSearch,
  PROJECT_LIST_PAGE_SIZE,
  type ProjectListPage,
  projectEditorTypeLabelKey,
  projectListNextPageParam,
  projectListPagination,
  projectListRequest,
  projectListStatus,
  projectRoute,
  projectSortLabelKey,
  projectSortOrderLabelKey,
  resolveProjectListFilters,
} from "./project-list-view";

function makeProject(id: string, name = id): ProjectSummary {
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

function makePage(ids: string[], options: { page?: number; total?: number } = {}): ProjectListPage {
  return {
    projects: ids.map((id) => makeProject(id)),
    pagination: {
      page: options.page ?? 1,
      limit: PROJECT_LIST_PAGE_SIZE,
      ...(options.total !== undefined && { total: options.total }),
    },
  };
}

test("filters default to last-updated descending and trim the search term", () => {
  assert.deepEqual(resolveProjectListFilters(), DEFAULT_PROJECT_LIST_FILTERS);
  assert.deepEqual(
    resolveProjectListFilters({
      search: "  lipstick  ",
      sort: "name",
      order: "asc",
      editorType: "flow",
    }),
    { search: "lipstick", sort: "name", order: "asc", editorType: "flow" },
  );
  assert.equal(normalizeProjectSearch("  a  b  "), "a  b");
  assert.equal(normalizeProjectSearch("   "), "");
});

test("the list request omits an empty search but always sends sort and order", () => {
  const filters = resolveProjectListFilters({ search: "  poster  ", sort: "createdAt" });
  assert.deepEqual(projectListRequest({ page: 2, limit: 20, filters }), {
    page: 2,
    limit: 20,
    search: "poster",
    sort: "createdAt",
    order: "desc",
  });
  assert.deepEqual(
    projectListRequest({ page: 1, limit: 12, filters: resolveProjectListFilters() }),
    { page: 1, limit: 12, sort: "updatedAt", order: "desc" },
  );
  assert.deepEqual(
    projectListRequest({
      page: 1,
      limit: 20,
      filters: resolveProjectListFilters({ editorType: "canvas" }),
    }),
    { page: 1, limit: 20, sort: "updatedAt", order: "desc", editorType: "canvas" },
  );
});

test("sort, order, and editor type map to the prepared page labels", () => {
  assert.deepEqual(
    ["updatedAt", "createdAt", "name"].map((sort) => projectSortLabelKey(sort as never)),
    ["page.sortUpdated", "page.sortCreated", "page.sortName"],
  );
  assert.deepEqual(
    ["asc", "desc"].map((order) => projectSortOrderLabelKey(order as never)),
    ["page.sortAscending", "page.sortDescending"],
  );
  assert.equal(projectEditorTypeLabelKey("flow"), "page.typeFlow");
  assert.equal(projectEditorTypeLabelKey("canvas"), "page.typeCanvas");
  assert.equal(projectEditorTypeLabelKey(undefined), "page.typeCanvas");
});

test("flow projects open the node canvas and other projects open the canvas route", () => {
  assert.equal(projectRoute({ id: "flow-1", editorType: "flow" }), "/flows/flow-1");
  assert.equal(projectRoute({ id: "canvas-1", editorType: "canvas" }), "/canvas/canvas-1");
  assert.equal(projectRoute({ id: "legacy-1" }), "/canvas/legacy-1");
});

test("page merging keeps server order and drops ids repeated across pages", () => {
  const merged = mergeProjectListPages([
    makePage(["a", "b"], { total: 4 }),
    makePage(["b", "c"], { page: 2, total: 4 }),
    makePage(["c", "d"], { page: 3, total: 4 }),
  ]);
  assert.deepEqual(
    merged.map((project) => project.id),
    ["a", "b", "c", "d"],
  );
});

test("pagination uses the server total and reports the remaining count", () => {
  const pages = [makePage(["a", "b"], { total: 5 }), makePage(["c"], { page: 2, total: 5 })];
  assert.deepEqual(projectListPagination(pages), {
    loaded: 3,
    total: 5,
    remaining: 2,
    hasMore: true,
  });
  assert.deepEqual(projectListPagination([makePage(["a"], { total: 1 })]), {
    loaded: 1,
    total: 1,
    remaining: 0,
    hasMore: false,
  });
  assert.deepEqual(projectListPagination([], 20), {
    loaded: 0,
    total: 0,
    remaining: 0,
    hasMore: false,
  });
});

test("pagination clamps stale totals that are smaller than the loaded rows", () => {
  const pages = [makePage(["a", "b", "c"], { total: 2 })];
  assert.deepEqual(projectListPagination(pages), {
    loaded: 3,
    total: 2,
    remaining: 0,
    hasMore: false,
  });
});

test("responses without a total fall back to a full-last-page heuristic", () => {
  const shortPage = [makePage(["a", "b"])];
  assert.deepEqual(projectListPagination(shortPage, 20), {
    loaded: 2,
    total: 2,
    remaining: 0,
    hasMore: false,
  });
  const fullPage = [makePage(Array.from({ length: 20 }, (_, index) => `p${index}`))];
  assert.deepEqual(projectListPagination(fullPage, 20), {
    loaded: 20,
    total: 40,
    remaining: 20,
    hasMore: true,
  });
});

test("the next page parameter advances by page count and stops at the total", () => {
  assert.equal(projectListNextPageParam([makePage(["a"], { total: 3 })]), 2);
  assert.equal(
    projectListNextPageParam([
      makePage(["a"], { total: 2 }),
      makePage(["b"], { page: 2, total: 2 }),
    ]),
    undefined,
  );
  assert.equal(projectListNextPageParam([], 20), undefined);
});

test("status labels loading, errors, empty folders, and empty search separately", () => {
  const base = { isLoading: false, isError: false, projectCount: 0, search: "" };
  assert.equal(projectListStatus({ ...base, isLoading: true }), "loading");
  assert.equal(projectListStatus({ ...base, isError: true }), "error");
  assert.equal(projectListStatus(base), "empty");
  assert.equal(projectListStatus({ ...base, typeFilterActive: true }), "filter-empty");
  assert.equal(
    projectListStatus({ ...base, typeFilterActive: true, folderSelected: true }),
    "filter-empty",
  );
  assert.equal(projectListStatus({ ...base, typeFilterActive: true, search: "x" }), "search-empty");
  assert.equal(projectListStatus({ ...base, search: "  " }), "empty");
  assert.equal(projectListStatus({ ...base, search: " poster " }), "search-empty");
  // Rows win over in-flight refetches and stale errors.
  assert.equal(projectListStatus({ ...base, projectCount: 2, isLoading: true }), "ready");
  assert.equal(projectListStatus({ ...base, projectCount: 2, isError: true }), "ready");
});

test("folder filters keep omitted, unfiled null, and a folder uuid distinct", () => {
  const base = { page: 1, limit: 20, sort: "updatedAt" as const, order: "desc" as const };
  assert.deepEqual(
    projectListRequest({ page: 1, limit: 20, filters: resolveProjectListFilters() }),
    base,
  );
  assert.deepEqual(
    projectListRequest({
      page: 1,
      limit: 20,
      filters: resolveProjectListFilters({ folderId: null }),
    }),
    { ...base, folderId: null },
  );
  assert.deepEqual(
    projectListRequest({
      page: 1,
      limit: 20,
      filters: resolveProjectListFilters({ folderId: "folder-1" }),
    }),
    { ...base, folderId: "folder-1" },
  );
  assert.deepEqual(resolveProjectListFilters({ folderId: null, search: " poster " }), {
    search: "poster",
    sort: "updatedAt",
    order: "desc",
    folderId: null,
  });
  assert.equal(Object.hasOwn(resolveProjectListFilters(), "folderId"), false);
});

test("a selected folder has its own empty state without hiding search misses", () => {
  const base = { isLoading: false, isError: false, projectCount: 0, search: "" };
  assert.equal(projectListStatus({ ...base, folderSelected: true }), "folder-empty");
  assert.equal(projectListStatus(base), "empty");
  assert.equal(
    projectListStatus({ ...base, folderSelected: true, search: " missing " }),
    "search-empty",
  );
  assert.equal(projectListStatus({ ...base, folderSelected: true, projectCount: 1 }), "ready");
});
