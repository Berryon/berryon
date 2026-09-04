import { CdnMediaPreview } from "@/components/common/optimized-cdn-image";
import { cn } from "@/lib/utils";
import { CheckIcon, FilmSlateIcon, ImageIcon } from "@phosphor-icons/react";
import type { GenerationTaskSummary } from "@repo/shared";
import type { WheelEvent } from "react";
import { useTranslation } from "react-i18next";
import type { TaskSelectionConfig } from "./task-center-types";
import type { TaskResult } from "./task-center-types";
import {
  getTaskResultAspectRatio,
  shouldPreventHorizontalSwipeNavigation,
} from "./task-center-utils";

function preventHorizontalSwipeNavigation(event: WheelEvent<HTMLElement>) {
  if (shouldPreventHorizontalSwipeNavigation(event.deltaX, event.deltaY)) {
    event.preventDefault();
  }
}

export function TaskMediaStrip({
  task,
  taskId,
  results,
  selectedMediaId,
  selection,
  onSelectMedia,
}: {
  task: Pick<GenerationTaskSummary, "requestPayload">;
  taskId: string;
  results: TaskResult[];
  selectedMediaId: string | null;
  selection?: TaskSelectionConfig;
  onSelectMedia: (taskId: string, mediaId: string) => void;
}) {
  const { t } = useTranslation("canvas");

  if (results.length === 0) {
    return null;
  }

  return (
    <div
      className="flex min-w-0 gap-2 overflow-x-auto overscroll-x-contain pb-1"
      onWheel={preventHorizontalSwipeNavigation}
    >
      {results.map((result, index) => {
        const isSelectedForAction = selectedMediaId === result.mediaId;
        const isSelectedForPublish =
          selection?.selectedAssets.some((asset) => asset.mediaId === result.mediaId) ?? false;
        const Icon = result.mediaType === "video" ? FilmSlateIcon : ImageIcon;
        const aspectRatio = getTaskResultAspectRatio(task, result);

        return (
          <div
            key={result.mediaId}
            className={cn(
              "group relative h-24 shrink-0 overflow-hidden rounded-lg border bg-muted/30 transition-colors",
              isSelectedForAction
                ? "border-foreground"
                : "border-border/70 hover:border-foreground/50",
            )}
            style={{ aspectRatio }}
          >
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onSelectMedia(taskId, result.mediaId);
              }}
              onKeyDown={(event) => event.stopPropagation()}
              aria-label={t("rail.taskCenter.selectResult", { index: index + 1 })}
              className="h-full w-full"
            >
              <CdnMediaPreview
                src={result.url}
                mediaType={result.mediaType}
                imagePreset="thumb"
                videoPreset="thumb"
                alt=""
                className="h-full w-full object-contain"
                loading="lazy"
                decoding="async"
              />
            </button>
            <span className="pointer-events-none absolute left-2 top-2 inline-flex h-5 items-center gap-1 rounded-full bg-background/80 px-1.5 text-[10px] font-medium text-foreground backdrop-blur-sm">
              <Icon className="h-3 w-3" aria-hidden="true" />
              {index + 1}
            </span>
            {selection?.enabled ? (
              <button
                type="button"
                aria-pressed={isSelectedForPublish}
                aria-label={t("publish.selectMedia", { index: index + 1 })}
                onClick={(event) => {
                  event.stopPropagation();
                  selection.onToggleAsset(taskId, result.mediaId);
                }}
                onKeyDown={(event) => event.stopPropagation()}
                className={cn(
                  "absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full border backdrop-blur-sm transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                  isSelectedForPublish
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border/80 bg-background/70 text-transparent hover:text-foreground",
                )}
              >
                <CheckIcon className="h-3.5 w-3.5" weight="bold" />
              </button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
