import {
  ArrowsInIcon,
  ArrowsOutIcon,
  PauseIcon,
  PlayIcon,
  SpeakerHighIcon,
  SpeakerSlashIcon,
} from "@phosphor-icons/react";
import { getImageModelConfig, getVideoModelConfig, type NodeFlowNode } from "@repo/shared";
import {
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { useGenerationTaskCreatedAt } from "@/hooks/use-flow-history";
import { downloadFileWithFallback } from "@/lib/download-utils";
import {
  INITIAL_MEDIA_LOAD_RETRY,
  mediaLoadFailed,
  mediaLoadRemountKey,
  mediaLoadRetried,
  mediaLoadSucceeded,
} from "@/lib/media-load-error";
import { getNodeFlowNodeSize } from "@/lib/node-flow";
import { formatHistoryDateTime } from "@/lib/node-flow-history-insert";
import { getNodeFlowDisplayMedia } from "@/lib/node-flow-result-preview";
import {
  formatNodeFlowVideoTime,
  getNodeFlowVideoProgressPercent,
  initialNodeFlowVideoControlState,
  nodeFlowVideoKeyboardAction,
  reduceNodeFlowVideoControl,
} from "@/lib/node-flow-video-controls";
import type { NodeFlowVideoControlAction } from "@/lib/node-flow-video-controls-types";
import { useNodeFlowUI } from "./context";
import { useNodeFlowDialogReturnFocus } from "./dialog-return-focus";
import { FlowIcon } from "./flow-icons";
import { NodeFlowMediaLoadError } from "./media-load-error";
import { getNodeFlowPreviewApplyAction } from "./media-preview-actions";
import { FlowTooltip } from "./reference-tooltip";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./preview.css";
import "./media-preview.css";

/** Mounts with the open dialog only, so a closed preview never looks the task up. */
export function NodeFlowTaskCreatedAt({ taskId }: { taskId: string | null | undefined }) {
  const { i18n } = useTranslation("nodeFlow");
  const createdAt = useGenerationTaskCreatedAt(taskId);
  return createdAt ? formatHistoryDateTime(createdAt, i18n.resolvedLanguage ?? i18n.language) : "";
}

export function NodeFlowMediaPreview({
  node,
  open,
  onOpenChange,
}: {
  node: NodeFlowNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const [inspecting, setInspecting] = useState(false);
  const returnFocus = useNodeFlowDialogReturnFocus(open, node.id);
  const media = getNodeFlowDisplayMedia(ui.document, node);
  const mediaUrl = media?.url;
  // A failed load stays visible (and disables Apply) until the same URL loads successfully.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [imageLoad, setImageLoad] = useState(INITIAL_MEDIA_LOAD_RETRY);
  const imageFailed = imageLoad.failed && failedUrl === mediaUrl;
  // A visible loading state covers the blank frame while a large image is still downloading.
  const [imageLoading, setImageLoading] = useState(true);
  // Last URL that already settled; guards the reset effect against a cached image whose `load`
  // event fires before the passive effect can re-arm the spinner.
  const settledImageUrl = useRef<string | null>(null);
  const [appliedMedia, setAppliedMedia] = useState<{ id: string; url: string } | null>(null);
  const applied = !!media && appliedMedia?.id === media.id && appliedMedia.url === media.url;
  const apply = getNodeFlowPreviewApplyAction(
    ui.document,
    node,
    ui.disabled || imageFailed,
    ui.onApplyResult,
  );
  const [loaded, setIntrinsic] = useState<{ url?: string; width: number; height: number } | null>(
    null,
  );
  const intrinsic = loaded?.url === mediaUrl ? loaded : null;
  useEffect(() => {
    if (!open) {
      setInspecting(false);
      setAppliedMedia(null);
    }
  }, [open]);
  useEffect(() => {
    // A different image starts from scratch; the previous URL's completion never clears it.
    if (mediaUrl === undefined || settledImageUrl.current === mediaUrl) return;
    setImageLoading(true);
  }, [mediaUrl]);
  useEffect(() => {
    if (!appliedMedia) return;
    // shortcut: confirmation lasts 2.5s; tune after source timing is measured.
    const timer = setTimeout(() => setAppliedMedia(null), 2500);
    return () => clearTimeout(timer);
  }, [appliedMedia]);
  const title = node.title || t(`media.${node.type}`);
  const size = getNodeFlowNodeSize(node);
  const runId = node.resultPreview?.runId ?? node.origin?.runId;
  const origin = ui.document.runs.find((run) => run.id === runId);
  let model = "";
  if (origin) {
    model =
      origin.request.kind === "video-edit"
        ? t(`videoTools.${origin.request.input.tool}`)
        : origin.request.kind === "image-edit"
          ? t(`aiEdit.${origin.request.operation}`)
          : origin.request.kind === "image"
            ? getImageModelConfig(origin.request.input.model).name
            : getVideoModelConfig(origin.request.input.model).name;
  }
  const width = media?.width ?? intrinsic?.width;
  const height = media?.height ?? intrinsic?.height;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        ref={nodeFlowWheelGuard}
        hideCloseButton
        className="node-flow-canvas nf-preview nodrag nopan nowheel left-0 top-0 translate-x-0 translate-y-0"
        style={
          {
            "--nf-preview-aspect": width && height ? width / height : size.width / size.height,
          } as CSSProperties
        }
        data-inspecting={inspecting || undefined}
        srTitle={title}
        srDescription={t("media.previewDescription")}
        onCloseAutoFocus={returnFocus}
        onEscapeKeyDown={(event) => {
          if (document.fullscreenElement) {
            // Native fullscreen owns the first Escape: leave it and keep the preview open.
            event.preventDefault();
            void document.exitFullscreen().catch(() => {});
            return;
          }
          if (inspecting) {
            event.preventDefault();
            setInspecting(false);
          }
        }}
      >
        <header className="nf-preview-header">
          <DialogClose asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="nf-preview-back nf-preview-button"
              aria-label={t("p1.backToCanvas")}
              title={t("p1.backToCanvas")}
            >
              <FlowIcon name="preview-back" />
            </Button>
          </DialogClose>
        </header>
        <div className="nf-preview-body">
          <main className="nf-preview-column">
            <div
              className="nf-preview-stage"
              aria-busy={(node.type === "image" && imageLoading) || undefined}
            >
              {media && node.type === "image" && (
                <>
                  <button
                    type="button"
                    className="nf-preview-frame"
                    aria-label={t(inspecting ? "zoomOut" : "zoomIn")}
                    aria-busy={imageLoading || undefined}
                    data-media-failed={imageFailed || undefined}
                    onClick={() => {
                      if (!imageFailed) setInspecting((current) => !current);
                    }}
                  >
                    <CdnImage
                      key={`${mediaLoadRemountKey(media.url, imageLoad.attempt)}-back`}
                      src={media.url}
                      alt=""
                      aria-hidden
                      draggable={false}
                      className="nf-preview-media nf-preview-media-back"
                    />
                    <CdnImage
                      key={mediaLoadRemountKey(media.url, imageLoad.attempt)}
                      src={media.url}
                      alt={title}
                      draggable={false}
                      className="nf-preview-media"
                      onError={() => {
                        settledImageUrl.current = media.url;
                        setImageLoading(false);
                        setFailedUrl(media.url);
                        setImageLoad(mediaLoadFailed);
                      }}
                      onLoad={(event) => {
                        settledImageUrl.current = media.url;
                        setImageLoading(false);
                        setFailedUrl(null);
                        setImageLoad(mediaLoadSucceeded);
                        setIntrinsic({
                          url: mediaUrl,
                          width: event.currentTarget.naturalWidth,
                          height: event.currentTarget.naturalHeight,
                        });
                      }}
                    />
                  </button>
                  {imageLoading && (
                    <div
                      className="nf-preview-media-loading"
                      role="status"
                      aria-label={t("p1.preview.loading")}
                    >
                      <span className="nf-preview-media-loading-ring" aria-hidden />
                      <span className="sr-only">{t("p1.preview.loading")}</span>
                    </div>
                  )}
                  {imageFailed && (
                    <NodeFlowMediaLoadError
                      className="nf-preview-media-error"
                      message={t("results.previewFailed")}
                      retryLabel={t("results.retry")}
                      onRetry={() => {
                        settledImageUrl.current = null;
                        setImageLoading(true);
                        setImageLoad(mediaLoadRetried);
                      }}
                    />
                  )}
                </>
              )}
              {media && node.type === "video" && (
                <VideoPreview
                  key={media.url}
                  url={media.url}
                  title={title}
                  onLoad={(width, height) => setIntrinsic({ url: mediaUrl, width, height })}
                />
              )}
            </div>
            <aside className="nf-preview-facts" aria-label={t("p1.preview.details")}>
              <dl>
                <div>
                  <dt>{t("p1.preview.resolution")}</dt>
                  <dd>{width && height ? `${width} × ${height}` : ""}</dd>
                </div>
                <div>
                  <dt>{t("model")}</dt>
                  <dd>{model}</dd>
                </div>
                <div>
                  <dt>{t("p1.preview.date")}</dt>
                  <dd>
                    <NodeFlowTaskCreatedAt taskId={origin?.taskId} />
                  </dd>
                </div>
              </dl>
            </aside>
          </main>
        </div>
        <div className="nf-preview-actions">
          {applied && (
            <output className="nf-preview-applied" aria-live="polite">
              <span>{t("p1.preview.applied")}</span>
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                {t("p1.backToCanvas")}
              </Button>
            </output>
          )}
          <FlowTooltip label={t("p1.preview.apply")} zIndex={101}>
            <span className="nf-preview-action">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="nf-preview-button"
                disabled={!apply || applied}
                aria-label={t(applied ? "p1.preview.applied" : "p1.preview.apply")}
                onClick={() => {
                  if (media && apply?.()) setAppliedMedia({ id: media.id, url: media.url });
                }}
              >
                <FlowIcon name="preview-apply" />
              </Button>
            </span>
          </FlowTooltip>
          <FlowTooltip label={t("p1.tools.download")} zIndex={101}>
            <span className="nf-preview-action">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="nf-preview-button"
                disabled={!media}
                aria-label={t("p1.tools.download")}
                onClick={() => {
                  if (media) void downloadFileWithFallback(media.url, node.title || node.id);
                }}
              >
                <FlowIcon name="preview-download" />
              </Button>
            </span>
          </FlowTooltip>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Full-screen video preview. Playback is local and read-only: the frozen control model in
 * `node-flow-video-controls` owns play/pause/seek/mute, `<video>` events feed the reducer, and
 * control interactions stop propagating so preview close/Apply/download behavior is untouched.
 */
function VideoPreview({
  url,
  title,
  onLoad,
}: {
  url: string;
  title: string;
  onLoad: (width: number, height: number) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [attempt, setAttempt] = useState(0);
  const [control, dispatch] = useReducer(
    reduceNodeFlowVideoControl,
    initialNodeFlowVideoControlState(),
  );
  const videoRef = useRef<HTMLVideoElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const seekable = control.duration > 0;
  const progress = getNodeFlowVideoProgressPercent(control);
  const timeLabel = t("videoPlayer.progress", {
    current: formatNodeFlowVideoTime(control.currentTime),
    total: formatNodeFlowVideoTime(control.duration),
  });
  useEffect(() => {
    const onChange = () => setNativeFullscreen(document.fullscreenElement === frameRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  // Escape must leave native fullscreen first and keep the preview dialog open; the second
  // Escape then reaches the dialog normally and closes it.
  useEffect(() => {
    if (!nativeFullscreen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      void document.exitFullscreen().catch(() => {});
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [nativeFullscreen]);
  const toggleNativeFullscreen = () => {
    const frame = frameRef.current;
    if (!frame) return;
    if (document.fullscreenElement === frame) {
      void document.exitFullscreen().catch(() => {});
      return;
    }
    void frame.requestFullscreen().catch(() => {});
  };
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (control.playing && video.paused) {
      void video.play().catch(() => dispatch({ type: "pause" }));
    } else if (!control.playing && !video.paused) {
      video.pause();
    }
  }, [control.playing]);
  const syncTime = (video: HTMLVideoElement) =>
    dispatch({ type: "time", currentTime: video.currentTime, duration: video.duration });
  const runControlAction = (action: NodeFlowVideoControlAction) => {
    if (action.type === "seekBy" || action.type === "seekTo") {
      // Seek through the model first so the element and the displayed state stay clamped together.
      const next = reduceNodeFlowVideoControl(control, action);
      dispatch(action);
      if (videoRef.current) videoRef.current.currentTime = next.currentTime;
      return;
    }
    dispatch(action);
  };
  const handleKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    // Only the video itself owns the shortcuts; control buttons and the seek range keep their
    // native keyboard behavior (Space activation / arrow stepping) because keydown from them is
    // not handled here.
    if (event.target !== event.currentTarget) return;
    // KeyboardEvent.key never carries modifiers; the model expects the Shift combo string.
    const key = event.shiftKey ? `Shift+${event.key}` : event.key;
    const action = nodeFlowVideoKeyboardAction(key, control);
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    runControlAction(action);
  };
  return (
    <div
      ref={frameRef}
      className="nf-preview-frame nf-preview-video"
      data-native-fullscreen={nativeFullscreen || undefined}
      aria-busy={status === "loading"}
    >
      <video
        ref={videoRef}
        key={attempt}
        src={url}
        autoPlay
        playsInline
        muted={control.muted}
        preload="auto"
        className="nf-preview-media"
        aria-label={title}
        tabIndex={0}
        onClick={() => videoRef.current?.focus()}
        onKeyDown={handleKeyDown}
        onLoadedMetadata={(event) => {
          onLoad(event.currentTarget.videoWidth, event.currentTarget.videoHeight);
          syncTime(event.currentTarget);
        }}
        onDurationChange={(event) => syncTime(event.currentTarget)}
        onTimeUpdate={(event) => syncTime(event.currentTarget)}
        onPlay={() => dispatch({ type: "play" })}
        onPause={() => dispatch({ type: "pause" })}
        onEnded={() => dispatch({ type: "pause" })}
        onLoadedData={() => setStatus("ready")}
        onCanPlay={() => setStatus("ready")}
        onPlaying={() => setStatus("ready")}
        onWaiting={() => setStatus("loading")}
        onError={() => setStatus("failed")}
      >
        <track kind="captions" />
      </video>
      <div
        className="nf-preview-video-controls nodrag nopan nowheel"
        role="toolbar"
        aria-label={t("videoPlayer.keyboardHint")}
        onKeyDown={handleKeyDown}
        onClick={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="nf-preview-video-button"
          aria-label={t(control.playing ? "videoPlayer.pause" : "videoPlayer.play")}
          title={t(control.playing ? "videoPlayer.pause" : "videoPlayer.play")}
          onClick={() => dispatch({ type: "toggle" })}
        >
          {control.playing ? <PauseIcon aria-hidden /> : <PlayIcon aria-hidden />}
        </Button>
        <input
          type="range"
          className="nf-preview-video-seek"
          aria-label={t("videoPlayer.seek")}
          aria-valuetext={timeLabel}
          min={0}
          max={seekable ? control.duration : 0}
          step={0.1}
          value={seekable ? Math.min(control.currentTime, control.duration) : 0}
          disabled={!seekable}
          style={{ "--nf-video-progress": `${progress}%` } as CSSProperties}
          onChange={(event) =>
            runControlAction({ type: "seekTo", time: event.currentTarget.valueAsNumber })
          }
        />
        <span className="nf-preview-video-time">{timeLabel}</span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="nf-preview-video-button"
          aria-label={t(control.muted ? "videoPlayer.unmute" : "videoPlayer.mute")}
          title={t(control.muted ? "videoPlayer.unmute" : "videoPlayer.mute")}
          onClick={() => dispatch({ type: "setMuted", muted: !control.muted })}
        >
          {control.muted ? <SpeakerSlashIcon aria-hidden /> : <SpeakerHighIcon aria-hidden />}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="nf-preview-video-button"
          aria-label={t(
            nativeFullscreen ? "videoPlayer.exitNativeFullscreen" : "videoPlayer.nativeFullscreen",
          )}
          title={t(
            nativeFullscreen ? "videoPlayer.exitNativeFullscreen" : "videoPlayer.nativeFullscreen",
          )}
          onClick={toggleNativeFullscreen}
        >
          {nativeFullscreen ? <ArrowsInIcon aria-hidden /> : <ArrowsOutIcon aria-hidden />}
        </Button>
      </div>
      {status === "loading" && (
        <div className="nf-preview-video-status" role="status">
          {t("loading")}
        </div>
      )}
      {status === "failed" && (
        <div className="nf-preview-video-status" role="alert">
          <p>{t("results.previewFailed")}</p>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setStatus("loading");
              setAttempt((current) => current + 1);
            }}
          >
            {t("results.retry")}
          </Button>
        </div>
      )}
    </div>
  );
}
