import { Check, Images, SpinnerGap, UploadSimple } from "@phosphor-icons/react";
import { klingLongImageReferenceIssue } from "@repo/shared";
import {
  cloneElement,
  isValidElement,
  type MouseEventHandler,
  type ReactElement,
  useEffect,
  useRef,
  useState,
} from "react";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { MarketingToolTaskSummary } from "@/site/lib/marketing-tools-api";
import type { StudioMediaFact } from "./studio-api";
import { resolveStudioModelDisplayName, type StudioLocale } from "./studio-models";
import type { LocalImageMetadata } from "./studio-upload-helper";

export interface StudioGeneratedImageItem {
  key: string;
  taskId: string;
  mediaId: string;
  url: string;
  mimeType?: string;
  width?: number;
  height?: number;
  fileSize?: number;
  modelId: string;
  modelName: string;
  createdAt: string;
}

function inferExtensionMimeType(
  url: string,
): "image/png" | "image/jpeg" | "image/webp" | "unsupported" | "" {
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    const match = /\.([a-z0-9]+)$/i.exec(pathname);
    const ext = match?.[1] ?? "";
    if (!ext) return "";
    if (ext === "png") return "image/png";
    if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
    if (ext === "webp") return "image/webp";
    return "unsupported";
  } catch {
    return "";
  }
}

export function inferStudioImageMimeType(url: string, mimeType?: string): string {
  const extMime = inferExtensionMimeType(url);
  if (typeof mimeType === "string" && mimeType.trim().length > 0) {
    const raw = mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
    const normalized = raw === "image/jpg" ? "image/jpeg" : raw;
    if (!normalized.startsWith("image/")) return "";
    if (extMime === "unsupported") return "";
    if (extMime && extMime !== normalized) return "";
    return normalized;
  }
  return extMime === "unsupported" ? "" : extMime;
}

export function buildStudioHistoryImageMeta(
  item: Pick<StudioGeneratedImageItem, "url" | "mimeType" | "width" | "height" | "fileSize">,
): LocalImageMetadata | undefined {
  const mimeType = inferStudioImageMimeType(item.url, item.mimeType);
  if (
    !mimeType ||
    !item.width ||
    !item.height ||
    item.width <= 0 ||
    item.height <= 0 ||
    typeof item.fileSize !== "number" ||
    !Number.isFinite(item.fileSize) ||
    item.fileSize <= 0
  ) {
    return undefined;
  }
  return {
    width: item.width,
    height: item.height,
    mimeType,
    fileSize: item.fileSize,
  };
}

export function isStudioImageKlingLongImageCompatible(item: StudioGeneratedImageItem): boolean {
  const meta = buildStudioHistoryImageMeta(item);
  if (!meta) return false;
  return !klingLongImageReferenceIssue(meta);
}

export function extractStudioGeneratedImages(
  tasks: readonly MarketingToolTaskSummary[],
  mediaFacts?: Readonly<Record<string, StudioMediaFact>>,
): StudioGeneratedImageItem[] {
  const seen = new Set<string>();
  const items: StudioGeneratedImageItem[] = [];
  for (const task of tasks) {
    if (task.status !== "succeeded") continue;
    for (const result of task.results ?? []) {
      if (result.mediaType !== "image") continue;
      if (!result.url || seen.has(result.url)) continue;
      seen.add(result.url);
      const fact = mediaFacts?.[result.mediaId];
      items.push({
        key: `${task.id}:${result.mediaId}`,
        taskId: task.id,
        mediaId: result.mediaId,
        url: result.url,
        mimeType: fact?.mimeType ?? result.mimeType,
        width: fact?.width ?? result.width,
        height: fact?.height ?? result.height,
        fileSize: fact?.fileSize,
        modelId: task.providerModel,
        modelName: resolveStudioModelDisplayName(task.providerModel),
        createdAt: task.createdAt,
      });
    }
  }
  return items;
}

interface StudioSlotSourcePopoverProps {
  locale: StudioLocale;
  isAuthenticated: boolean;
  historyImages: readonly StudioGeneratedImageItem[];
  hasMoreHistory: boolean;
  loadingMoreHistory: boolean;
  onLoadMoreHistory: () => void;
  maxPickCount: number;
  requireKlingLongImageCompatible?: boolean;
  title: string;
  onRequestLocalUpload: () => void;
  onPickHistoryImages: (items: StudioGeneratedImageItem[]) => void;
  children: ReactElement<{ onClick?: MouseEventHandler<HTMLElement> }>;
}

export function StudioSlotSourcePopover({
  locale,
  isAuthenticated,
  historyImages,
  hasMoreHistory,
  loadingMoreHistory,
  onLoadMoreHistory,
  maxPickCount,
  requireKlingLongImageCompatible = false,
  title,
  onRequestLocalUpload,
  onPickHistoryImages,
  children,
}: StudioSlotSourcePopoverProps) {
  const isZh = locale === "zh-CN";
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const triggerElRef = useRef<HTMLElement | null>(null);

  if (!isAuthenticated) {
    if (!isValidElement<{ onClick?: MouseEventHandler<HTMLElement> }>(children)) {
      return children;
    }
    return cloneElement(children, {
      onClick: (event) => {
        children.props.onClick?.(event);
        if (!event.defaultPrevented) onRequestLocalUpload();
      },
    });
  }

  const recentItems = (
    requireKlingLongImageCompatible
      ? historyImages.filter(isStudioImageKlingLongImageCompatible)
      : historyImages
  ).slice(0, 6);

  return (
    <>
      <Popover
        open={popoverOpen}
        onOpenChange={(next) => {
          if (
            next &&
            !triggerElRef.current &&
            typeof document !== "undefined" &&
            document.activeElement instanceof HTMLElement &&
            document.activeElement !== document.body &&
            document.activeElement !== document.documentElement
          ) {
            triggerElRef.current = document.activeElement;
          }
          setPopoverOpen(next);
        }}
      >
        <PopoverTrigger
          asChild
          onPointerDown={(event) => {
            if (event.currentTarget instanceof HTMLElement) {
              triggerElRef.current = event.currentTarget;
            }
          }}
          onClick={(event) => {
            if (event.currentTarget instanceof HTMLElement) {
              triggerElRef.current = event.currentTarget;
            }
          }}
          onFocus={(event) => {
            if (event.currentTarget instanceof HTMLElement) {
              triggerElRef.current = event.currentTarget;
            }
          }}
        >
          {children}
        </PopoverTrigger>
        <PopoverContent
          side="top"
          align="start"
          sideOffset={10}
          collisionPadding={12}
          data-studio-source-popover
          className="w-[min(288px,calc(100vw-1.5rem))] rounded-2xl border border-border/80 bg-popover p-2.5 text-popover-foreground shadow-[0_24px_60px_-16px_rgba(0,0,0,0.45)] dark:border-white/14 dark:bg-[#1f1f24] dark:shadow-[0_24px_60px_-16px_rgba(0,0,0,0.88)]"
        >
          <p className="px-1.5 pb-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            {title}
          </p>

          <button
            type="button"
            data-studio-source-local
            onClick={() => {
              setPopoverOpen(false);
              onRequestLocalUpload();
            }}
            className="flex w-full items-center gap-2.5 rounded-xl border border-border/60 bg-muted/40 px-3 py-2 text-left text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-primary/10 dark:border-white/10 dark:bg-white/[0.04]"
          >
            <UploadSimple className="size-4 shrink-0 text-primary" />
            <span className="truncate">{isZh ? "上传本地图片" : "Upload from device"}</span>
          </button>

          {recentItems.length > 0 ? (
            <div className="mt-2.5 space-y-1.5">
              <p className="px-1.5 text-[10.5px] font-medium text-muted-foreground">
                {isZh ? "最近生成的成图" : "Recent Studio images"}
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {recentItems.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    data-studio-quick-pick={item.mediaId}
                    onClick={() => {
                      setPopoverOpen(false);
                      onPickHistoryImages([item]);
                    }}
                    title={item.modelName}
                    className="group relative aspect-square overflow-hidden rounded-lg border border-border/60 bg-black/40 transition-all hover:border-primary focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring dark:border-white/10"
                  >
                    <CdnImage
                      src={item.url}
                      alt={item.modelName}
                      className="size-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <button
            type="button"
            data-studio-source-library
            onClick={() => {
              setPopoverOpen(false);
              setDialogOpen(true);
            }}
            className="mt-2 flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-foreground/85 transition-colors hover:bg-accent/70 hover:text-foreground dark:hover:bg-white/[0.07]"
          >
            <span className="inline-flex items-center gap-2">
              <Images className="size-4 shrink-0 text-muted-foreground" />
              <span>{isZh ? "从工作台图库选择…" : "Browse Studio library…"}</span>
            </span>
            {historyImages.length > 0 ? (
              <span className="text-[10.5px] text-muted-foreground tabular-nums">
                {historyImages.length}
                {hasMoreHistory ? "+" : ""}
              </span>
            ) : null}
          </button>
        </PopoverContent>
      </Popover>

      <StudioImagePickerDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        locale={locale}
        title={title}
        items={historyImages}
        hasMoreHistory={hasMoreHistory}
        loadingMoreHistory={loadingMoreHistory}
        onLoadMoreHistory={onLoadMoreHistory}
        maxPickCount={maxPickCount}
        requireKlingLongImageCompatible={requireKlingLongImageCompatible}
        restoreFocusTo={triggerElRef}
        onRequestLocalUpload={() => {
          setDialogOpen(false);
          onRequestLocalUpload();
        }}
        onConfirm={(selected) => {
          setDialogOpen(false);
          onPickHistoryImages(selected);
        }}
      />
    </>
  );
}

interface StudioImagePickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  locale: StudioLocale;
  title: string;
  items: readonly StudioGeneratedImageItem[];
  hasMoreHistory: boolean;
  loadingMoreHistory: boolean;
  onLoadMoreHistory: () => void;
  maxPickCount: number;
  requireKlingLongImageCompatible?: boolean;
  restoreFocusTo?: { current: HTMLElement | null };
  onRequestLocalUpload: () => void;
  onConfirm: (selected: StudioGeneratedImageItem[]) => void;
}

const MAX_AUTO_FETCH_PAGES = 8;

export function StudioImagePickerDialog({
  open,
  onOpenChange,
  locale,
  title,
  items,
  hasMoreHistory,
  loadingMoreHistory,
  onLoadMoreHistory,
  maxPickCount,
  requireKlingLongImageCompatible = false,
  restoreFocusTo,
  onRequestLocalUpload,
  onConfirm,
}: StudioImagePickerDialogProps) {
  const isZh = locale === "zh-CN";
  const multiSelect = maxPickCount > 1;
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [sentinelEl, setSentinelEl] = useState<HTMLDivElement | null>(null);
  const autoFetchCountRef = useRef(0);
  const inFlightRequestRef = useRef(false);
  const prevLoadingRef = useRef(false);

  useEffect(() => {
    if (!open) {
      setSelectedKeys([]);
      autoFetchCountRef.current = 0;
      inFlightRequestRef.current = false;
      prevLoadingRef.current = false;
    }
  }, [open]);

  useEffect(() => {
    setSelectedKeys((prev) => {
      if (prev.length === 0) return prev;
      const itemByKey = new Map(items.map((item) => [item.key, item]));
      const next = prev
        .filter((key) => {
          const item = itemByKey.get(key);
          if (!item) return false;
          return !requireKlingLongImageCompatible || isStudioImageKlingLongImageCompatible(item);
        })
        .slice(0, maxPickCount);
      if (next.length === prev.length && next.every((key, idx) => key === prev[idx])) {
        return prev;
      }
      return next;
    });
  }, [items, maxPickCount, requireKlingLongImageCompatible]);

  useEffect(() => {
    if (!open) return;
    const justFinished = prevLoadingRef.current && !loadingMoreHistory;
    prevLoadingRef.current = loadingMoreHistory;
    if (justFinished) {
      inFlightRequestRef.current = false;
    }
    if (
      !loadingMoreHistory &&
      !inFlightRequestRef.current &&
      hasMoreHistory &&
      items.length < 20 &&
      autoFetchCountRef.current < MAX_AUTO_FETCH_PAGES
    ) {
      inFlightRequestRef.current = true;
      autoFetchCountRef.current += 1;
      onLoadMoreHistory();
    }
  }, [open, items.length, hasMoreHistory, loadingMoreHistory, onLoadMoreHistory]);

  useEffect(() => {
    if (!open || !hasMoreHistory || loadingMoreHistory) return;
    if (!sentinelEl || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        if (inFlightRequestRef.current || autoFetchCountRef.current >= MAX_AUTO_FETCH_PAGES) {
          return;
        }
        inFlightRequestRef.current = true;
        autoFetchCountRef.current += 1;
        onLoadMoreHistory();
      },
      { rootMargin: "160px" },
    );
    observer.observe(sentinelEl);
    return () => observer.disconnect();
  }, [open, hasMoreHistory, loadingMoreHistory, onLoadMoreHistory, sentinelEl]);

  const selectedItems = selectedKeys
    .map((key) => items.find((item) => item.key === key))
    .filter((item): item is StudioGeneratedImageItem => {
      if (!item) return false;
      return !requireKlingLongImageCompatible || isStudioImageKlingLongImageCompatible(item);
    })
    .slice(0, maxPickCount);

  const handleToggleItem = (item: StudioGeneratedImageItem) => {
    const compatible =
      !requireKlingLongImageCompatible || isStudioImageKlingLongImageCompatible(item);
    if (!compatible) return;
    if (!multiSelect) {
      onConfirm([item]);
      return;
    }
    setSelectedKeys((prev) => {
      const validPrev = prev.filter((key) =>
        items.some(
          (candidate) =>
            candidate.key === key &&
            (!requireKlingLongImageCompatible || isStudioImageKlingLongImageCompatible(candidate)),
        ),
      );
      if (validPrev.includes(item.key)) return validPrev.filter((k) => k !== item.key);
      if (validPrev.length >= maxPickCount) return validPrev;
      return [...validPrev, item.key];
    });
  };

  const handleManualLoadMore = () => {
    if (loadingMoreHistory || inFlightRequestRef.current || !hasMoreHistory) return;
    inFlightRequestRef.current = true;
    onLoadMoreHistory();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-studio-image-picker-dialog
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const target = restoreFocusTo?.current;
          if (
            target?.isConnected &&
            target !== document.body &&
            target !== document.documentElement
          ) {
            target.focus({ preventScroll: true });
            return;
          }
          document
            .querySelector<HTMLElement>("[data-studio-prompt-input]")
            ?.focus({ preventScroll: true });
        }}
        className="flex max-h-[85dvh] w-[calc(100%-1.5rem)] max-w-3xl flex-col gap-0 overflow-hidden rounded-2xl border border-border bg-dialog p-0 text-foreground"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border/70 px-5 py-4 pr-12">
          <div>
            <DialogTitle className="text-base font-semibold">{title}</DialogTitle>
            <DialogDescription className="mt-1 text-xs text-muted-foreground">
              {requireKlingLongImageCompatible
                ? isZh
                  ? "Kling 长图仅支持 JPG/PNG（边长 ≥300px，比例 2:5–5:2），不兼容图片已自动置灰。"
                  : "Kling Long Image requires JPG/PNG (≥300px, 2:5–5:2); incompatible images are disabled."
                : multiSelect
                  ? isZh
                    ? `最多可选 ${maxPickCount} 张，点击即可直接复用（无需重新上传）。`
                    : `Select up to ${maxPickCount} images to attach instantly without re-uploading.`
                  : isZh
                    ? "点击任意一张工作台成图即可直接设为当前槽位。"
                    : "Click any generated image to attach it instantly."}
            </DialogDescription>
          </div>
        </div>

        <div className="min-h-[260px] flex-1 overflow-y-auto p-4 sm:p-5">
          {items.length === 0 ? (
            <div className="flex h-full min-h-[220px] flex-col items-center justify-center gap-3 text-center">
              {loadingMoreHistory ? (
                <>
                  <SpinnerGap className="size-6 animate-spin text-primary" />
                  <p className="text-xs text-muted-foreground">
                    {isZh ? "正在查找工作台历史成图…" : "Loading your Studio images…"}
                  </p>
                </>
              ) : (
                <>
                  <Images className="size-8 text-muted-foreground/70" />
                  <p className="text-sm font-medium text-foreground">
                    {isZh ? "还没有可用的工作台成图" : "No Studio images yet"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {hasMoreHistory
                      ? isZh
                        ? "最近几页历史主要是视频任务，可以继续查找更早的记录或上传本地图片。"
                        : "Recent history pages contain videos — load older records or upload from your device."
                      : isZh
                        ? "先上传本地图片，或者在工作台生成图片后再来直接复用。"
                        : "Upload from your device or generate images in Studio to reuse them here."}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                    {hasMoreHistory ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        data-studio-picker-load-more-empty
                        onClick={handleManualLoadMore}
                        className="gap-1.5 text-xs"
                      >
                        {isZh ? "继续查找更早的历史记录" : "Load older history"}
                      </Button>
                    ) : null}
                    <Button size="sm" onClick={onRequestLocalUpload} className="gap-1.5 text-xs">
                      <UploadSimple className="size-3.5" />
                      {isZh ? "上传本地图片" : "Upload from device"}
                    </Button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5">
                {items.map((item) => {
                  const selectedIdx = selectedKeys.indexOf(item.key);
                  const isSelected = selectedIdx >= 0;
                  const compatible =
                    !requireKlingLongImageCompatible || isStudioImageKlingLongImageCompatible(item);
                  const selectionFull =
                    multiSelect && !isSelected && selectedItems.length >= maxPickCount;
                  const disabled = !compatible || selectionFull;

                  return (
                    <button
                      key={item.key}
                      type="button"
                      disabled={disabled}
                      data-studio-picker-item={item.mediaId}
                      aria-pressed={multiSelect ? isSelected : undefined}
                      onClick={() => handleToggleItem(item)}
                      className={cn(
                        "group relative aspect-[3/4] overflow-hidden rounded-xl border bg-black/40 text-left transition-all focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                        isSelected
                          ? "border-primary ring-2 ring-primary/40"
                          : "border-border/70 hover:border-primary/60",
                        disabled && "cursor-not-allowed opacity-45 hover:border-border/70",
                      )}
                    >
                      <CdnImage
                        src={item.url}
                        alt={item.modelName}
                        className="size-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent px-2 pb-1.5 pt-5">
                        <p className="truncate text-[10px] font-medium text-white/90">
                          {item.modelName}
                        </p>
                      </div>
                      {!compatible ? (
                        <span className="absolute left-1.5 top-1.5 rounded-full bg-black/75 px-1.5 py-0.5 text-[9.5px] font-medium text-white/90">
                          {isZh ? "格式不兼容" : "Incompatible"}
                        </span>
                      ) : isSelected ? (
                        <span className="absolute right-1.5 top-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground shadow">
                          {multiSelect ? (
                            selectedIdx + 1
                          ) : (
                            <Check className="size-3" weight="bold" />
                          )}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              {hasMoreHistory ? (
                <div ref={setSentinelEl} className="mt-4 flex justify-center">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={loadingMoreHistory}
                    onClick={handleManualLoadMore}
                    className="h-8 gap-1.5 text-xs"
                  >
                    {loadingMoreHistory ? <SpinnerGap className="size-3.5 animate-spin" /> : null}
                    {isZh ? "加载更多历史图片" : "Load more images"}
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 px-5 py-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRequestLocalUpload}
            className="h-8 gap-1.5 text-xs"
          >
            <UploadSimple className="size-3.5" />
            {isZh ? "改为上传本地图片" : "Upload from device instead"}
          </Button>
          {multiSelect ? (
            <Button
              type="button"
              size="sm"
              disabled={selectedItems.length === 0}
              data-studio-picker-confirm
              onClick={() => onConfirm(selectedItems)}
              className="h-8 gap-1.5 px-4 text-xs font-semibold"
            >
              {isZh
                ? `确认添加 (${selectedItems.length}/${maxPickCount})`
                : `Add selected (${selectedItems.length}/${maxPickCount})`}
            </Button>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
