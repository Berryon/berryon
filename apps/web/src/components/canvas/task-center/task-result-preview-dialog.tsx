import { CdnImage } from "@/components/common/cdn-image";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import {
  CaretLeftIcon,
  CaretRightIcon,
  DownloadSimpleIcon,
  ImageIcon,
  PushPinIcon,
  VideoCameraIcon,
  XIcon,
} from "@phosphor-icons/react";
import { type ReactNode, useEffect } from "react";
import { useTranslation } from "react-i18next";
import type { TaskResult } from "./task-center-types";
import { getAdjacentTaskResult } from "./task-center-utils";

export function TaskResultPreviewDialog({
  open,
  results,
  selectedMediaId,
  onOpenChange,
  onSelectMedia,
  onDownload,
  onPlace,
  isPlacing = false,
  emptyState,
}: {
  open: boolean;
  results: TaskResult[];
  selectedMediaId: string | null;
  onOpenChange: (open: boolean) => void;
  onSelectMedia: (mediaId: string) => void;
  onDownload: (result: TaskResult, index: number) => void;
  onPlace?: (result: TaskResult, index: number) => void;
  isPlacing?: boolean;
  emptyState?: ReactNode;
}) {
  const { t } = useTranslation("canvas");
  const result =
    results.find((candidate) => candidate.mediaId === selectedMediaId) ?? results[0] ?? null;
  const resultIndex = result
    ? results.findIndex((candidate) => candidate.mediaId === result.mediaId)
    : -1;
  const ResultIcon = result?.mediaType === "video" ? VideoCameraIcon : ImageIcon;

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      onOpenChange(false);
    };

    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, [onOpenChange, open]);

  const setAdjacent = (direction: "next" | "previous") => {
    if (!result) return;
    const adjacent = getAdjacentTaskResult({ results }, result.mediaId, direction);
    if (adjacent) onSelectMedia(adjacent.mediaId);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hideCloseButton
        srTitle={t("rail.preview.a11yTitle")}
        srDescription={t("rail.preview.a11yDescription")}
        onKeyDownCapture={(event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          event.stopPropagation();
          onOpenChange(false);
        }}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          onOpenChange(false);
        }}
        style={{ zIndex: 500 }}
        className="left-0 top-0 flex h-dvh w-dvw max-w-none translate-x-0 translate-y-0 items-center justify-center overflow-hidden border-0 bg-transparent p-0 text-foreground shadow-none sm:rounded-none sm:max-w-none"
      >
        <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-8 py-6 sm:px-12 sm:py-8">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label={t("rail.preview.close")}
            className="absolute right-6 top-6 z-20 flex h-10 w-10 items-center justify-center rounded-xl bg-background/85 text-foreground shadow-lg backdrop-blur-sm transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          >
            <XIcon className="h-4 w-4" />
          </button>
          {results.length > 1 ? (
            <>
              <button
                type="button"
                onClick={() => setAdjacent("previous")}
                aria-label={t("rail.preview.previous")}
                className="absolute left-6 top-1/2 z-20 flex h-14 w-12 -translate-y-1/2 items-center justify-center rounded-2xl bg-background/80 text-foreground shadow-lg backdrop-blur-sm transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              >
                <CaretLeftIcon className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setAdjacent("next")}
                aria-label={t("rail.preview.next")}
                className="absolute right-6 top-1/2 z-20 flex h-14 w-12 -translate-y-1/2 items-center justify-center rounded-2xl bg-background/80 text-foreground shadow-lg backdrop-blur-sm transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              >
                <CaretRightIcon className="h-5 w-5" />
              </button>
            </>
          ) : null}
          {result ? (
            <div className="relative flex h-full w-full items-center justify-center">
              <div className="absolute left-4 top-4 z-20 inline-flex h-10 min-w-16 items-center justify-center gap-2 rounded-xl bg-background/85 px-3 text-sm font-medium text-foreground shadow-lg backdrop-blur-sm">
                <ResultIcon className="h-4 w-4" />
                {Math.max(0, resultIndex) + 1}
              </div>
              <div className="absolute left-1/2 top-4 z-20 flex -translate-x-1/2 gap-1 rounded-2xl bg-background/90 p-2 shadow-xl backdrop-blur-sm">
                <button
                  type="button"
                  onClick={() => onDownload(result, Math.max(0, resultIndex))}
                  aria-label={t("rail.preview.download")}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-foreground transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <DownloadSimpleIcon className="h-5 w-5" />
                </button>
                {onPlace ? (
                  <button
                    type="button"
                    onClick={() => onPlace(result, Math.max(0, resultIndex))}
                    disabled={isPlacing}
                    aria-label={t("rail.preview.placeOnCanvas")}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-foreground transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <PushPinIcon className="h-5 w-5" />
                  </button>
                ) : null}
              </div>
              {result.mediaType === "video" ? (
                // biome-ignore lint/a11y/useMediaCaption: user-generated AI video has no caption track
                <video
                  src={result.url}
                  controls
                  className="h-full w-full object-contain"
                  crossOrigin="anonymous"
                />
              ) : (
                <CdnImage src={result.url} alt="" className="h-full w-full object-contain" />
              )}
            </div>
          ) : (
            emptyState
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
