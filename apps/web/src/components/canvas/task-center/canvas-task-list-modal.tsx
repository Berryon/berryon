import { SpinnerGapIcon, XIcon } from "@phosphor-icons/react";
import type { PublishExploreWork } from "@repo/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { useShallow } from "zustand/react/shallow";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { usePublishExploreWork } from "@/hooks/use-explore";
import { getExploreWorkRoute } from "@/lib/routes";
import { selectGenerationTasks, useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { getDefaultCoverMediaId, togglePublishAsset } from "../publish-task-list-utils";
import { type PublishDraft, PublishSettingsStep } from "./publish-settings-step";
import type { PublishStep, TaskCenterPurpose, TaskSelectionState } from "./task-center-types";
import {
  getInitialTaskSelection,
  getTaskResult,
  getTaskResults,
  getTaskSelectionForTaskClick,
  getTaskWindowState,
  TASK_CENTER_PAGE_SIZE,
} from "./task-center-utils";
import { TaskFeed } from "./task-feed";
import { TaskGroupList } from "./task-group-list";
import { TaskInspector } from "./task-inspector";

interface CanvasTaskListModalProps {
  projectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  purpose?: TaskCenterPurpose;
  initialTaskId?: string | null;
  initialMediaId?: string | null;
}

function createInitialDraft(): PublishDraft {
  return {
    title: "",
    description: "",
    publicCategorySlug: "",
    promptVisibility: "public",
    referencesVisibility: "hidden",
    remixAllowed: true,
  };
}

export function CanvasTaskListModal({
  projectId,
  open,
  onOpenChange,
  purpose = "browse",
  initialTaskId = null,
  initialMediaId = null,
}: CanvasTaskListModalProps) {
  const { t } = useTranslation("canvas");
  const navigate = useNavigate();
  const tasks = useGenerationTaskStore(useShallow(selectGenerationTasks));
  const browseProjectTasks = useGenerationTaskStore((state) => state.browseProjectTasks);
  const refreshTasks = useGenerationTaskStore((state) => state.refreshTasks);
  const publishMutation = usePublishExploreWork();
  const [selection, setSelection] = useState<TaskSelectionState>({ taskId: null, mediaId: null });
  const [selectedAssets, setSelectedAssets] = useState<PublishExploreWork["selectedAssets"]>([]);
  const [publishStep, setPublishStep] = useState<PublishStep>("select");
  const [draft, setDraft] = useState<PublishDraft>(() => createInitialDraft());
  const [isLoadingTasks, setIsLoadingTasks] = useState(false);
  const [isLoadingMoreTasks, setIsLoadingMoreTasks] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [visibleTaskLimit, setVisibleTaskLimit] = useState(TASK_CENTER_PAGE_SIZE);
  const loadRequestIdRef = useRef(0);

  const projectTasks = useMemo(
    () => tasks.filter((task) => task.projectId === projectId),
    [projectId, tasks],
  );
  const selectedTask = useMemo(
    () => projectTasks.find((task) => task.id === selection.taskId) ?? null,
    [projectTasks, selection.taskId],
  );
  const taskWindow = useMemo(
    () =>
      getTaskWindowState(projectTasks, {
        visibleLimit: visibleTaskLimit,
        nextCursor,
        preferredTaskId: initialTaskId,
      }),
    [initialTaskId, nextCursor, projectTasks, visibleTaskLimit],
  );
  const visibleProjectTasks = taskWindow.visibleTasks;
  const selectedCount = selectedAssets.length;
  const canSubmit =
    draft.title.trim().length > 0 &&
    draft.publicCategorySlug.length > 0 &&
    selectedCount > 0 &&
    !publishMutation.isPending;
  const isPublish = purpose === "publish";
  const isSettingsStep = isPublish && publishStep === "settings";

  useEffect(() => {
    if (!open) {
      return;
    }

    const requestId = loadRequestIdRef.current + 1;
    loadRequestIdRef.current = requestId;
    let isStale = false;

    setSelection({ taskId: initialTaskId, mediaId: initialMediaId });
    setSelectedAssets([]);
    setPublishStep("select");
    setDraft(createInitialDraft());
    setIsLoadingTasks(true);
    setIsLoadingMoreTasks(false);
    setNextCursor(null);
    setVisibleTaskLimit(TASK_CENTER_PAGE_SIZE);

    async function loadInitialTaskPage() {
      const result = await browseProjectTasks(projectId);
      if (isStale || loadRequestIdRef.current !== requestId) {
        return;
      }

      setNextCursor(result.nextCursor);

      if (initialTaskId && !result.tasks.some((task) => task.id === initialTaskId)) {
        await refreshTasks([initialTaskId], { includePayload: true });
      }
    }

    loadInitialTaskPage()
      .catch((error) => {
        if (isStale || loadRequestIdRef.current !== requestId) {
          return;
        }
        console.error("Failed to load project generation tasks", error);
        toast.error(t("publish.loadFailed"));
      })
      .finally(() => {
        if (!isStale && loadRequestIdRef.current === requestId) {
          setIsLoadingTasks(false);
        }
      });

    return () => {
      isStale = true;
    };
  }, [browseProjectTasks, initialMediaId, initialTaskId, open, projectId, refreshTasks, t]);

  const handleLoadMoreTasks = useCallback(async () => {
    if (isLoadingTasks || isLoadingMoreTasks) {
      return;
    }

    if (taskWindow.hasMoreLoadedTasks) {
      setVisibleTaskLimit((current) => current + TASK_CENTER_PAGE_SIZE);
      return;
    }

    if (!nextCursor) {
      return;
    }

    const requestId = loadRequestIdRef.current;
    setIsLoadingMoreTasks(true);

    try {
      const result = await browseProjectTasks(projectId, nextCursor);
      if (loadRequestIdRef.current !== requestId) {
        return;
      }

      setNextCursor(result.nextCursor);
      setVisibleTaskLimit((current) => current + TASK_CENTER_PAGE_SIZE);
    } catch (error) {
      if (loadRequestIdRef.current !== requestId) {
        return;
      }
      console.error("Failed to load more project generation tasks", error);
      toast.error(t("publish.loadFailed"));
    } finally {
      if (loadRequestIdRef.current === requestId) {
        setIsLoadingMoreTasks(false);
      }
    }
  }, [
    browseProjectTasks,
    isLoadingMoreTasks,
    isLoadingTasks,
    nextCursor,
    projectId,
    t,
    taskWindow.hasMoreLoadedTasks,
  ]);

  useEffect(() => {
    if (!open || projectTasks.length === 0) {
      return;
    }

    setSelection((current) => {
      const currentTask = projectTasks.find((task) => task.id === current.taskId);
      if (currentTask) {
        const mediaStillExists = getTaskResult(currentTask, current.mediaId);
        const fallbackMediaId = getTaskResults(currentTask)[0]?.mediaId ?? null;
        const nextMediaId = mediaStillExists?.mediaId ?? fallbackMediaId;
        if (current.mediaId === nextMediaId) {
          return current;
        }
        return { taskId: currentTask.id, mediaId: nextMediaId };
      }
      return getInitialTaskSelection(projectTasks, initialTaskId, initialMediaId);
    });
  }, [initialMediaId, initialTaskId, open, projectTasks]);

  const handleSelectTask = useCallback(
    (taskId: string) => {
      setSelection(getTaskSelectionForTaskClick(projectTasks, taskId));
    },
    [projectTasks],
  );

  const handleSelectMedia = useCallback((taskId: string, mediaId: string) => {
    setSelection({ taskId, mediaId });
  }, []);

  const handleToggleAsset = useCallback(
    (taskId: string, mediaId: string) => {
      setSelectedAssets((current) => togglePublishAsset(projectTasks, current, taskId, mediaId));
      setSelection({ taskId, mediaId });
    },
    [projectTasks],
  );

  const handleSubmit = async () => {
    if (!canSubmit) {
      return;
    }

    const payload: PublishExploreWork = {
      projectId,
      title: draft.title.trim(),
      description: draft.description.trim() || undefined,
      publicCategorySlug: draft.publicCategorySlug || undefined,
      tags: [],
      promptVisibility: draft.promptVisibility,
      referencesVisibility: draft.referencesVisibility,
      remixAllowed: draft.remixAllowed,
      selectedAssets,
      coverMediaId: getDefaultCoverMediaId(selectedAssets),
    };

    try {
      const response = await publishMutation.mutateAsync(payload);
      toast.success(t("publish.success"), {
        action: {
          label: t("publish.viewPost"),
          onClick: () => navigate(getExploreWorkRoute(response.work.slug)),
        },
      });
      onOpenChange(false);
    } catch (error) {
      console.error("Failed to publish explore work", error);
      toast.error(error instanceof Error ? error.message : t("publish.failed"));
    }
  };

  const title = isPublish ? t("publish.title") : t("rail.taskCenter.title");
  let description = t("rail.taskCenter.description");
  if (isPublish && publishStep === "settings") {
    description = t("publish.settingsDescription");
  } else if (isPublish) {
    description = t("publish.selectionDescription");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hideCloseButton
        srTitle={title}
        srDescription={description}
        onKeyDownCapture={(event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          event.stopPropagation();
          onOpenChange(false);
        }}
        style={{ zIndex: 400 }}
        className="flex h-[min(94vh,1180px)] w-[min(98vw,2160px)] flex-col gap-0 overflow-hidden border border-border bg-dialog/95 p-0 text-foreground shadow-[0_28px_70px_hsl(var(--background)/0.7)] backdrop-blur-xl sm:max-w-none"
      >
        <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-foreground">{title}</h2>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label={t("rail.taskCenter.close")}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>

        {isSettingsStep ? (
          <PublishSettingsStep
            tasks={projectTasks}
            selectedAssets={selectedAssets}
            draft={draft}
            onDraftChange={setDraft}
            onBack={() => setPublishStep("select")}
            onSubmit={handleSubmit}
            canSubmit={canSubmit}
            isSubmitting={publishMutation.isPending}
          />
        ) : isPublish ? (
          <>
            <div className="grid min-h-0 flex-1 gap-4 overflow-hidden p-5 lg:grid-cols-[minmax(0,1fr)_auto]">
              <div className="min-h-0 overflow-y-auto pr-1">
                {isLoadingTasks && projectTasks.length === 0 ? (
                  <div className="flex min-h-64 items-center justify-center rounded-lg border border-border bg-card/60 text-sm text-muted-foreground">
                    <SpinnerGapIcon className="mr-2 h-4 w-4 animate-spin" />
                    {t("publish.loadingTasks")}
                  </div>
                ) : (
                  <TaskGroupList
                    tasks={visibleProjectTasks}
                    selectedTaskId={selection.taskId}
                    selectedMediaId={selection.mediaId}
                    selection={{
                      enabled: true,
                      selectedAssets,
                      onToggleAsset: handleToggleAsset,
                    }}
                    onSelectTask={handleSelectTask}
                    onSelectMedia={handleSelectMedia}
                  />
                )}
              </div>
              <TaskInspector
                task={selectedTask}
                mediaId={selection.mediaId}
                showCanvasActions={false}
                onSelectMedia={(mediaId) => {
                  if (selection.taskId) {
                    handleSelectMedia(selection.taskId, mediaId);
                  }
                }}
              />
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-4">
              <div className="text-sm text-muted-foreground">
                {t("publish.selectedCount", { count: selectedCount })}
              </div>
              <div className="flex items-center gap-2">
                {taskWindow.canLoadMore ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isLoadingMoreTasks}
                    onClick={handleLoadMoreTasks}
                  >
                    {isLoadingMoreTasks ? (
                      <SpinnerGapIcon className="mr-2 h-4 w-4 animate-spin" />
                    ) : null}
                    {t(
                      isLoadingMoreTasks
                        ? "rail.taskCenter.loadingMore"
                        : "rail.taskCenter.loadMore",
                    )}
                  </Button>
                ) : null}
                <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                  {t("publish.cancel")}
                </Button>
                <Button
                  type="button"
                  disabled={selectedCount === 0}
                  onClick={() => setPublishStep("settings")}
                >
                  {t("publish.next")}
                </Button>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto p-5">
              <div className="mx-auto w-full max-w-[1360px]">
                {isLoadingTasks && projectTasks.length === 0 ? (
                  <div className="flex min-h-64 items-center justify-center rounded-lg border border-border bg-card/60 text-sm text-muted-foreground">
                    <SpinnerGapIcon className="mr-2 h-4 w-4 animate-spin" />
                    {t("publish.loadingTasks")}
                  </div>
                ) : (
                  <TaskFeed
                    tasks={visibleProjectTasks}
                    initialTaskId={initialTaskId}
                    initialMediaId={initialMediaId}
                  />
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-4">
              <div className="text-sm text-muted-foreground">
                {t("rail.taskCenter.loadedCount", { count: taskWindow.visibleTasks.length })}
              </div>
              <div className="flex items-center gap-2">
                {taskWindow.canLoadMore ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isLoadingMoreTasks}
                    onClick={handleLoadMoreTasks}
                  >
                    {isLoadingMoreTasks ? (
                      <SpinnerGapIcon className="mr-2 h-4 w-4 animate-spin" />
                    ) : null}
                    {t(
                      isLoadingMoreTasks
                        ? "rail.taskCenter.loadingMore"
                        : "rail.taskCenter.loadMore",
                    )}
                  </Button>
                ) : null}
                <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                  {t("publish.cancel")}
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
