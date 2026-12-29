import {
  ArrowsOutSimple,
  ArrowUpRight,
  CaretDown,
  Check,
  Copy,
  DotsThree,
  DownloadSimple,
  FilmSlate,
  Hash,
  Sparkle,
  Trash,
  X,
} from "@phosphor-icons/react";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { CdnImage } from "@/components/common/cdn-image";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { isComposingKey } from "@/lib/ime-keyboard";
import { cn } from "@/lib/utils";
import { formatQuoteUsd } from "@/site/lib/format-usd";
import { getTaskMarketingToolMetadata } from "@/site/lib/marketing-tools-api";
import type { StudioCanvasTarget, StudioMediaFact, StudioTask } from "./studio-api";
import {
  describeStudioFields,
  describeStudioMedia,
  formatUpscaleLabel,
  type StudioDetailField,
  type StudioDetailImage,
} from "./studio-detail-fields";
import { studioExtension } from "./studio-extension";
import { StudioModelFamilyIcon } from "./studio-icons";
import {
  resolveStudioModelFullName,
  type StudioLocale,
  type StudioVideoModelSpec,
} from "./studio-models";
import { getStudioRemixKind, getStudioTaskTemplate } from "./studio-remix";
import { resolveStudioOriginTitle } from "./studio-source";

interface StudioDetailDialogProps {
  task: StudioTask | null;
  initialIndex?: number;
  locale: StudioLocale;
  busy?: boolean;
  billingEnabled?: boolean;
  mediaFacts?: Readonly<Record<string, StudioMediaFact>>;
  videoModels?: readonly StudioVideoModelSpec[];
  getUpscaleMicroUsd?: (task: StudioTask, mediaIndex: number) => number | null;
  onClose: () => void;
  onRemix: (task: StudioTask) => void;
  onAnimateImage: (task: StudioTask, imageUrl: string) => void;
  onUpscaleImage: (task: StudioTask, mediaIndex: number) => void;
  onOpenCanvas: (task: StudioTask, mediaId: string, target: StudioCanvasTarget) => void;
  onDownload: (task: StudioTask, mediaIndex: number) => void;
  onDownloadAll?: (task: StudioTask) => void;
  onDelete: (taskId: string) => void;
}

const TOOL_CLASS =
  "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-[12.5px] font-medium text-foreground/85 transition-colors hover:bg-white/8 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45 data-[state=open]:bg-white/8 sm:px-2.5";
const ICON_BUTTON_CLASS =
  "flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-white/8 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-white/8 data-[state=open]:text-foreground";

function Section({
  label,
  action,
  children,
}: {
  label: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section>
      <div className="mb-2 flex min-h-5 items-center justify-between">
        <h3 className="text-xs font-medium text-muted-foreground">{label}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function MediaThumbs({ images, isZh }: { images: readonly StudioDetailImage[]; isZh: boolean }) {
  if (images.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {images.map((image) => (
        <figure key={`${image.label ?? ""}${image.url}`}>
          <a
            href={image.url}
            target="_blank"
            rel="noreferrer"
            aria-label={isZh ? `查看${image.label ?? "图片"}` : `View ${image.label ?? "image"}`}
            className="block h-[68px] w-[52px] overflow-hidden rounded-lg bg-white/5 transition-opacity hover:opacity-80 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          >
            <CdnImage src={image.url} alt="" className="size-full object-cover" />
          </a>
          {image.label ? (
            <figcaption className="mt-1 max-w-[52px] text-center text-[11.5px] leading-4 text-muted-foreground">
              {image.label}
            </figcaption>
          ) : null}
        </figure>
      ))}
    </div>
  );
}

function FieldList({ fields }: { fields: readonly StudioDetailField[] }) {
  if (fields.length === 0) return null;
  return (
    <dl className="grid grid-cols-[84px_minmax(0,1fr)] gap-x-3 gap-y-2 text-[13px] leading-5">
      {fields.map((field) => (
        <div key={field.label} className="contents">
          <dt className="text-muted-foreground">{field.label}</dt>
          <dd className="break-words text-foreground tabular-nums">
            {field.value}
            {field.hint ? (
              <span className="ml-2 text-xs text-muted-foreground">{field.hint}</span>
            ) : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function PromptSection({ prompt, isZh }: { prompt: string; isZh: boolean }) {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const isLong = prompt.length > 260 || prompt.split("\n").length > 9;

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
    } catch {
      toast.error(isZh ? "复制失败，请手动选择文字" : "Copy failed — select the text instead");
    }
  };

  return (
    <Section
      label={isZh ? "提示词" : "Prompt"}
      action={
        <button
          type="button"
          data-studio-detail-copy-prompt
          onClick={() => void handleCopy()}
          className="-mr-2 inline-flex h-6 items-center gap-1 rounded-md px-2 text-xs text-foreground/80 transition-colors hover:bg-white/8 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          <span aria-live="polite">
            {copied ? (isZh ? "已复制" : "Copied") : isZh ? "复制" : "Copy"}
          </span>
        </button>
      }
    >
      <p
        data-studio-detail-prompt
        className={cn(
          "whitespace-pre-wrap break-words text-sm leading-6 text-foreground",
          isLong && !expanded && "line-clamp-9",
        )}
      >
        {prompt}
      </p>
      {isLong ? (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
          className="mt-1.5 rounded text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
        >
          {expanded ? (isZh ? "收起" : "Show less") : isZh ? "展开全部" : "Show all"}
        </button>
      ) : null}
    </Section>
  );
}

export function StudioDetailDialog({
  task,
  initialIndex = 0,
  locale,
  busy = false,
  billingEnabled = false,
  mediaFacts,
  videoModels,
  getUpscaleMicroUsd,
  onClose,
  onRemix,
  onAnimateImage,
  onUpscaleImage,
  onOpenCanvas,
  onDownload,
  onDownloadAll,
  onDelete,
}: StudioDetailDialogProps) {
  const isZh = locale === "zh-CN";
  const [selection, setSelection] = useState<{ mediaId: string | null; fallbackIndex: number }>(
    () => ({
      mediaId: task?.results?.[initialIndex]?.mediaId ?? null,
      fallbackIndex: initialIndex,
    }),
  );

  const results = task?.results ?? [];
  const resultCount = results.length;
  const resolvedById = selection.mediaId
    ? results.findIndex((item) => item.mediaId === selection.mediaId)
    : -1;
  const activeIndex =
    resolvedById >= 0
      ? resolvedById
      : Math.max(0, Math.min(resultCount - 1, selection.fallbackIndex));

  const selectByIndex = useCallback(
    (nextIndex: number) => {
      if (resultCount <= 0) return;
      const wrapped = ((nextIndex % resultCount) + resultCount) % resultCount;
      setSelection({ mediaId: results[wrapped]?.mediaId ?? null, fallbackIndex: wrapped });
    },
    [resultCount, results],
  );

  if (!task) return null;

  const activeResult = results[activeIndex] ?? results[0];
  const isVideo = activeResult
    ? activeResult.mediaType === "video"
    : task.type === "video_generate";
  const toolSlug = getTaskMarketingToolMetadata(task)?.toolSlug ?? null;
  const template = getStudioTaskTemplate(task);
  const remixKind = getStudioRemixKind(task);
  const generation = task.generation;
  const isKeyframe = generation?.kind === "template-stage";
  const upscale = generation?.kind === "upscale" ? generation : null;
  const isUpscale = upscale !== null;
  const originTitle = isKeyframe
    ? isZh
      ? "模板关键帧"
      : "Template keyframe"
    : upscale
      ? formatUpscaleLabel(upscale.factor, locale)
      : resolveStudioOriginTitle(toolSlug, task.type, locale);
  const usesOriginTitle = Boolean(template) || isUpscale;
  const title = usesOriginTitle ? originTitle : resolveStudioModelFullName(task.providerModel);
  const createdLabel = new Intl.DateTimeFormat(locale, {
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(task.createdAt));
  const kindLabel = template
    ? template.media === "image"
      ? isZh
        ? "图片模板"
        : "Image template"
      : isZh
        ? "视频模板"
        : "Video template"
    : isUpscale
      ? null
      : originTitle;
  const fact = activeResult ? mediaFacts?.[activeResult.mediaId] : undefined;
  const width = fact?.width ?? activeResult?.width;
  const height = fact?.height ?? activeResult?.height;
  const fields = describeStudioFields({
    task,
    resultSize: width && height ? { width, height } : null,
    videoModel: videoModels?.find((model) => model.id === task.providerModel),
    locale,
  });
  const mediaGroups = describeStudioMedia(task, locale);
  const prompt =
    generation?.kind === "image" || generation?.kind === "video" ? generation.prompt : null;
  const templateInput =
    toolSlug && template && generation?.kind === "template" && generation.input
      ? studioExtension?.describeTemplateInput(toolSlug, generation.input, locale)
      : null;
  const hasTemplateInput = Boolean(
    templateInput && (templateInput.images.length > 0 || templateInput.fields.length > 0),
  );
  const upscaleMicroUsd =
    !isVideo && activeResult ? (getUpscaleMicroUsd?.(task, activeIndex) ?? null) : null;
  const upscalePrice =
    billingEnabled && upscaleMicroUsd !== null && upscaleMicroUsd > 0
      ? formatQuoteUsd(upscaleMicroUsd)
      : null;

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(task.id);
      toast.success(isZh ? "任务 ID 已复制" : "Task ID copied");
    } catch {
      toast.error(isZh ? `复制失败，任务 ID：${task.id}` : `Copy failed. Task ID: ${task.id}`);
    }
  };

  return (
    <Dialog open onOpenChange={(nextOpen) => (!nextOpen ? onClose() : undefined)}>
      <DialogContent
        hideCloseButton
        data-studio-detail
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement | null)?.focus();
        }}
        onKeyDown={(event) => {
          if (resultCount <= 1 || isComposingKey(event.nativeEvent)) return;
          const target = event.target as Element;
          if (!event.currentTarget.contains(target) || target.tagName === "VIDEO") return;
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          selectByIndex(activeIndex + (event.key === "ArrowRight" ? 1 : -1));
        }}
        className="flex max-h-[92dvh] outline-hidden w-[calc(100%-1.5rem)] max-w-[1160px] flex-col gap-0 overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-[#17171b] p-0 lg:grid lg:h-[min(760px,88dvh)] lg:grid-cols-[minmax(0,1fr)_360px] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden"
      >
        <div className="relative flex shrink-0 flex-col bg-[#0b0b0f] lg:min-h-0">
          <div
            className={cn(
              "flex h-[46dvh] min-h-0 items-center justify-center p-4 pb-3 lg:h-auto lg:flex-1 lg:p-6 lg:pb-3",
              resultCount > 1 && "lg:px-[102px]",
            )}
          >
            {activeResult && isVideo ? (
              <video
                key={activeResult.url}
                src={activeResult.url}
                poster={activeResult.coverUrl ?? undefined}
                controls
                autoPlay
                loop
                playsInline
                className="max-h-full max-w-full rounded-lg"
              >
                <track kind="captions" />
              </video>
            ) : activeResult ? (
              <CdnImage
                key={activeResult.mediaId}
                src={activeResult.url}
                alt={resultCount > 1 ? `${title} ${activeIndex + 1}` : title}
                className="max-h-full max-w-full rounded-lg object-contain"
              />
            ) : null}
          </div>

          {resultCount > 1 ? (
            <fieldset
              aria-label={isZh ? "同一批作品" : "Images in this batch"}
              className="m-0 flex max-w-full justify-center gap-2 border-0 px-4 py-1 lg:absolute lg:bottom-14 lg:left-6 lg:top-0 lg:flex-col lg:p-0"
            >
              {results.map((item, index) => {
                const selected = index === activeIndex;
                return (
                  <button
                    key={item.mediaId}
                    type="button"
                    data-studio-detail-thumb={index}
                    aria-pressed={selected}
                    aria-label={isZh ? `查看第 ${index + 1} 张` : `View image ${index + 1}`}
                    onClick={() => selectByIndex(index)}
                    className={cn(
                      "h-14 w-11 shrink-0 overflow-hidden rounded-lg transition-opacity focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring lg:h-[72px] lg:w-[54px]",
                      selected
                        ? "opacity-100 ring-2 ring-primary ring-offset-2 ring-offset-[#0b0b0f]"
                        : "opacity-50 hover:opacity-85",
                    )}
                  >
                    <CdnImage
                      src={item.coverUrl ?? item.url}
                      alt=""
                      className="size-full object-cover"
                    />
                  </button>
                );
              })}
            </fieldset>
          ) : null}

          <div className="flex h-14 shrink-0 items-center justify-start gap-0.5 overflow-x-auto px-2 pb-1 [scrollbar-width:none] min-[420px]:justify-center sm:gap-1.5">
            {!isVideo && activeResult ? (
              <>
                <button
                  type="button"
                  data-studio-detail-animate
                  className={TOOL_CLASS}
                  onClick={() => {
                    onAnimateImage(task, activeResult.url);
                    onClose();
                  }}
                >
                  <FilmSlate className="hidden size-4 sm:block" weight="fill" />
                  {isZh ? "转成视频" : "Animate"}
                </button>
                {!isUpscale ? (
                  <button
                    type="button"
                    data-studio-detail-upscale
                    disabled={busy || (billingEnabled && !upscalePrice)}
                    className={TOOL_CLASS}
                    onClick={() => {
                      onUpscaleImage(task, activeIndex);
                      onClose();
                    }}
                  >
                    <ArrowsOutSimple className="hidden size-4 sm:block" />
                    {isZh ? "2× 放大" : "2× Upscale"}
                    {upscalePrice ? (
                      <span className="text-[11.5px] font-normal text-muted-foreground tabular-nums">
                        {upscalePrice}
                      </span>
                    ) : null}
                  </button>
                ) : null}
              </>
            ) : null}
            {activeResult && !isKeyframe ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    data-studio-detail-canvas
                    disabled={busy}
                    className={TOOL_CLASS}
                  >
                    <ArrowUpRight className="hidden size-4 sm:block" />
                    {isZh ? "进画布" : "Canvas"}
                    <CaretDown className="size-3 text-muted-foreground" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="top" align="center">
                  <DropdownMenuItem
                    data-studio-open-canvas="design"
                    onSelect={() => onOpenCanvas(task, activeResult.mediaId, "design")}
                  >
                    {isZh ? "放进设计画布" : "Open in Design canvas"}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    data-studio-open-canvas="video"
                    onSelect={() => onOpenCanvas(task, activeResult.mediaId, "video")}
                  >
                    {isZh ? "放进视频画布" : "Open in Video canvas"}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
            {activeResult && resultCount > 1 && onDownloadAll ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" data-studio-detail-download-menu className={TOOL_CLASS}>
                    <DownloadSimple className="hidden size-4 sm:block" />
                    {isZh ? "下载" : "Download"}
                    <CaretDown className="size-3 text-muted-foreground" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="top" align="end">
                  <DropdownMenuItem onSelect={() => onDownload(task, activeIndex)}>
                    {isZh ? "下载这张" : "This image"}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    data-studio-detail-download-all
                    onSelect={() => onDownloadAll(task)}
                  >
                    {isZh ? `下载全部 ${resultCount} 张` : `All ${resultCount} images`}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : activeResult ? (
              <button
                type="button"
                className={TOOL_CLASS}
                onClick={() => onDownload(task, activeIndex)}
              >
                <DownloadSimple className="hidden size-4 sm:block" />
                {isZh ? "下载" : "Download"}
              </button>
            ) : null}
          </div>
        </div>

        <div className="flex min-h-0 flex-col border-t border-white/8 lg:border-l lg:border-t-0">
          <div className="flex items-start gap-0.5 pl-5 pr-3 pt-4 lg:pl-6">
            <div className="min-w-0 flex-1">
              <DialogTitle className="flex items-center gap-2 text-[15px] font-semibold leading-6 text-foreground">
                {isUpscale ? (
                  <ArrowsOutSimple className="size-4 shrink-0" />
                ) : (
                  <StudioModelFamilyIcon modelId={task.providerModel} size={17} />
                )}
                <span className="truncate">{title}</span>
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                {kindLabel ? `${kindLabel} · ${createdLabel}` : createdLabel}
              </DialogDescription>
            </div>
            <DropdownMenu handoffScope={task.id}>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  data-studio-detail-more
                  aria-label={isZh ? "更多操作" : "More actions"}
                  className={ICON_BUTTON_CLASS}
                >
                  <DotsThree className="size-5" weight="bold" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => void handleCopyId()}>
                  <Hash className="size-4" />
                  {isZh ? "复制任务 ID" : "Copy task ID"}
                </DropdownMenuItem>
                <DropdownMenuItem
                  data-studio-detail-delete
                  disabled={busy}
                  className="text-destructive focus:text-destructive"
                  onSelectAfterClose={() => onDelete(task.id)}
                >
                  <Trash className="size-4" />
                  {isZh ? "删除记录" : "Delete"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <button
              type="button"
              onClick={onClose}
              aria-label={isZh ? "关闭" : "Close"}
              className={ICON_BUTTON_CLASS}
            >
              <X className="size-4" />
            </button>
          </div>

          <div className="flex flex-col gap-6 px-5 py-5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:px-6 lg:[scrollbar-width:thin]">
            {prompt ? <PromptSection key={task.id} prompt={prompt} isZh={isZh} /> : null}

            {templateInput && hasTemplateInput ? (
              <Section label={isZh ? "你填的内容" : "Your input"}>
                <div className="space-y-3.5">
                  <MediaThumbs images={templateInput.images} isZh={isZh} />
                  <FieldList fields={templateInput.fields} />
                </div>
              </Section>
            ) : null}

            {mediaGroups.map((group) => (
              <Section key={group.label} label={group.label}>
                <MediaThumbs images={group.images} isZh={isZh} />
                {group.clips.length > 0 ? (
                  <p className="mt-2 text-[13px] text-foreground tabular-nums">
                    {group.clips.join(isZh ? "，" : ", ")}
                  </p>
                ) : null}
              </Section>
            ))}

            <Section label={isZh ? "参数" : "Settings"}>
              <FieldList fields={fields} />
            </Section>
          </div>

          {remixKind ? (
            <div className="sticky bottom-0 border-t border-white/8 bg-[#17171b] px-5 py-3.5 lg:static lg:border-t-0 lg:px-6 lg:pb-5">
              <button
                type="button"
                data-studio-detail-remix={remixKind}
                onClick={() => onRemix(task)}
                className="studio-cta flex h-[42px] w-full items-center justify-center gap-2 rounded-xl text-[13.5px] font-semibold focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-[#17171b]"
              >
                <Sparkle className="size-4" weight="fill" />
                {remixKind === "template"
                  ? isZh
                    ? "再用此模板"
                    : "Use this template again"
                  : isZh
                    ? "填入同款参数"
                    : "Reuse these settings"}
              </button>
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
