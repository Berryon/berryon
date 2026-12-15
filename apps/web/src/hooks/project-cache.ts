import type { UpdateProject } from "@repo/shared";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import type { ProjectEditorType, ProjectSort, ProjectSortOrder } from "../lib/project-list-view";

export type {
  ProjectEditorType,
  ProjectListFilters,
  ProjectListPage,
  ProjectSort,
  ProjectSortOrder,
} from "../lib/project-list-view";
export {
  PROJECT_LIST_PAGE_SIZE,
  projectListNextPageParam,
  projectListRequest,
  resolveProjectListFilters,
} from "../lib/project-list-view";

export interface ProjectListKeyParams {
  page?: number;
  limit?: number;
  search?: string;
  sort?: ProjectSort;
  order?: ProjectSortOrder;
  editorType?: ProjectEditorType;
  /** Omitted: all folders; null: unfiled only; UUID: that folder. */
  folderId?: string | null;
}

/**
 * Query-key params are normalized so equivalent filters share one cache entry (empty search is
 * omitted, key order is stable). Pagination/filter changes therefore never reuse stale rows.
 */
function normalizeProjectListKeyParams(params: ProjectListKeyParams) {
  const normalized: Record<string, string | number> = {};
  if (params.page !== undefined) normalized.page = params.page;
  if (params.limit !== undefined) normalized.limit = params.limit;
  const search = params.search?.trim();
  if (search) normalized.search = search;
  if (params.sort) normalized.sort = params.sort;
  if (params.order) normalized.order = params.order;
  if (params.editorType) normalized.editorType = params.editorType;
  // null must stay distinct from "omitted": unfiled-only is a real filter, not "all folders".
  if (params.folderId !== undefined) normalized.folderId = params.folderId ?? "unfiled";
  return normalized;
}

/** Scope the prefix too: invalidation and optimistic rollback must never touch another owner. */
export function projectKeys(ownerId: string | undefined) {
  const all = ["projects", ownerId ?? null] as const;
  const lists = () => [...all, "list"] as const;
  return {
    all,
    lists,
    list: (params: ProjectListKeyParams = {}) =>
      [...lists(), normalizeProjectListKeyParams(params)] as const,
    infiniteList: (params: ProjectListKeyParams = {}) =>
      [...lists(), "infinite", normalizeProjectListKeyParams(params)] as const,
    detail: (id: string) => [...all, "detail", id] as const,
  };
}

export type ProjectListSnapshot = Array<[QueryKey, unknown]>;

type ProjectUpdateResult = {
  reviewRevision?: number;
  canvasData?: unknown;
  [key: string]: unknown;
};

export function mergeProjectUpdate<T extends ProjectUpdateResult>(
  current: T | undefined,
  updated: ProjectUpdateResult,
  submitted: UpdateProject,
  localCanvasData?: unknown,
) {
  if (!current) return undefined;
  if (
    current.reviewRevision !== undefined &&
    updated.reviewRevision !== undefined &&
    updated.reviewRevision < current.reviewRevision
  ) {
    return current;
  }
  const nextCanvasData =
    !Object.hasOwn(updated, "canvasData") && Object.hasOwn(submitted, "canvasData")
      ? submitted.canvasData
      : !Object.hasOwn(updated, "canvasData") && localCanvasData !== undefined
        ? localCanvasData
        : undefined;
  return {
    ...current,
    ...updated,
    ...(nextCanvasData !== undefined ? { canvasData: nextCanvasData } : {}),
  };
}

interface ProjectPageLike {
  projects?: unknown;
  pagination?: { total?: unknown; [key: string]: unknown };
}

function removeProjectFromPageData(page: unknown, deletedProjectId: string): unknown {
  if (!page || typeof page !== "object") return page;
  const candidate = page as ProjectPageLike;
  if (!Array.isArray(candidate.projects)) return page;
  const projects = candidate.projects.filter((project) => {
    const record = project as { id?: unknown } | null;
    return record?.id !== deletedProjectId;
  });
  if (projects.length === candidate.projects.length) return page;
  const pagination = candidate.pagination;
  if (!pagination || typeof pagination !== "object") return { ...page, projects };
  // Keep the server-owned total in sync with an optimistic removal (infinite pages repeat it).
  const total =
    typeof pagination.total === "number" ? Math.max(pagination.total - 1, 0) : pagination.total;
  return { ...page, projects, pagination: { ...pagination, total } };
}

function pageContainsProject(page: unknown, deletedProjectId: string) {
  if (!page || typeof page !== "object") return false;
  const projects = (page as ProjectPageLike).projects;
  return (
    Array.isArray(projects) &&
    projects.some((project) => (project as { id?: unknown } | null)?.id === deletedProjectId)
  );
}

function decrementPageTotal(page: unknown): unknown {
  if (!page || typeof page !== "object") return page;
  const pagination = (page as ProjectPageLike).pagination;
  if (!pagination || typeof pagination.total !== "number") return page;
  return { ...page, pagination: { ...pagination, total: Math.max(pagination.total - 1, 0) } };
}

/**
 * Handles both the legacy single-page shape and the infinite `{pages,pageParams}` shape.
 * Infinite pages repeat one global total, so every page's total drops once even though the row
 * itself lives on one page; otherwise load-more would keep offering a stale count.
 */
export function removeProjectFromListData(data: unknown, deletedProjectId: string): unknown {
  if (!data || typeof data !== "object") return data;
  const pages = (data as { pages?: unknown }).pages;
  if (Array.isArray(pages)) {
    if (!pages.some((page) => pageContainsProject(page, deletedProjectId))) return data;
    return {
      ...data,
      pages: pages.map((page) =>
        pageContainsProject(page, deletedProjectId)
          ? removeProjectFromPageData(page, deletedProjectId)
          : decrementPageTotal(page),
      ),
    };
  }
  return removeProjectFromPageData(data, deletedProjectId);
}

export function optimisticRemoveProjectFromProjectLists(
  queryClient: QueryClient,
  ownerId: string | undefined,
  deletedProjectId: string,
): ProjectListSnapshot {
  const snapshots = queryClient.getQueriesData({ queryKey: projectKeys(ownerId).lists() });

  for (const [queryKey] of snapshots) {
    queryClient.setQueryData(queryKey, (current) =>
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
