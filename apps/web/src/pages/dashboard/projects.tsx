import {
  CaretDownIcon,
  FolderPlus,
  FolderSimpleIcon,
  FunnelSimple,
  MagnifyingGlass,
} from "@phosphor-icons/react";
import type { ProjectFolder } from "@repo/shared";
import { useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { useEffect, useReducer, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppContentShell } from "@/components/layout/app-content-shell";
import { CreateProjectActions } from "@/components/projects/create-project-actions";
import { ProjectFolderDialogs } from "@/components/projects/project-folder-dialogs";
import {
  ProjectFolderTree,
  type ProjectFolderTreeAction,
} from "@/components/projects/project-folder-tree";
import { ProjectGrid } from "@/components/projects/project-grid";
import { ProjectList } from "@/components/projects/project-list";
import { ProjectToolbar } from "@/components/projects/project-toolbar";
import { SharedProjects } from "@/components/review/shared-projects";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  createProjectFolder,
  deleteProjectFolder,
  invalidateProjectFolders,
  updateProjectFolder,
  useProjectFolders,
} from "@/hooks/use-project-folders";
import { projectKeys, useInfiniteProjects } from "@/hooks/use-projects";
import { formatCount } from "@/i18n/format";
import {
  createProjectFolderDialogController,
  projectFolderById,
  projectFolderPath,
  projectFolderSubtreeIds,
} from "@/lib/project-folder-tree";
import {
  mergeProjectListPages,
  normalizeProjectSearch,
  PROJECT_LIST_PAGE_SIZE,
  PROJECT_SEARCH_DEBOUNCE_MS,
  type ProjectEditorType,
  type ProjectSort,
  type ProjectSortOrder,
  type ProjectView,
  projectListPagination,
  projectListStatus,
} from "@/lib/project-list-view";
import { cn } from "@/lib/utils";

const fadeInUp = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
};

const SKELETON_IDS = [
  "projects-skeleton-1",
  "projects-skeleton-2",
  "projects-skeleton-3",
  "projects-skeleton-4",
  "projects-skeleton-5",
  "projects-skeleton-6",
];

export function ProjectsPage() {
  const { t, i18n } = useTranslation(["projects", "sharing", "common"]);
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState("mine");
  const [view, setView] = useState<ProjectView>("grid");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [editorType, setEditorType] = useState<ProjectEditorType | undefined>(undefined);
  const [sort, setSort] = useState<ProjectSort>("updatedAt");
  const [order, setOrder] = useState<ProjectSortOrder>("desc");
  const [folderId, setFolderId] = useState<string | null | undefined>(undefined);
  const [expandedFolderIds, setExpandedFolderIds] = useState<string[]>([]);
  const [folderPanelOpen, setFolderPanelOpen] = useState(false);
  const [, refreshFolderDialogs] = useReducer((value: number) => value + 1, 0);
  const foldersQuery = useProjectFolders({ enabled: activeTab === "mine" });
  const foldersRef = useRef(foldersQuery.folders);
  foldersRef.current = foldersQuery.folders;
  const folderIdRef = useRef(folderId);
  folderIdRef.current = folderId;

  useEffect(() => {
    const timer = setTimeout(
      () => setSearch(normalizeProjectSearch(searchInput)),
      PROJECT_SEARCH_DEBOUNCE_MS,
    );
    return () => clearTimeout(timer);
  }, [searchInput]);

  // A folder deleted elsewhere must not keep filtering the list with a dead id.
  useEffect(() => {
    if (foldersQuery.isLoading) return;
    if (typeof folderId !== "string") return;
    if (!projectFolderById(foldersQuery.folders, folderId)) setFolderId(undefined);
  }, [folderId, foldersQuery.folders, foldersQuery.isLoading]);

  const [folderActions] = useState(() =>
    createProjectFolderDialogController({
      create: async (payload) => (await createProjectFolder(payload)).id,
      rename: async ({ id, name }) => {
        await updateProjectFolder({ id, name });
      },
      remove: async ({ id }) => {
        await deleteProjectFolder(id);
      },
      onSubmitted: (outcome) => {
        void invalidateProjectFolders(queryClient);
        void queryClient.invalidateQueries({ queryKey: projectKeys.lists() });
        if (outcome.kind === "create" && outcome.parentId !== null) {
          const parentId = outcome.parentId;
          setExpandedFolderIds((previous) => [...new Set([...previous, parentId])]);
        }
        if (outcome.kind === "delete" && outcome.folderId) {
          const subtree = new Set(projectFolderSubtreeIds(foldersRef.current, outcome.folderId));
          setExpandedFolderIds((previous) => previous.filter((id) => !subtree.has(id)));
          const selected = folderIdRef.current;
          if (selected !== undefined && selected !== null && subtree.has(selected))
            setFolderId(undefined);
        }
        refreshFolderDialogs();
      },
      notify: refreshFolderDialogs,
    }),
  );

  const projectsQuery = useInfiniteProjects(
    { search, sort, order, folderId, editorType },
    { enabled: activeTab === "mine", limit: PROJECT_LIST_PAGE_SIZE },
  );
  const pages = projectsQuery.data?.pages ?? [];
  const projects = mergeProjectListPages(pages);
  const pagination = projectListPagination(pages, PROJECT_LIST_PAGE_SIZE);
  const folderSelected = folderId !== undefined;
  const status = projectListStatus({
    isLoading: projectsQuery.isLoading,
    isError: projectsQuery.isError,
    projectCount: projects.length,
    search,
    folderSelected,
    typeFilterActive: editorType !== undefined,
  });
  const selectedFolderLabel =
    folderId === undefined
      ? t("page.allProjects")
      : folderId === null
        ? t("page.unfiled")
        : (projectFolderById(foldersQuery.folders, folderId)?.name ?? t("page.allProjects"));

  const selectFolder = (next: string | null | undefined) => {
    setFolderId(next);
    setFolderPanelOpen(false);
    if (typeof next === "string") {
      const path = projectFolderPath(foldersQuery.folders, next)
        .slice(0, -1)
        .map((folder) => folder.id);
      if (path.length > 0) setExpandedFolderIds((previous) => [...new Set([...previous, ...path])]);
    }
  };
  const toggleFolderExpanded = (id: string) => {
    setExpandedFolderIds((previous) =>
      previous.includes(id) ? previous.filter((value) => value !== id) : [...previous, id],
    );
  };
  const handleFolderAction = (action: ProjectFolderTreeAction, folder: ProjectFolder) => {
    if (action === "new-subfolder") folderActions.openCreate(folder.id);
    else if (action === "rename")
      folderActions.openRename({ id: folder.id, name: folder.name, parentId: folder.parentId });
    else folderActions.openDelete({ id: folder.id, name: folder.name, parentId: folder.parentId });
  };
  const loadMore = () => {
    if (projectsQuery.isFetchingNextPage) return;
    void projectsQuery.fetchNextPage();
  };

  const renderMineContent = () => {
    if (status === "loading") {
      return (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {SKELETON_IDS.map((skeletonId) => (
            <Card key={skeletonId} className="h-48 animate-pulse border-white/10 bg-white/4" />
          ))}
        </div>
      );
    }
    if (status === "error") {
      return (
        <Card className="flex flex-col items-center justify-center border-white/10 bg-white/2 p-12 text-center">
          <CardTitle className="text-xl">{t("common:errors.unexpected")}</CardTitle>
          <Button
            className="mt-6"
            variant="outline"
            disabled={projectsQuery.isFetching}
            onClick={() => void projectsQuery.refetch()}
          >
            {t("page.retry")}
          </Button>
        </Card>
      );
    }
    if (status === "empty") {
      return (
        <Card className="flex flex-col items-center justify-center border-white/10 bg-white/2 p-12 text-center">
          <FolderPlus className="h-12 w-12 text-muted-foreground" aria-hidden />
          <CardTitle className="mt-4 text-xl">{t("page.emptyTitle")}</CardTitle>
          <CardDescription className="mt-1">{t("page.emptyDescription")}</CardDescription>
        </Card>
      );
    }
    if (status === "search-empty") {
      return (
        <Card className="flex flex-col items-center justify-center border-white/10 bg-white/2 p-12 text-center">
          <MagnifyingGlass className="h-12 w-12 text-muted-foreground" aria-hidden />
          <CardTitle className="mt-4 text-xl">{t("page.searchEmptyTitle")}</CardTitle>
          <CardDescription className="mt-1">{t("page.searchEmptyDescription")}</CardDescription>
        </Card>
      );
    }
    if (status === "filter-empty") {
      return (
        <Card className="flex flex-col items-center justify-center border-white/10 bg-white/2 p-12 text-center">
          <FunnelSimple className="h-12 w-12 text-muted-foreground" aria-hidden />
          <CardTitle className="mt-4 text-xl">{t("page.filterEmptyTitle")}</CardTitle>
          <CardDescription className="mt-1">{t("page.filterEmptyDescription")}</CardDescription>
        </Card>
      );
    }
    if (status === "folder-empty") {
      return (
        <Card className="flex flex-col items-center justify-center border-white/10 bg-white/2 p-12 text-center">
          <FolderSimpleIcon className="h-12 w-12 text-muted-foreground" aria-hidden />
          <CardTitle className="mt-4 text-xl">{t("page.folderEmptyTitle")}</CardTitle>
          <CardDescription className="mt-1">{t("page.folderEmptyDescription")}</CardDescription>
        </Card>
      );
    }
    return (
      <div>
        {view === "grid" ? (
          <ProjectGrid projects={projects} language={language} />
        ) : (
          <ProjectList projects={projects} language={language} />
        )}
        {pagination.hasMore && (
          <div className="mt-6 flex flex-col items-center gap-2">
            {projectsQuery.isFetchNextPageError && (
              <p role="alert" className="text-sm text-destructive">
                {t("common:errors.unexpected")}
              </p>
            )}
            <Button
              type="button"
              variant="outline"
              disabled={projectsQuery.isFetchingNextPage}
              onClick={loadMore}
            >
              {projectsQuery.isFetchingNextPage ? t("common:status.loading") : t("page.loadMore")}
              {!projectsQuery.isFetchingNextPage && (
                <span className="text-muted-foreground">
                  ({formatCount(pagination.remaining, language)})
                </span>
              )}
            </Button>
          </div>
        )}
      </div>
    );
  };

  return (
    <AppContentShell as="div" maxWidth="6xl">
      <motion.div
        variants={fadeInUp}
        initial="initial"
        animate="animate"
        transition={{ duration: 0.4 }}
        className="rounded-2xl bg-white/2 p-5 sm:p-6"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium tracking-wide text-muted-foreground">
              Project Library
            </p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight">{t("page.title")}</h1>
          </div>

          <CreateProjectActions className="flex flex-wrap items-center gap-2" />
        </div>
      </motion.div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="mt-6" aria-label={t("sharing:tabs.label")}>
          <TabsTrigger value="mine" aria-controls="owned-projects-panel">
            {t("sharing:tabs.mine")}
          </TabsTrigger>
          <TabsTrigger value="shared" aria-controls="shared-projects-panel">
            {t("sharing:tabs.shared")}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <motion.div
        id="owned-projects-panel"
        role="tabpanel"
        hidden={activeTab !== "mine"}
        variants={fadeInUp}
        initial="initial"
        animate="animate"
        transition={{ duration: 0.4, delay: 0.1 }}
      >
        <ProjectToolbar
          search={searchInput}
          onSearchChange={setSearchInput}
          sort={sort}
          order={order}
          onSortChange={({ sort: nextSort, order: nextOrder }) => {
            setSort(nextSort);
            setOrder(nextOrder);
          }}
          view={view}
          onViewChange={setView}
          editorType={editorType}
          onEditorTypeChange={setEditorType}
          total={status === "ready" ? pagination.total : undefined}
        />
        <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
          <aside className="w-full lg:w-64 lg:shrink-0">
            <Button
              type="button"
              variant="outline"
              className="flex w-full items-center justify-between lg:hidden"
              aria-expanded={folderPanelOpen}
              onClick={() => setFolderPanelOpen((open) => !open)}
            >
              <span className="flex min-w-0 items-center gap-2">
                <FolderSimpleIcon className="h-4 w-4 shrink-0" aria-hidden />
                <span className="truncate">{selectedFolderLabel}</span>
              </span>
              <CaretDownIcon
                className={cn(
                  "h-4 w-4 shrink-0 transition-transform",
                  folderPanelOpen && "rotate-180",
                )}
                aria-hidden
              />
            </Button>
            <div className={cn("mt-2 lg:mt-0 lg:block", folderPanelOpen ? "block" : "hidden")}>
              <ProjectFolderTree
                folders={foldersQuery.folders}
                selectedFolderId={folderId}
                expandedFolderIds={expandedFolderIds}
                isLoading={foldersQuery.isLoading}
                isError={foldersQuery.isError}
                onRetry={foldersQuery.refetch}
                onSelect={selectFolder}
                onToggleExpanded={toggleFolderExpanded}
                onAction={handleFolderAction}
                onNewFolder={(parentId) => folderActions.openCreate(parentId)}
              />
            </div>
          </aside>
          <div className="min-w-0 flex-1">{renderMineContent()}</div>
        </div>
      </motion.div>
      {activeTab === "shared" ? (
        <div id="shared-projects-panel" role="tabpanel" className="mt-6">
          <SharedProjects />
        </div>
      ) : null}
      <ProjectFolderDialogs actions={folderActions} />
    </AppContentShell>
  );
}
