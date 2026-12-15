import type { ProjectSummary } from "@repo/shared";
import { getCanvasRoute, getNodeFlowRoute } from "./routes";

export const PROJECT_LIST_PAGE_SIZE = 20;
export const PROJECT_SEARCH_DEBOUNCE_MS = 300;
export const PROJECT_SEARCH_MAX_LENGTH = 100;

export const PROJECT_SORT_VALUES = ["updatedAt", "createdAt", "name"] as const;
export type ProjectSort = (typeof PROJECT_SORT_VALUES)[number];

export const PROJECT_SORT_ORDER_VALUES = ["asc", "desc"] as const;
export type ProjectSortOrder = (typeof PROJECT_SORT_ORDER_VALUES)[number];

export const PROJECT_VIEW_VALUES = ["grid", "list"] as const;
export type ProjectView = (typeof PROJECT_VIEW_VALUES)[number];

export const PROJECT_EDITOR_TYPE_VALUES = ["canvas", "flow"] as const;
export type ProjectEditorType = (typeof PROJECT_EDITOR_TYPE_VALUES)[number];

export interface ProjectListFilters {
  search: string;
  sort: ProjectSort;
  order: ProjectSortOrder;
  editorType?: ProjectEditorType;
  /** Omitted: every folder; null: unfiled only; UUID: that folder's direct members. */
  folderId?: string | null;
}

export interface ProjectListFiltersInput {
  search?: string;
  sort?: ProjectSort;
  order?: ProjectSortOrder;
  editorType?: ProjectEditorType;
  folderId?: string | null;
}

export interface ProjectListRequest {
  page: number;
  limit: number;
  search?: string;
  sort: ProjectSort;
  order: ProjectSortOrder;
  editorType?: ProjectEditorType;
  folderId?: string | null;
}

/** The server always returns page/limit; `total` arrived with the W1 list contract. */
export interface ProjectListPagination {
  page: number;
  limit: number;
  total?: number;
}

export interface ProjectListPage {
  projects: readonly ProjectSummary[];
  pagination: ProjectListPagination;
}

export type ProjectListStatus =
  | "loading"
  | "error"
  | "empty"
  | "search-empty"
  | "folder-empty"
  | "filter-empty"
  | "ready";

export const DEFAULT_PROJECT_LIST_FILTERS: ProjectListFilters = {
  search: "",
  sort: "updatedAt",
  order: "desc",
};

/** Trim-only normalization keeps the server search semantics (contains match, case-insensitive). */
export function normalizeProjectSearch(search: string) {
  return search.trim();
}

export function resolveProjectListFilters(input: ProjectListFiltersInput = {}): ProjectListFilters {
  return {
    search: normalizeProjectSearch(input.search ?? DEFAULT_PROJECT_LIST_FILTERS.search),
    sort: input.sort ?? DEFAULT_PROJECT_LIST_FILTERS.sort,
    order: input.order ?? DEFAULT_PROJECT_LIST_FILTERS.order,
    ...(input.editorType ? { editorType: input.editorType } : {}),
    // undefined means "all folders", null means "unfiled": the difference must survive.
    ...(input.folderId !== undefined ? { folderId: input.folderId } : {}),
  };
}

/** Request payload for POST /projects/list; an empty search is omitted, never sent as "". */
export function projectListRequest({
  page,
  limit,
  filters,
}: {
  page: number;
  limit: number;
  filters: ProjectListFilters;
}): ProjectListRequest {
  const search = normalizeProjectSearch(filters.search);
  return {
    page,
    limit,
    ...(search ? { search } : {}),
    sort: filters.sort,
    order: filters.order,
    ...(filters.editorType ? { editorType: filters.editorType } : {}),
    ...(filters.folderId !== undefined ? { folderId: filters.folderId } : {}),
  };
}

export function projectSortLabelKey(sort: ProjectSort) {
  switch (sort) {
    case "updatedAt":
      return "page.sortUpdated";
    case "createdAt":
      return "page.sortCreated";
    case "name":
      return "page.sortName";
  }
}

export function projectSortOrderLabelKey(order: ProjectSortOrder) {
  return order === "asc" ? "page.sortAscending" : "page.sortDescending";
}

export function projectEditorTypeLabelKey(editorType?: string) {
  return editorType === "flow" ? "page.typeFlow" : "page.typeCanvas";
}

/** Landing route for a project card/row: flow projects open the node canvas, everything else canvas. */
export function isFlowProject(editorType?: string) {
  return editorType === "flow";
}

export function projectRoute(project: { id: string; editorType?: string }) {
  return isFlowProject(project.editorType)
    ? getNodeFlowRoute(project.id)
    : getCanvasRoute(project.id);
}

/** Deduplicate pages by project id while keeping server order (pagination must not repeat rows). */
export function mergeProjectListPages(pages: readonly ProjectListPage[]): ProjectSummary[] {
  if (pages.at(-1)?.pagination.total === 0) return [];
  const seen = new Set<string>();
  const merged: ProjectSummary[] = [];
  for (const page of pages) {
    for (const project of page.projects) {
      if (seen.has(project.id)) continue;
      seen.add(project.id);
      merged.push(project);
    }
  }
  return merged;
}

/**
 * Pagination totals: `pagination.total` when the server sent it, otherwise infer one extra page
 * from a full last page so pre-total responses still paginate instead of silently stopping.
 */
export function projectListPagination(
  pages: readonly ProjectListPage[],
  limit = PROJECT_LIST_PAGE_SIZE,
) {
  const loaded = mergeProjectListPages(pages).length;
  const lastPage = pages.at(-1);
  const explicitTotal = lastPage?.pagination.total;
  if (typeof explicitTotal === "number" && lastPage) {
    const total = Math.max(explicitTotal, 0);
    // Page offsets count server rows, even when concurrent edits cause overlapping IDs.
    const { page, limit: pageSize } = lastPage.pagination;
    const remaining = lastPage.projects.length ? Math.max(total - page * pageSize, 0) : 0;
    return { loaded, total, remaining, hasMore: remaining > 0 };
  }
  const maybeMore = !!lastPage && lastPage.projects.length >= limit;
  return {
    loaded,
    total: loaded + (maybeMore ? limit : 0),
    remaining: maybeMore ? limit : 0,
    hasMore: maybeMore,
  };
}

/** Infinite-query pageParam for the next append; undefined means the list is complete. */
export function projectListNextPageParam(
  pages: readonly ProjectListPage[],
  limit = PROJECT_LIST_PAGE_SIZE,
): number | undefined {
  return projectListPagination(pages, limit).hasMore ? pages.length + 1 : undefined;
}

/**
 * Loading only wins before any row exists; once rows are shown the page keeps rendering them
 * (refetch/search-in-flight is handled by the toolbar, not by replacing the list).
 */
export function projectListStatus({
  isLoading,
  isError,
  projectCount,
  search,
  folderSelected = false,
  typeFilterActive = false,
}: {
  isLoading: boolean;
  isError: boolean;
  projectCount: number;
  search: string;
  /** A folderId/null filter is active (not the "all projects" view). */
  folderSelected?: boolean;
  /** A project editor-type filter (canvas/flow) is active. */
  typeFilterActive?: boolean;
}): ProjectListStatus {
  if (projectCount > 0) return "ready";
  if (isLoading) return "loading";
  if (isError) return "error";
  if (normalizeProjectSearch(search)) return "search-empty";
  if (typeFilterActive) return "filter-empty";
  return folderSelected ? "folder-empty" : "empty";
}
