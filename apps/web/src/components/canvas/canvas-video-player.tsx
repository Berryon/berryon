import {
  ArrowsInIcon,
  ArrowsOutSimpleIcon,
  PauseIcon,
  PlayIcon,
  SpeakerHighIcon,
  SpeakerSlashIcon,
} from "@phosphor-icons/react";
import {
  type CSSProperties,
  type Ref,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  formatNodeFlowVideoTime,
  nodeFlowVideoKeyboardAction,
} from "@/lib/node-flow-video-controls";
import { cn } from "@/lib/utils";
import type { CanvasPlaybackSnapshot, CanvasPlayerHandle } from "./canvas-media-session";
import { useCanvasVideoPlayback } from "./use-canvas-video-playback";

export interface CanvasVideoPlayerProps {
  src: string;
  poster?: string | null;
  label: string;
  durationHint?: number;
  variant?: "inline" | "preview";
  compact?: boolean;
  selected?: boolean;
  controlsScale?: number;
  /** Drive inline canvas control scaling via CSS `--canvas-inv-zoom` with zero React re-renders. */
  useCanvasZoomVar?: boolean;
  hideControls?: boolean;
  autoPlay?: boolean;
  className?: string;
  onOpenFullscreen?: () => void;
  onDoubleClick?: () => void;
  focusRef?: { current: HTMLElement | null };
  playerRef?: Ref<CanvasPlayerHandle>;
  initialPlayback?: CanvasPlaybackSnapshot;
  onPlaybackChange?: (state: CanvasPlaybackSnapshot) => void;
  onStartPlaying?: () => void;
}

export function CanvasVideoPlayer(props: CanvasVideoPlayerProps) {
  // A resource change invalidates pending play promises and the previous media element.
  return <VideoPlayer key={props.src} {...props} />;
}

function VideoPlayer({
  src,
  poster,
  label,
  durationHint,
  variant = "inline",
  compact = false,
  selected = false,
  controlsScale = 1,
  useCanvasZoomVar = false,
  hideControls = false,
  autoPlay = false,
  className,
  onOpenFullscreen,
  onDoubleClick,
  focusRef,
  playerRef,
  initialPlayback,
  onPlaybackChange,
  onStartPlaying,
}: CanvasVideoPlayerProps) {
  const { t } = useTranslation("canvas");
  const rootRef = useRef<HTMLElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const player = useCanvasVideoPlayback({
    durationHint,
    autoPlay,
    initialPlayback,
    onPlaybackChange,
    onStartPlaying,
  });
  const { state, videoRef, status } = player;
  useImperativeHandle(playerRef, () => player.handle, [player.handle]);
  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === rootRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const failed = status === "failed";
  const showControls =
    !hideControls &&
    (variant === "preview" || selected || state.playing || hovered || focused || volumeOpen);
  const playLabel = t(state.playing ? "videoPreview.pause" : "videoPreview.play");
  const muteLabel = t(state.muted ? "videoPreview.unmute" : "videoPreview.mute");
  const stop = (event: { stopPropagation: () => void }) => event.stopPropagation();
  const nativeFullscreen =
    variant === "preview" && typeof document.documentElement.requestFullscreen === "function";
  const controlStyle: CSSProperties = useCanvasZoomVar
    ? {
        transformOrigin: "bottom left",
        transform: "scale(var(--canvas-inv-zoom, 1))",
        width: "calc(100% * var(--canvas-zoom, 1))",
        background: "linear-gradient(to top, rgb(0 0 0 / 85%), transparent)",
      }
    : {
        transformOrigin: "bottom left",
        transform: `scale(${controlsScale})`,
        width: `${100 / controlsScale}%`,
        background: "linear-gradient(to top, rgb(0 0 0 / 85%), transparent)",
      };
  const buttonClass =
    "h-8 w-8 min-h-8 min-w-8 shrink-0 rounded-md bg-transparent p-0 text-white hover:bg-white/15 hover:text-white [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11";
  const toggleFullscreen = () => {
    if (document.fullscreenElement === rootRef.current) {
      void document.exitFullscreen().catch(() => setFullscreen(false));
    } else {
      void rootRef.current?.requestFullscreen().catch(() => setFullscreen(false));
    }
  };
  return (
    <section
      ref={(element) => {
        rootRef.current = element;
        if (focusRef) focusRef.current = element;
      }}
      data-video-player
      data-variant={variant}
      data-playing={state.playing || undefined}
      data-failed={failed || undefined}
      aria-label={label || t("videoPreview.video")}
      tabIndex={variant === "preview" ? 0 : -1}
      className={cn(
        "relative h-full w-full overflow-hidden rounded-xl bg-black outline-none",
        className,
      )}
      style={{ pointerEvents: "all" }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
      onKeyDown={(event) => {
        if (variant !== "preview" || event.target !== event.currentTarget) return;
        const action = nodeFlowVideoKeyboardAction(
          event.shiftKey ? `Shift+${event.key}` : event.key,
          state,
        );
        if (!action) return;
        event.preventDefault();
        event.stopPropagation();
        if (action.type === "toggle") player.toggle();
        else if (action.type === "seekBy") player.seek(state.currentTime + action.delta);
        else player.dispatch(action);
      }}
      onDoubleClick={(event) => {
        if (onDoubleClick) {
          event.preventDefault();
          event.stopPropagation();
          onDoubleClick();
        }
      }}
    >
      <video
        ref={videoRef}
        src={src}
        poster={poster ?? undefined}
        muted={state.muted}
        playsInline
        preload={
          variant === "preview" || autoPlay || initialPlayback?.playing || !poster
            ? "metadata"
            : "none"
        }
        draggable={false}
        aria-label={label}
        className="block h-full w-full object-contain"
        onClick={() => {
          if (variant === "preview") player.toggle();
        }}
        onLoadedMetadata={(event) => player.metadata(event.currentTarget)}
        onDurationChange={(event) =>
          player.dispatch({
            type: "time",
            currentTime: event.currentTarget.currentTime,
            duration: event.currentTarget.duration,
          })
        }
        onTimeUpdate={(event) => {
          player.dispatch({ type: "time", currentTime: event.currentTarget.currentTime });
          player.publish();
        }}
        onPlay={player.onPlay}
        onPause={player.onPause}
        onEnded={player.onPause}
        onLoadedData={() => player.setStatus("ready")}
        onCanPlay={() => player.setStatus("ready")}
        onPlaying={() => player.setStatus("ready")}
        onWaiting={() => player.setStatus("loading")}
        onError={() => {
          player.handle.pause();
          player.setStatus("failed");
        }}
      >
        <track kind="captions" />
      </video>
      {!state.playing && !failed && !hideControls && !(compact && showControls) && (
        <Button
          type="button"
          aria-label={playLabel}
          title={playLabel}
          onPointerDown={stop}
          onPointerUp={stop}
          onDoubleClick={stop}
          onKeyDown={stop}
          onClick={(event) => {
            event.stopPropagation();
            player.toggle();
          }}
          className="absolute left-1/2 top-1/2 h-12 w-12 rounded-full border border-white/70 bg-black/55 p-0 text-white hover:bg-black/75"
          style={{
            transform: useCanvasZoomVar
              ? "translate(-50%, -50%) scale(var(--canvas-inv-zoom, 1))"
              : `translate(-50%, -50%) scale(${controlsScale})`,
          }}
        >
          <PlayIcon weight="fill" className="size-6" />
        </Button>
      )}
      {status === "loading" && state.playing && (
        <span
          data-video-buffering
          role="status"
          className="pointer-events-none absolute left-1/2 top-1/3 -translate-x-1/2 rounded bg-black/70 px-2 py-1 text-xs text-white"
        >
          {t("videoPreview.buffering")}
        </span>
      )}
      {status === "loading" && !state.playing && (
        <span data-video-buffering className="sr-only" role="status">
          {t("videoPreview.loading")}
        </span>
      )}
      {failed && (
        <div
          role="alert"
          className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/80 p-3 text-center text-white"
        >
          <p className="text-xs">{t("videoPreview.loadFailed")}</p>
          <Button
            variant="secondary"
            size="sm"
            className="pointer-events-auto"
            onPointerDown={stop}
            onPointerUp={stop}
            onDoubleClick={stop}
            onKeyDown={stop}
            onClick={(event) => {
              event.stopPropagation();
              player.retry();
            }}
          >
            {t("videoPreview.retry")}
          </Button>
        </div>
      )}
      {showControls && !failed && (
        <div
          role="toolbar"
          aria-label={label}
          data-video-controls
          onPointerDown={stop}
          onPointerUp={stop}
          onPointerMove={stop}
          onDoubleClick={stop}
          onClick={stop}
          onKeyDown={stop}
          className="absolute bottom-0 left-0 flex items-center gap-1 px-2 pb-2 pt-5 text-white"
          style={controlStyle}
        >
          <Button
            variant="ghost"
            className={buttonClass}
            aria-label={playLabel}
            title={playLabel}
            onClick={player.toggle}
          >
            {state.playing ? <PauseIcon weight="fill" /> : <PlayIcon weight="fill" />}
          </Button>
          {!compact && (
            <input
              type="range"
              min={0}
              max={state.duration || 0}
              step={0.1}
              value={Math.min(state.currentTime, state.duration)}
              disabled={state.duration <= 0}
              aria-label={t("videoPreview.seek")}
              aria-valuetext={`${formatNodeFlowVideoTime(state.currentTime)} / ${formatNodeFlowVideoTime(state.duration)}`}
              onChange={(event) => player.seek(Number(event.currentTarget.value))}
              className="h-4 min-w-0 flex-1 cursor-pointer accent-white"
            />
          )}
          {!compact && (
            <span className="shrink-0 text-[11px] tabular-nums">
              {formatNodeFlowVideoTime(state.currentTime)} /{" "}
              {formatNodeFlowVideoTime(state.duration)}
            </span>
          )}
          {!compact && (
            <Button
              variant="ghost"
              className={buttonClass}
              aria-label={muteLabel}
              title={muteLabel}
              onClick={() => player.dispatch({ type: "setMuted", muted: !state.muted })}
            >
              {state.muted ? <SpeakerSlashIcon weight="fill" /> : <SpeakerHighIcon weight="fill" />}
            </Button>
          )}
          {variant === "preview" && (
            <Popover open={volumeOpen} onOpenChange={setVolumeOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="ghost"
                  className="h-8 bg-transparent px-2 text-xs text-white hover:bg-white/15 hover:text-white"
                  aria-label={t("videoPreview.volume")}
                >
                  {Math.round(state.volume * 100)}%
                </Button>
              </PopoverTrigger>
              <PopoverContent
                container={rootRef.current}
                side="top"
                style={{ zIndex: 510 }}
                className="w-40 p-3"
                onPointerDown={stop}
                onKeyDown={stop}
              >
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={state.volume}
                  aria-label={t("videoPreview.volume")}
                  className="w-full accent-current"
                  onChange={(event) =>
                    player.dispatch({
                      type: "setVolume",
                      volume: Number(event.currentTarget.value),
                    })
                  }
                />
              </PopoverContent>
            </Popover>
          )}
          {onOpenFullscreen && (
            <Button
              variant="ghost"
              className={cn(buttonClass, compact && "ml-auto")}
              aria-label={t("videoPreview.fullscreen")}
              title={t("videoPreview.fullscreen")}
              onClick={onOpenFullscreen}
            >
              <ArrowsOutSimpleIcon />
            </Button>
          )}
          {nativeFullscreen && (
            <Button
              variant="ghost"
              className={buttonClass}
              aria-label={t(
                fullscreen ? "videoPreview.exitFullscreen" : "videoPreview.nativeFullscreen",
              )}
              onClick={toggleFullscreen}
            >
              {fullscreen ? <ArrowsInIcon /> : <ArrowsOutSimpleIcon />}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
