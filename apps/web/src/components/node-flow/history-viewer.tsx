import { ArrowSquareOutIcon, PlusIcon } from "@phosphor-icons/react";
import type { GenerationTaskResult } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { ImagePreviewView } from "@/components/canvas/image-preview-view";
import { VideoPreviewView } from "@/components/canvas/video-preview-view";
import { Button } from "@/components/ui/button";

export interface NodeFlowHistoryViewerProps {
  result: GenerationTaskResult;
  title: string;
  /** Requested video duration in seconds, when the task recorded one. */
  durationHint?: number | null;
  inserted: boolean;
  insertDisabled: boolean;
  onInsert: () => void;
  onClose: () => void;
  /** The thumbnail that opened the viewer; focus returns to it on close. */
  returnFocusTo: HTMLElement | null;
}

/**
 * In-app viewer for one history result. It is the design canvas's own preview (zoomable image,
 * play/pause + fullscreen video, download, Esc to close) mounted without the tldraw editor, plus
 * the actions that only make sense for a history item.
 */
export default function NodeFlowHistoryViewer(props: NodeFlowHistoryViewerProps) {
  const { t } = useTranslation("nodeFlow");
  const { result } = props;
  const actions = (
    <div className="flex items-center gap-1">
      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={props.insertDisabled || props.inserted}
        onClick={props.onInsert}
      >
        <PlusIcon aria-hidden="true" />
        {props.inserted ? t("history.inserted") : t("history.insert")}
      </Button>
      <Button asChild variant="ghost" size="sm">
        <a href={result.url} target="_blank" rel="noreferrer">
          <ArrowSquareOutIcon aria-hidden="true" />
          {t("history.openOriginal")}
        </a>
      </Button>
    </div>
  );
  if (result.mediaType === "video") {
    return (
      <VideoPreviewView
        src={result.url}
        poster={result.coverUrl}
        label={props.title}
        durationHint={props.durationHint ?? undefined}
        returnFocusTo={props.returnFocusTo}
        onClose={props.onClose}
        actions={actions}
      />
    );
  }
  return (
    <ImagePreviewView
      src={result.url}
      alt={props.title}
      returnFocusTo={props.returnFocusTo}
      onClose={props.onClose}
      actions={actions}
    />
  );
}
