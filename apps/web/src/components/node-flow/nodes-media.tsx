import { CameraIcon, PlayIcon } from "@phosphor-icons/react";
import type { NodeFlowMedia, NodeFlowNode } from "@repo/shared";
import { useStore } from "@xyflow/react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { CanvasPlayerHandle } from "@/components/canvas/canvas-media-session";
import { CanvasVideoPlayer } from "@/components/canvas/canvas-video-player";
import { getMediaControlsLayout } from "@/components/canvas/media-interaction-policy";
import { zoomStable } from "@/components/canvas/media-label-view";
import { MediaPlaceholder } from "@/components/canvas/media-placeholder";
import { Button } from "@/components/ui/button";
import { type NodeFlowUIContextValue, useOptionalNodeFlowUI } from "./context";
import { NodeFlowMediaLoadError } from "./media-load-error";
import { NODE_TITLE_ICONS } from "./nodes-frame";
import { NodeFlowPrimaryImage } from "./primary-image";

export const NODE_CORNER_BUTTON =
  "nodrag nopan nowheel absolute z-20 h-8 rounded-[6px] bg-black/55 px-2.5 text-xs text-white hover:bg-black/75 hover:text-white [&_svg]:size-4";

function NodeFlowEmptyFrame({ node }: { node: NodeFlowNode }) {
  const Icon = NODE_TITLE_ICONS[node.type];
  const prompt = node.draft.prompt.trim();
  return (
    <div className="berry-media flex h-full w-full flex-col items-center justify-center gap-3 overflow-hidden rounded-xl p-4 text-center">
      <Icon size={28} className="shrink-0 opacity-50" aria-hidden />
      {prompt && (
        <p
          className="line-clamp-5 w-full break-words opacity-60"
          style={{ fontSize: `min(max(13px, ${zoomStable(11)}), 24px)`, lineHeight: 1.45 }}
        >
          {prompt}
        </p>
      )}
    </div>
  );
}

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function NodeFlowClip({
  media,
  label,
  width,
  height,
  active,
  playOnActivate = false,
  onPreview,
  onCaptureFrame,
}: {
  media: NodeFlowMedia;
  label: string;
  width: number;
  height: number;
  active: boolean;
  playOnActivate?: boolean;
  onPreview: () => void;
  onCaptureFrame?: (time: number) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const player = useRef<CanvasPlayerHandle>(null);
  const [previewing, setPreviewing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const layout = useStore(({ transform: [, , zoom] }) => {
    const visibleWidth = width * zoom;
    if (visibleWidth >= 240) return "full";
    return getMediaControlsLayout({
      visibleWidth,
      visibleHeight: height * zoom,
      coarsePointer: false,
    });
  });
  const stopPreview = () => {
    const handle = player.current;
    if (handle) handle.restore({ ...handle.read(), currentTime: 0, playing: false });
    setPreviewing(false);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new file starts without the old failure
  useEffect(() => setFailed(false), [media.url]);
  useEffect(() => {
    const handle = player.current;
    if (!active) handle?.pause();
    else if (playOnActivate) handle?.restore({ ...handle.read(), muted: false, playing: true });
  }, [active, playOnActivate]);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: hover only previews; the selected clip has keyboard controls.
    <div
      className="group/clip relative h-full w-full"
      onMouseEnter={() => {
        const handle = player.current;
        if (active || !handle || reducedMotion()) return;
        handle.restore({ ...handle.read(), muted: true, playing: true });
        setPreviewing(true);
      }}
      onMouseLeave={() => {
        if (previewing && !active) stopPreview();
        else setPreviewing(false);
      }}
      onErrorCapture={(event) => {
        if (event.target instanceof HTMLVideoElement) setFailed(true);
      }}
    >
      <div
        className="absolute inset-0 hidden group-has-[[data-video-buffering]]/clip:block"
        aria-hidden
      >
        <MediaPlaceholder
          mediaType="video"
          status="loading"
          frameWidth="100%"
          frameHeight="100%"
          zoomStable
        />
      </div>
      <CanvasVideoPlayer
        key={attempt}
        className="has-[[data-video-buffering]]:bg-transparent"
        src={media.url}
        label={label}
        durationHint={media.duration}
        playerRef={player}
        selected={active}
        hideControls={!active || layout === "toolbar"}
        compact={layout !== "full"}
        useCanvasZoomVar
        onOpenFullscreen={onPreview}
      />
      {failed && (
        <NodeFlowMediaLoadError
          message={t("results.previewFailed")}
          retryLabel={t("media.retry")}
          onRetry={() => {
            setFailed(false);
            setAttempt((value) => value + 1);
          }}
        />
      )}
      {!active && !previewing && !failed && (
        <span
          className="pointer-events-none absolute top-1/2 left-1/2 grid size-9 place-items-center rounded-full border border-white/70 bg-black/55 text-white"
          style={{ transform: "translate(-50%, -50%) scale(var(--canvas-inv-zoom, 1))" }}
          aria-hidden
        >
          <PlayIcon weight="fill" size={16} />
        </span>
      )}
      {active && layout !== "toolbar" && onCaptureFrame && (
        <Button
          type="button"
          variant="ghost"
          className={`${NODE_CORNER_BUTTON} top-2 left-2 w-8 px-0`}
          style={{ transform: "scale(var(--canvas-inv-zoom, 1))", transformOrigin: "top left" }}
          aria-label={t("media.captureFrame")}
          title={t("media.captureFrame")}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            const playback = player.current?.read();
            if (playback && playback.duration > 0) onCaptureFrame(playback.currentTime);
          }}
        >
          <CameraIcon aria-hidden />
        </Button>
      )}
    </div>
  );
}

export const NODE_OWN_CONTROLS =
  "button, input, textarea, select, a, [role='toolbar'], [role='button'], [role='slider'], [role='alert'], [contenteditable], [data-results-gallery]";

export function NodeFlowMediaContent({
  node,
  media,
  size,
  active,
  playOnActivate,
  onPreview,
  onCaptureFrame,
  onImageLoad,
}: {
  node: NodeFlowNode;
  media: NodeFlowMedia | null;
  size: { width: number; height: number };
  active: boolean;
  playOnActivate?: boolean;
  onPreview: () => void;
  onCaptureFrame?: (time: number) => void;
  onImageLoad?: NodeFlowUIContextValue["onImageLoad"];
}) {
  const { t } = useTranslation("nodeFlow");
  const ui = useOptionalNodeFlowUI();
  const lastPointerType = useRef<string | null>(null);
  if (!media) return <NodeFlowEmptyFrame node={node} />;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: media preview pointer shortcut only.
    <div
      className="relative h-full w-full overflow-hidden rounded-xl bg-muted"
      onPointerDownCapture={(event) => {
        lastPointerType.current = event.pointerType;
      }}
      onDoubleClick={(event) => {
        if (lastPointerType.current === "touch" || ui?.referencePickTarget) return;
        const { target } = event;
        if (target instanceof Element && target.closest(NODE_OWN_CONTROLS)) return;
        event.preventDefault();
        event.stopPropagation();
        onPreview();
      }}
    >
      {node.type === "image" ? (
        <NodeFlowPrimaryImage
          media={media}
          alt={node.title || t("media.image")}
          zoom={ui?.imageDisplayZoom ?? 1}
          onImageLoad={(loadedMedia, dimensions) =>
            (onImageLoad ?? ui?.onImageLoad)?.(node.id, loadedMedia, dimensions)
          }
        />
      ) : (
        <NodeFlowClip
          media={media}
          label={node.title || t("media.video")}
          width={size.width}
          height={size.height}
          active={active}
          playOnActivate={playOnActivate}
          onPreview={onPreview}
          onCaptureFrame={onCaptureFrame}
        />
      )}
    </div>
  );
}
