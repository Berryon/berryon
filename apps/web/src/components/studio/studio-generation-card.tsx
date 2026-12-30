import {
  ArrowCounterClockwise,
  DownloadSimple,
  FilmSlate,
  Play,
  Sparkle,
  SpeakerHigh,
  SpeakerSlash,
  Trash,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { CdnImage } from "@/components/common/cdn-image";
import { AddApiKeyButton } from "@/components/settings/add-api-key-button";
import { getAiSteps, getDesktopAiNeed } from "@/lib/api-keys";
import { cn } from "@/lib/utils";
import { ACTIVE_TASK_STATUSES, getTaskMarketingToolMetadata } from "@/site/lib/marketing-tools-api";
import type { StudioTask } from "./studio-api";
import { formatStudioCharge, formatUpscaleLabel } from "./studio-detail-fields";
import { describeStudioFailure } from "./studio-failure";
import { StudioModelFamilyIcon } from "./studio-icons";
import { resolveStudioModelDisplayName, type StudioLocale } from "./studio-models";
import { getStudioRemixKind } from "./studio-remix";
import { resolveStudioOriginTitle, resolveStudioSourceName } from "./studio-source";

interface StudioGenerationCardProps {
  task: StudioTask;
  locale: StudioLocale;
  busy?: boolean;
  onOpenDetail: (task: StudioTask, initialIndex?: number) => void;
  onRemix: (task: StudioTask) => void;
  onAnimateImage: (task: StudioTask, imageUrl: string) => void;
  onDownload: (task: StudioTask, mediaIndex?: number) => void;
  onCancel: (taskId: string) => void;
  onRetry: (task: StudioTask) => void;
  onDelete: (taskId: string) => void;
}

export function StudioGenerationCard({
  task,
  locale,
  busy = false,
  onOpenDetail,
  onRemix,
  onAnimateImage,
  onDownload,
  onCancel,
  onRetry,
  onDelete,
}: StudioGenerationCardProps) {
  const isZh = locale === "zh-CN";
  const videoRef = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const [hoveringVideo, setHoveringVideo] = useState(false);

  const toolSlug = getTaskMarketingToolMetadata(task)?.toolSlug ?? null;
  const originTitle = resolveStudioOriginTitle(toolSlug, task.type, locale);
  const sourceLabel =
    task.generation?.kind === "template-stage"
      ? isZh
        ? "模板关键帧"
        : "Template keyframe"
      : task.generation?.kind === "upscale"
        ? null
        : resolveStudioSourceName(toolSlug, locale);
  const modelName =
    task.generation?.kind === "upscale"
      ? formatUpscaleLabel(task.generation.factor, locale)
      : resolveStudioModelDisplayName(task.providerModel);
  const results = task.results ?? [];
  const primaryResult = results[0];
  const isVideo = primaryResult
    ? primaryResult.mediaType === "video"
    : task.type === "video_generate";
  const isMultiImage = !isVideo && results.length > 1;
  const chargeLabel = formatStudioCharge(task, locale);
  const remixKind = getStudioRemixKind(task);
  const isActive = task.status === "awaiting_submission" || ACTIVE_TASK_STATUSES.has(task.status);
  const isFailed = task.status === "failed" || task.status === "cancelled";

  if (isActive) {
    const uploading = isZh ? "正在上传素材" : "Uploading files";
    const statusText =
      task.inputUploadPercent != null
        ? `${uploading} ${task.inputUploadPercent}%`
        : task.status === "running"
          ? isZh
            ? isVideo
              ? "视频渲染中"
              : "图片生成中"
            : isVideo
              ? "Rendering video"
              : "Generating image"
          : isZh
            ? "排队处理中"
            : "Queued";

    return (
      <article
        data-studio-task={task.id}
        data-studio-card-status={task.status}
        className="relative bg-white/[0.045] flex aspect-[3/4] flex-col justify-between overflow-hidden rounded-xl p-3.5"
      >
        <div className="relative z-10 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/45 px-2.5 py-1 text-xs font-medium text-foreground backdrop-blur-md">
            <span className="size-1.5 animate-pulse rounded-full bg-primary" />
            <span className="max-w-[120px] truncate">{modelName}</span>
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => onCancel(task.id)}
            aria-label={isZh ? "取消生成" : "Cancel generation"}
            className="inline-flex h-6 items-center gap-1 rounded-full border border-white/10 bg-black/40 px-2 text-xs text-muted-foreground transition-colors hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-200 disabled:opacity-50"
          >
            <X className="size-3" />
            {isZh ? "取消" : "Cancel"}
          </button>
        </div>

        <div className="relative z-10 my-auto flex flex-col items-center gap-3 text-center">
          <div className="relative flex size-12 items-center justify-center">
            <span className="absolute inset-0 rounded-full border border-white/10" />
            <span className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-primary" />
            <StudioModelFamilyIcon
              modelId={task.providerModel}
              size={16}
              className="text-foreground/90"
            />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-semibold text-foreground">{originTitle}</p>
            <p className="text-xs text-muted-foreground">{statusText}</p>
          </div>
        </div>

        <div className="relative z-10 space-y-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{isZh ? "后台运行中，可继续创作" : "Running in background"}</span>
            {chargeLabel ? <span className="tabular-nums">{chargeLabel}</span> : null}
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-white/10">
            <div className="studio-shimmer-bar h-full w-2/3 rounded-full" />
          </div>
        </div>
      </article>
    );
  }

  if (isFailed || !primaryResult) {
    const reason = describeStudioFailure(task, locale);
    const need = getDesktopAiNeed(task.errorCode);
    const hasStep = need !== null && getAiSteps(need).length > 0;

    return (
      <article
        data-studio-task={task.id}
        data-studio-card-status={task.status}
        className="relative flex aspect-[3/4] flex-col justify-between overflow-hidden rounded-xl bg-white/[0.045] p-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/40 px-2.5 py-1 text-xs font-medium text-foreground/90">
            <StudioModelFamilyIcon modelId={task.providerModel} size={13} />
            <span className="max-w-[110px] truncate">{modelName}</span>
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => onDelete(task.id)}
            aria-label={isZh ? "删除记录" : "Delete"}
            className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/10 hover:text-rose-200 disabled:opacity-50"
          >
            <Trash className="size-3.5" />
          </button>
        </div>

        <div className="my-auto flex flex-col items-center gap-2 text-center">
          <div className="flex size-10 items-center justify-center rounded-full bg-white/[0.08] text-foreground/80">
            <WarningCircle className="size-5" weight="fill" />
          </div>
          <p className="text-xs font-semibold text-foreground">{originTitle}</p>
          <p className="line-clamp-3 text-xs leading-relaxed text-muted-foreground">{reason}</p>
        </div>

        <div className="flex items-center gap-1.5">
          {need ? (
            <AddApiKeyButton
              need={need}
              className="min-w-0 flex-1 justify-center rounded-xl px-2"
            />
          ) : null}
          {task.status === "failed" ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onRetry(task)}
              className={cn(
                "inline-flex h-8 items-center justify-center gap-1.5 rounded-xl bg-white/10 px-3 text-xs font-medium text-foreground transition-colors hover:bg-white/15 disabled:opacity-50",
                hasStep ? "shrink-0" : "flex-1",
              )}
            >
              <ArrowCounterClockwise className="size-3.5" />
              <span className={hasStep ? "sr-only" : undefined}>{isZh ? "一键重试" : "Retry"}</span>
            </button>
          ) : remixKind ? (
            <button
              type="button"
              data-studio-card-remix={remixKind}
              onClick={() => onRemix(task)}
              className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-xl bg-white/10 px-3 text-xs font-medium text-foreground transition-colors hover:bg-white/15"
            >
              <Sparkle className="size-3.5" />
              {isZh ? "重新编辑" : "Edit and retry"}
            </button>
          ) : null}
        </div>
      </article>
    );
  }

  const visibleCells = isMultiImage ? results.slice(0, 4) : [];

  return (
    <article
      data-studio-task={task.id}
      data-studio-card-status="succeeded"
      data-studio-card-batch={isMultiImage ? String(results.length) : undefined}
      className="group relative aspect-[3/4] overflow-hidden rounded-xl bg-white/[0.05]"
      onMouseEnter={() => {
        if (!isVideo) return;
        setHoveringVideo(true);
        void videoRef.current?.play().catch(() => undefined);
      }}
      onMouseLeave={() => {
        if (!isVideo) return;
        setHoveringVideo(false);
        const el = videoRef.current;
        if (el) {
          el.pause();
          el.currentTime = 0;
        }
      }}
    >
      {isMultiImage ? (
        <div
          className={cn(
            "absolute inset-0 grid gap-[2px] bg-black/80",
            results.length === 2 ? "grid-cols-2" : "grid-cols-2 grid-rows-2",
          )}
        >
          {visibleCells.map((item, idx) => {
            const extraCount = results.length > 4 && idx === 3 ? results.length - 4 : 0;
            return (
              <div
                key={item.mediaId}
                className={cn(
                  "group/cell relative h-full w-full overflow-hidden bg-[#17171b]",
                  results.length === 3 && idx === 0 && "row-span-2",
                )}
              >
                <button
                  type="button"
                  data-studio-card-open
                  data-studio-card-cell={idx}
                  aria-label={
                    isZh
                      ? `查看 ${originTitle} 第 ${idx + 1} 张（共 ${results.length} 张）`
                      : `Inspect ${originTitle} image ${idx + 1} of ${results.length}`
                  }
                  onClick={() => onOpenDetail(task, idx)}
                  className="block h-full w-full text-left focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                >
                  <CdnImage
                    src={item.url}
                    alt={`${originTitle} ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                  <span
                    className={cn(
                      "pointer-events-none absolute left-1.5 flex size-4 items-center justify-center rounded-full bg-black/60 text-[9px] font-bold text-white/90 tabular-nums backdrop-blur-md transition-colors group-hover/cell:bg-primary group-hover/cell:text-primary-foreground",
                      idx < 2 ? "top-11" : "top-1.5",
                    )}
                  >
                    {idx + 1}
                  </span>
                  {extraCount > 0 ? (
                    <div
                      data-studio-card-overflow
                      className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/55 text-sm font-bold text-white tabular-nums backdrop-blur-[2px]"
                    >
                      +{extraCount}
                    </div>
                  ) : null}
                </button>

                <div
                  className={cn(
                    "pointer-events-none absolute right-1.5 z-10 hidden items-center gap-1 opacity-0 transition-opacity [@media(hover:hover)_and_(pointer:fine)]:flex [@media(hover:hover)_and_(pointer:fine)]:group-focus-within/cell:pointer-events-auto [@media(hover:hover)_and_(pointer:fine)]:group-focus-within/cell:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:group-hover/cell:pointer-events-auto [@media(hover:hover)_and_(pointer:fine)]:group-hover/cell:opacity-100",
                    idx >= 2 || (results.length === 3 && idx === 0) || results.length === 2
                      ? "bottom-9"
                      : "bottom-1.5",
                  )}
                >
                  <button
                    type="button"
                    data-studio-cell-animate={idx}
                    onClick={() => onAnimateImage(task, item.url)}
                    aria-label={isZh ? `将第 ${idx + 1} 张转成视频` : `Animate image ${idx + 1}`}
                    title={isZh ? `转成视频 #${idx + 1}` : `Animate #${idx + 1}`}
                    className="inline-flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition-transform hover:scale-105"
                  >
                    <FilmSlate className="size-3" weight="fill" />
                  </button>
                  <button
                    type="button"
                    data-studio-cell-download={idx}
                    onClick={() => onDownload(task, idx)}
                    aria-label={isZh ? `下载第 ${idx + 1} 张` : `Download image ${idx + 1}`}
                    title={isZh ? `下载第 ${idx + 1} 张` : `Download #${idx + 1}`}
                    className="inline-flex size-6 items-center justify-center rounded-full border border-white/20 bg-black/75 text-white backdrop-blur-md hover:bg-black/90"
                  >
                    <DownloadSimple className="size-3" />
                  </button>
                </div>
              </div>
            );
          })}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/50 via-transparent via-45% to-black/88" />
        </div>
      ) : (
        <button
          type="button"
          data-studio-card-open
          onClick={() => onOpenDetail(task, 0)}
          aria-label={isZh ? `查看 ${originTitle}` : `Inspect ${originTitle}`}
          className="absolute inset-0 block h-full w-full text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          {isVideo ? (
            <video
              ref={videoRef}
              src={primaryResult.url}
              poster={primaryResult.coverUrl ?? undefined}
              muted={muted}
              loop
              playsInline
              preload="metadata"
              className="h-full w-full object-cover"
            />
          ) : (
            <CdnImage
              src={primaryResult.url}
              alt={originTitle}
              className="h-full w-full object-cover"
            />
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/45 via-transparent via-45% to-black/88" />
        </button>
      )}

      <div className="pointer-events-none absolute inset-x-2.5 top-2.5 z-10 flex items-center justify-between gap-1.5">
        <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-white/15 bg-black/60 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-md">
          <StudioModelFamilyIcon modelId={task.providerModel} size={13} />
          <span className="min-w-0 truncate">{modelName}</span>
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => onDelete(task.id)}
            aria-label={isZh ? "删除" : "Delete"}
            className="pointer-events-none hidden size-7 items-center justify-center rounded-full border border-white/15 bg-black/65 text-white/85 opacity-0 backdrop-blur-md transition-opacity hover:border-rose-400/40 hover:bg-rose-500/25 hover:text-rose-200 focus-visible:pointer-events-auto focus-visible:opacity-100 disabled:opacity-50 [@media(hover:hover)_and_(pointer:fine)]:flex [@media(hover:hover)_and_(pointer:fine)]:group-focus-within:pointer-events-auto [@media(hover:hover)_and_(pointer:fine)]:group-focus-within:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:group-hover:pointer-events-auto [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100"
          >
            <Trash className="size-3.5" />
          </button>
          {results.length > 1 ? (
            <span
              data-studio-card-batch-badge
              className="shrink-0 whitespace-nowrap rounded-full border border-white/15 bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-md tabular-nums"
            >
              {isZh ? `${results.length} 张` : `${results.length} imgs`}
            </span>
          ) : null}
          {isVideo ? (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setMuted((prev) => !prev);
              }}
              aria-label={muted ? (isZh ? "开启声音" : "Unmute") : isZh ? "静音" : "Mute"}
              className="pointer-events-auto flex size-7 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white backdrop-blur-md transition-colors hover:bg-black/75"
            >
              {muted ? <SpeakerSlash className="size-3.5" /> : <SpeakerHigh className="size-3.5" />}
            </button>
          ) : null}
        </div>
      </div>

      {isVideo && !hoveringVideo ? (
        <div className="pointer-events-none absolute left-1/2 top-[44%] z-10 flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md">
          <Play className="ml-0.5 size-4" weight="fill" />
        </div>
      ) : null}

      <div className="pointer-events-none absolute inset-x-2.5 bottom-2.5 z-10 flex flex-col gap-1.5">
        {!isMultiImage ? (
          <div className="pointer-events-none hidden flex-nowrap items-center gap-1 opacity-0 transition-opacity [@media(hover:hover)_and_(pointer:fine)]:flex [@media(hover:hover)_and_(pointer:fine)]:group-focus-within:pointer-events-auto [@media(hover:hover)_and_(pointer:fine)]:group-focus-within:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:group-hover:pointer-events-auto [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100">
            {remixKind ? (
              <button
                type="button"
                data-studio-card-remix={remixKind}
                onClick={() => onRemix(task)}
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-primary px-2.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              >
                <Sparkle className="size-3" weight="fill" />
                {remixKind === "template"
                  ? isZh
                    ? "再用此模板"
                    : "Use again"
                  : isZh
                    ? "填入同款"
                    : "Reuse"}
              </button>
            ) : null}
            {!isVideo ? (
              <button
                type="button"
                data-studio-card-animate
                onClick={() => onAnimateImage(task, primaryResult.url)}
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full border border-white/15 bg-black/65 px-2.5 text-xs font-semibold text-white backdrop-blur-md transition-colors hover:bg-black/80"
              >
                <FilmSlate className="size-3" weight="fill" />
                {isZh ? "转视频" : "Animate"}
              </button>
            ) : null}

            <div className="ml-auto flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => onDownload(task, 0)}
                aria-label={isZh ? "下载" : "Download"}
                title={isZh ? "下载" : "Download"}
                className="inline-flex size-7 items-center justify-center rounded-full border border-white/15 bg-black/65 text-white backdrop-blur-md hover:bg-black/80"
              >
                <DownloadSimple className="size-3.5" />
              </button>
            </div>
          </div>
        ) : null}

        {sourceLabel || chargeLabel ? (
          <div
            className={cn(
              "pointer-events-none flex items-center gap-2 text-left text-xs text-white/95",
              sourceLabel ? "justify-between" : "justify-end",
            )}
          >
            {sourceLabel ? <span className="truncate font-semibold">{sourceLabel}</span> : null}
            {chargeLabel ? (
              <span className="shrink-0 text-xs text-white/75 tabular-nums">{chargeLabel}</span>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}
