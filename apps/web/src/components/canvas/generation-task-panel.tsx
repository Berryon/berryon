import {
  ArrowClockwiseIcon,
  DownloadSimpleIcon,
  ImageIcon,
  LightningIcon,
  ListBulletsIcon,
  MapPinIcon,
  VideoCameraIcon,
  WarningCircleIcon,
  XIcon,
} from "@phosphor-icons/react";
import type { GenerationTaskSummary } from "@repo/shared";
import { formatCostUsd } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { type DragEvent, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type Editor, type TLAssetId, type TLShapeId, useEditor, useValue } from "tldraw";
import { useShallow } from "zustand/react/shallow";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { MediaThumbnail } from "@/components/common/media-thumbnail";
import { api, unwrap } from "@/lib/api";
import { useBillingEnabled } from "@/lib/billing-display";
import { requestCanvasSave } from "@/lib/canvas-events";
import { selectAndFocusCanvasShape } from "@/lib/canvas-shape-focus";
import { downloadFile } from "@/lib/download-utils";
import { readGenerationBinding } from "@/lib/generation-binding";
import { addImageFromUrl, addVideoFromUrl } from "@/lib/image-assets";
import type { CanvasGenerationTask } from "@/stores/use-generation-task-store";
import { selectGenerationTasks, useGenerationTaskStore } from "@/stores/use-generation-task-store";
import {
  type GeneratedFileItem,
  getGenerationTaskActionKind,
  getGenerationTaskModelDisplay,
  getGenerationTaskStatusKey,
  getGenerationTaskStatusLabel,
  getGenerationTaskTitle,
  getRecentTaskSummary,
  isGenerationTaskPending,
  isGenerationTaskSubmissionUnknown,
  mergeGeneratedFiles,
  type ProjectMediaRecord,
} from "./generation-task-panel-utils";
import { CanvasTaskListModal } from "./task-center/canvas-task-list-modal";

function TaskThumbnail({ task }: { task: CanvasGenerationTask }) {
  const isActive = task.status === "queued" || task.status === "running";
  const isSubmissionUnknown = isGenerationTaskSubmissionUnknown(task);
  const isFailed = task.status === "failed";
  const isVideo = task.type === "video_generate";

  const thumbnailUrl = task.results?.[0]?.url;
  const extraResultCount = Math.max(0, (task.results?.length ?? 0) - 1);

  if (thumbnailUrl && !isActive && !isFailed) {
    return (
      <div className="relative h-full w-full">
        <MediaThumbnail
          src={thumbnailUrl}
          mediaType={isVideo ? "video" : "image"}
          coverSrc={task.results?.[0]?.coverUrl}
          imagePreset="thumb"
          videoPreset="thumb"
          alt=""
          className="h-full w-full rounded-lg object-cover"
          loading="lazy"
          decoding="async"
        />
        {extraResultCount > 0 ? (
          <span className="pointer-events-none absolute right-[3px] bottom-[3px] rounded bg-background/80 px-1.5 py-0.5 text-[9px] font-semibold text-foreground backdrop-blur-xs">
            +{extraResultCount}
          </span>
        ) : null}
      </div>
    );
  }

  if (isActive) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded-lg bg-muted/50">
        {isSubmissionUnknown ? (
          <WarningCircleIcon className="h-5 w-5 text-destructive" />
        ) : (
          <BerryOrbit className="size-5 text-muted-foreground" />
        )}
      </div>
    );
  }

  if (isFailed) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded-lg bg-destructive/8">
        <WarningCircleIcon className="h-5 w-5 text-destructive" />
      </div>
    );
  }

  const Icon = isVideo ? VideoCameraIcon : ImageIcon;
  return (
    <div className="flex h-full w-full items-center justify-center rounded-lg bg-muted/50">
      <Icon className="h-5 w-5 text-muted-foreground" />
    </div>
  );
}

function TaskStatusIndicator({ task }: { task: CanvasGenerationTask }) {
  const { t } = useTranslation("canvas");
  const config: Record<GenerationTaskSummary["status"], { dot: string; text: string }> = {
    awaiting_submission: { dot: "bg-muted-foreground/60", text: "text-muted-foreground" },
    queued: { dot: "bg-muted-foreground", text: "text-muted-foreground" },
    running: { dot: "bg-muted-foreground", text: "text-muted-foreground" },
    succeeded: { dot: "bg-muted-foreground", text: "text-muted-foreground" },
    failed: { dot: "bg-destructive", text: "text-destructive" },
    cancelled: { dot: "bg-muted-foreground/60", text: "text-muted-foreground/60" },
  };

  const { dot, text } = config[task.status];

  return (
    <span className={`flex items-center gap-1 text-[10px] font-medium ${text}`}>
      <span className={`inline-block h-1.5 w-1.5 rounded-full ${dot}`} />
      {t(getGenerationTaskStatusKey(task), {
        defaultValue: getGenerationTaskStatusLabel(task.status),
      })}
    </span>
  );
}

function TaskRow({ task, onDetail }: { task: CanvasGenerationTask; onDetail: () => void }) {
  const { t } = useTranslation("canvas");
  const billingEnabled = useBillingEnabled();
  const cancelTasks = useGenerationTaskStore((state) => state.cancelTasks);
  const retryTasks = useGenerationTaskStore((state) => state.retryTasks);
  const [isMutating, setIsMutating] = useState(false);
  const actionKind =
    getGenerationTaskActionKind(task.status) ?? (task.status === "failed" ? "retry" : null);
  const recentSummary = getRecentTaskSummary(task, {
    imageReady: t("rail.taskResults.imageReady"),
    videoReady: t("rail.taskResults.videoReady"),
    cancelled: t("rail.taskResults.cancelled"),
    contentPolicy: t("errors.generation.contentPolicy"),
    outputPolicy: t("errors.generation.outputPolicy"),
    deliveryTimeout: t("rail.deliveryTimeout"),
    failed: t("errors.generation.failed"),
  });

  const handleAction = async () => {
    if (!actionKind || isMutating) {
      return;
    }

    setIsMutating(true);

    try {
      if (actionKind === "retry") {
        await retryTasks([task.id]);
        return;
      }
      const cancelled = await cancelTasks([task.id]);
      if (!cancelled.some((item) => item.id === task.id)) {
        toast.warning(t("rail.taskCenter.cancelUnavailable"));
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("rail.taskActions.requestFailed"));
    } finally {
      setIsMutating(false);
    }
  };

  const title = getGenerationTaskTitle(task, {
    upscale: (factor) => t("rail.taskDetail.labels.upscale", { factor }),
    angle: t("rail.taskDetail.labels.angle"),
    bgRemove: t("rail.taskDetail.labels.bgRemove"),
    vectorize: t("rail.taskDetail.labels.vectorize"),
    expand: t("rail.taskDetail.labels.expand"),
    untitled: t("rail.taskDetail.labels.untitled"),
  });

  return (
    <div className="group relative">
      <button
        type="button"
        onClick={onDetail}
        aria-label={title}
        className="flex w-full cursor-pointer gap-2.5 rounded-[10px] bg-muted/35 p-2 text-left transition-colors hover:bg-muted/55 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg transition-opacity group-hover:opacity-90">
          <TaskThumbnail task={task} />
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-between gap-0.5 py-0.5">
          <div className="flex items-start justify-between gap-1.5">
            <div className="min-w-0 flex-1 pr-5">
              <p className="line-clamp-2 text-[11px] leading-4 text-foreground hover:text-foreground">
                {title}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
            <span className="truncate">{getGenerationTaskModelDisplay(task)}</span>
            <TaskStatusIndicator task={task} />
            {billingEnabled &&
            task.reservationStatus === "consumed" &&
            task.reservedMicroUsd > 0 ? (
              <span
                className="ml-auto flex items-center gap-0.5 text-[10px] font-medium text-muted-foreground"
                title={t("rail.taskCharge", {
                  cost: formatCostUsd(task.chargedMicroUsd ?? task.reservedMicroUsd),
                })}
              >
                <LightningIcon className="h-3 w-3 text-yellow-500" weight="fill" />
                {formatCostUsd(task.chargedMicroUsd ?? task.reservedMicroUsd)}
              </span>
            ) : null}
          </div>

          {recentSummary && task.status === "failed" ? (
            <p className="line-clamp-1 text-[10px] leading-3 text-destructive/80 group-hover:text-destructive">
              {recentSummary}
            </p>
          ) : null}
          {task.status === "running" || task.status === "queued" ? (
            <span
              aria-hidden="true"
              className="relative mt-0.5 block h-0.5 overflow-hidden rounded-full bg-muted"
            >
              <span className="absolute inset-y-0 left-0 w-1/3 animate-pulse rounded-full bg-primary/70" />
            </span>
          ) : null}
          {isGenerationTaskSubmissionUnknown(task) ? (
            <p className="line-clamp-2 text-[10px] leading-3 text-destructive/80">
              {t("rail.submissionUnknown")}
            </p>
          ) : null}
        </div>
      </button>
      {actionKind ? (
        <button
          type="button"
          onClick={() => void handleAction()}
          disabled={isMutating}
          aria-label={
            actionKind === "cancel" ? t("rail.taskActions.cancel") : t("rail.taskActions.retry")
          }
          className="absolute right-2 top-2 rounded-md p-0.5 text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
        >
          {actionKind === "cancel" ? (
            <XIcon className="h-3.5 w-3.5" />
          ) : (
            <ArrowClockwiseIcon className="h-3.5 w-3.5" />
          )}
        </button>
      ) : null}
    </div>
  );
}

export const CANVAS_MEDIA_DRAG_TYPE = "application/x-berryon-canvas-media";

/**
 * Where a drag from a drawer ended on the canvas, in page space. tldraw accepts every drop on
 * its canvas, so a drop that lands there reports a real dropEffect; anything else returns null.
 */
export function getCanvasDropPagePoint(editor: Editor, event: DragEvent<HTMLElement>) {
  if (event.dataTransfer.dropEffect === "none") return null;
  const target = document.elementFromPoint(event.clientX, event.clientY);
  if (!target?.closest(".tl-canvas")) return null;
  return editor.screenToPage({ x: event.clientX, y: event.clientY });
}

function findCanvasShapeForMedia(editor: Editor, file: GeneratedFileItem): TLShapeId | null {
  for (const shape of editor.getCurrentPageShapes()) {
    const meta = shape.meta as Record<string, unknown>;
    if (meta.imageId === file.id || readGenerationBinding(meta)?.mediaId === file.id) {
      return shape.id;
    }
    const assetId = (shape.props as { assetId?: TLAssetId | null }).assetId;
    const asset = assetId ? editor.getAsset(assetId) : undefined;
    if (asset && (asset.props as { src?: string | null }).src === file.url) return shape.id;
  }
  return null;
}

async function insertGeneratedFile(
  editor: Editor,
  file: GeneratedFileItem,
  name: string,
  position?: { x: number; y: number },
) {
  const meta = {
    source: "ai-generated" as const,
    name,
    imageId: file.id,
    mediaType: file.mediaType,
    ...(file.title ? { prompt: file.title } : {}),
  };
  const add = file.mediaType === "video" ? addVideoFromUrl : addImageFromUrl;
  await add(editor, file.url, meta, position ? { position } : undefined);
  requestCanvasSave();
}

function formatFileTime(iso: string, language: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const sameDay = date.toDateString() === new Date().toDateString();
  return sameDay
    ? date.toLocaleTimeString(language, { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString(language, { month: "short", day: "numeric" });
}

function GeneratedFileRow({ file, editor }: { file: GeneratedFileItem; editor: Editor }) {
  const { t, i18n } = useTranslation("canvas");
  const [busy, setBusy] = useState(false);
  const title = file.title ?? t("workspaceDrawers.files.untitled");
  const placedShapeId = useValue(
    "generated file shape",
    () => findCanvasShapeForMedia(editor, file),
    [editor, file],
  );

  const place = async (position?: { x: number; y: number }) => {
    if (busy) return;
    setBusy(true);
    try {
      await insertGeneratedFile(editor, file, title.slice(0, 60), position);
    } catch {
      toast.error(t("workspaceDrawers.resources.addFailed"));
    } finally {
      setBusy(false);
    }
  };

  const activate = () => {
    if (placedShapeId) selectAndFocusCanvasShape(editor, placedShapeId);
    else void place();
  };

  const download = async () => {
    const extension = file.mediaType === "video" ? "mp4" : "png";
    const result = await downloadFile(file.url, `berryon-${file.id.slice(0, 8)}.${extension}`);
    if (!result.success) toast.error(t("workspaceDrawers.files.downloadFailed"));
  };

  return (
    <li className="group/file relative">
      <button
        type="button"
        draggable
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = "copy";
          event.dataTransfer.setData(CANVAS_MEDIA_DRAG_TYPE, JSON.stringify(file));
        }}
        onDragEnd={(event) => {
          const point = getCanvasDropPagePoint(editor, event);
          if (point) void place(point);
        }}
        onClick={activate}
        disabled={busy}
        title={
          placedShapeId ? t("workspaceDrawers.files.locate") : t("workspaceDrawers.files.insert")
        }
        className="flex w-full items-center gap-2.5 rounded-[10px] p-1.5 pr-10 text-left transition-colors hover:bg-accent/60 focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-60"
      >
        <span className="h-10 w-10 shrink-0 overflow-hidden rounded-[8px] bg-muted/50">
          <MediaThumbnail
            src={file.url}
            mediaType={file.mediaType}
            coverSrc={file.coverUrl}
            imagePreset="thumb"
            videoPreset="thumb"
            alt=""
            className="h-full w-full object-cover"
            loading="lazy"
            decoding="async"
          />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[12px] leading-4 text-foreground">{title}</span>
          <span className="mt-0.5 flex items-center gap-1.5 text-[10px] leading-3 text-muted-foreground">
            {file.mediaType === "video" ? (
              <VideoCameraIcon className="h-3 w-3" />
            ) : (
              <ImageIcon className="h-3 w-3" />
            )}
            {formatFileTime(file.createdAt, i18n.language)}
            {placedShapeId ? <MapPinIcon className="h-3 w-3" weight="fill" /> : null}
          </span>
        </span>
      </button>
      <button
        type="button"
        aria-label={t("workspaceDrawers.files.download")}
        title={t("workspaceDrawers.files.download")}
        onClick={() => void download()}
        className="absolute top-1/2 right-1.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-[7px] text-muted-foreground transition-colors hover:bg-background/70 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
      >
        <DownloadSimpleIcon className="h-4 w-4" />
      </button>
    </li>
  );
}

function useProjectGeneratedMedia(projectId: string) {
  return useQuery({
    queryKey: ["canvas-generated-files", projectId],
    enabled: Boolean(projectId),
    staleTime: 30_000,
    queryFn: async () => {
      const data = await unwrap(
        api.api["ai-images"].project[":id"].$get({
          param: { id: projectId },
          query: { page: "1", limit: "100" },
        }),
      );
      return data.images as ProjectMediaRecord[];
    },
  });
}

/**
 * Generated files drawer: tasks that still need attention on top, then every generated image
 * and video in the project. Rows locate media already on the canvas, or place it when it isn't.
 */
export function GenerationTaskPanel({
  projectId,
  onClose,
}: {
  projectId: string;
  onClose?: () => void;
}) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const tasks = useGenerationTaskStore(useShallow(selectGenerationTasks));
  const succeededCount = tasks.filter((task) => task.status === "succeeded").length;
  const projectMedia = useProjectGeneratedMedia(projectId);
  const { refetch } = projectMedia;
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [initialTaskId, setInitialTaskId] = useState<string | null>(null);

  // A finished task means new rows on the server too; refresh so ids and covers line up.
  useEffect(() => {
    if (succeededCount > 0) void refetch();
  }, [refetch, succeededCount]);

  const pendingTasks = tasks.filter((task) => isGenerationTaskPending(task.status));
  const files = useMemo(
    () => mergeGeneratedFiles(tasks, projectMedia.data ?? []),
    [tasks, projectMedia.data],
  );

  const openTaskModal = (taskId: string | null) => {
    setInitialTaskId(taskId);
    setIsTaskModalOpen(true);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-12 shrink-0 items-center gap-1 border-b border-border/60 pr-2 pl-4">
        <h2 className="flex-1 text-[13px] font-semibold text-foreground">
          {t("workspaceDrawers.files.title")}
        </h2>
        <button
          type="button"
          onClick={() => openTaskModal(null)}
          className="flex h-7 items-center gap-1 rounded-[7px] px-2 text-[11px] text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
        >
          <ListBulletsIcon className="h-3.5 w-3.5" />
          {t("workspaceDrawers.files.allTasks")}
        </button>
        {onClose ? (
          <button
            type="button"
            aria-label={t("workspaceDrawers.files.close")}
            title={t("workspaceDrawers.files.close")}
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-[8px] text-muted-foreground transition-colors hover:bg-accent/70 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
          >
            <XIcon className="h-3.5 w-3.5" weight="bold" />
          </button>
        ) : null}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2">
        {pendingTasks.length > 0 ? (
          <section className="mb-3">
            <h3 className="mb-1.5 px-1 text-[11px] font-medium text-muted-foreground">
              {t("workspaceDrawers.files.inProgress")}
            </h3>
            <div className="space-y-1.5">
              {pendingTasks.map((task) => (
                <TaskRow key={task.id} task={task} onDetail={() => openTaskModal(task.id)} />
              ))}
            </div>
          </section>
        ) : null}
        <section>
          <h3 className="mb-1 px-1 text-[11px] font-medium text-muted-foreground">
            {t("workspaceDrawers.files.generated")}
          </h3>
          {files.length > 0 ? (
            <>
              <p className="mb-1 px-1 text-[10px] text-muted-foreground/80">
                {t("workspaceDrawers.files.dragHint")}
              </p>
              <ul className="space-y-0.5">
                {files.map((file) => (
                  <GeneratedFileRow key={file.id} file={file} editor={editor} />
                ))}
              </ul>
            </>
          ) : projectMedia.isPending && projectId ? (
            <p className="px-1 py-6 text-center text-[12px] text-muted-foreground">
              {t("workspaceDrawers.files.loading")}
            </p>
          ) : projectMedia.isError ? (
            <p role="alert" className="px-1 py-6 text-center text-[12px] text-destructive">
              {t("workspaceDrawers.files.loadFailed")}
            </p>
          ) : (
            <div className="rounded-[10px] bg-muted/35 px-3 py-4">
              <p className="text-[13px] font-medium text-foreground">
                {t("workspaceDrawers.files.empty")}
              </p>
              <p className="mt-1 text-[11px] leading-4 text-muted-foreground">
                {t("workspaceDrawers.files.emptyDescription")}
              </p>
            </div>
          )}
        </section>
      </div>
      {projectId ? (
        <CanvasTaskListModal
          projectId={projectId}
          open={isTaskModalOpen}
          onOpenChange={setIsTaskModalOpen}
          purpose="browse"
          initialTaskId={initialTaskId}
          initialMediaId={null}
        />
      ) : null}
    </div>
  );
}
