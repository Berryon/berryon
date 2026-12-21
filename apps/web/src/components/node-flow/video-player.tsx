import {
  Camera,
  CornersOut,
  Pause,
  Play,
  SpeakerHigh,
  SpeakerSimpleX,
} from "@phosphor-icons/react";
import {
  type CSSProperties,
  type KeyboardEvent,
  type SyntheticEvent,
  useEffect,
  useReducer,
  useRef,
} from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { buildCdnVideoPosterUrl } from "@/lib/cdn-transform";
import {
  formatNodeFlowVideoTime,
  getNodeFlowVideoProgressPercent,
  initialNodeFlowVideoControlState,
  nodeFlowVideoKeyboardAction,
  reduceNodeFlowVideoControl,
} from "@/lib/node-flow-video-controls";
import type { NodeFlowVideoControlsProps } from "@/lib/node-flow-video-controls-types";
import { cn } from "@/lib/utils";
import "./video-player.css";

/**
 * Inline local player for /flows video nodes (matrix VI02).
 *
 * Playback is read-only: the component owns only its own media element and never writes the
 * canvas document, creates generation tasks or uploads media. The pure state model in
 * `@/lib/node-flow-video-controls` decides every control transition.
 */
export function NodeFlowVideoPlayer({
  src,
  label,
  className,
  onOpenFullscreen,
  onCaptureFrame,
}: NodeFlowVideoControlsProps & { onCaptureFrame?: (time: number) => void }) {
  const { t } = useTranslation("nodeFlow");
  const playerRef = useRef<HTMLElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const transformedPoster = buildCdnVideoPosterUrl(src, { preset: "assetCard" });
  const posterUrl = transformedPoster !== src ? transformedPoster : undefined;
  const [state, dispatch] = useReducer(
    reduceNodeFlowVideoControl,
    undefined,
    initialNodeFlowVideoControlState,
  );
  const duration = Number.isFinite(state.duration) && state.duration > 0 ? state.duration : 0;
  const progress = getNodeFlowVideoProgressPercent(state);
  const progressText = t("videoPlayer.progress", {
    current: formatNodeFlowVideoTime(state.currentTime),
    total: formatNodeFlowVideoTime(duration),
  });
  const playLabel = t(state.playing ? "videoPlayer.pause" : "videoPlayer.play");
  const muteLabel = t(state.muted ? "videoPlayer.unmute" : "videoPlayer.mute");
  const fullscreenLabel = t("videoPlayer.fullscreen");
  const captureLabel = t("media.captureFrame");

  // Playback lives on the media element; state only mirrors it so every node stays independent.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (state.playing) {
      if (video.paused) void video.play().catch(() => dispatch({ type: "pause" }));
    } else if (!video.paused) {
      video.pause();
    }
  }, [state.playing]);

  // Volume/mute live on the media element; state only mirrors them.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = state.volume;
    video.muted = state.muted;
  }, [state.muted, state.volume]);

  // Keyboard/range seeks update state first; only write when the element has diverged.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration)) return;
    if (Math.abs(video.currentTime - state.currentTime) > 0.5) {
      video.currentTime = state.currentTime;
    }
  }, [state.currentTime]);

  const syncMetadata = (event: SyntheticEvent<HTMLVideoElement>) => {
    const video = event.currentTarget;
    dispatch({ type: "time", currentTime: video.currentTime, duration: video.duration });
  };
  const syncCurrentTime = (event: SyntheticEvent<HTMLVideoElement>) => {
    dispatch({ type: "time", currentTime: event.currentTarget.currentTime });
  };
  const seekTo = (time: number) => {
    const video = videoRef.current;
    if (video) video.currentTime = time;
    dispatch({ type: "seekTo", time });
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    // Only the player container itself owns the keyboard; its buttons and slider keep native keys.
    if (event.target !== event.currentTarget) return;
    const combined = event.shiftKey ? `Shift+${event.key}` : event.key;
    const action = nodeFlowVideoKeyboardAction(combined, state);
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    dispatch(action);
  };

  return (
    <section
      ref={playerRef}
      aria-label={label}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: the player container owns the VI02 playback shortcuts; its buttons and slider keep native keys
      tabIndex={0}
      className={cn("nf-video-player", className)}
      data-playing={state.playing || undefined}
      data-muted={state.muted || undefined}
      onKeyDown={onKeyDown}
    >
      <video
        ref={videoRef}
        className="nf-video-media"
        src={src}
        poster={posterUrl}
        muted={state.muted}
        playsInline
        preload={posterUrl ? "none" : "metadata"}
        aria-label={label}
        onLoadStart={() => dispatch({ type: "pause" })}
        onLoadedMetadata={syncMetadata}
        onDurationChange={syncMetadata}
        onTimeUpdate={syncCurrentTime}
        onPlay={() => dispatch({ type: "play" })}
        onPause={() => dispatch({ type: "pause" })}
        onEnded={() => dispatch({ type: "pause" })}
        onClick={() => playerRef.current?.focus()}
      >
        <track kind="captions" />
      </video>
      <span className="sr-only">{t("videoPlayer.keyboardHint")}</span>
      <div
        role="toolbar"
        aria-label={label}
        className="nf-video-controls nodrag nopan nowheel"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
      >
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="nf-video-control"
          aria-label={playLabel}
          title={playLabel}
          onClick={() => dispatch({ type: "toggle" })}
        >
          {state.playing ? <Pause weight="fill" /> : <Play weight="fill" />}
        </Button>
        <input
          type="range"
          className="nf-video-seek"
          aria-label={t("videoPlayer.seek")}
          aria-valuetext={progressText}
          min={0}
          max={duration}
          step={0.1}
          value={Math.min(state.currentTime, duration)}
          disabled={duration <= 0}
          style={{ "--nf-video-progress": `${progress}%` } as CSSProperties}
          onChange={(event) => seekTo(Number(event.currentTarget.value))}
        />
        <span className="nf-video-time">{progressText}</span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="nf-video-control"
          aria-label={muteLabel}
          title={muteLabel}
          onClick={() => dispatch({ type: "setMuted", muted: !state.muted })}
        >
          {state.muted ? <SpeakerSimpleX weight="fill" /> : <SpeakerHigh weight="fill" />}
        </Button>
        <input
          type="range"
          className="nf-video-volume"
          aria-label={t("videoPlayer.volume")}
          aria-valuetext={`${Math.round(state.volume * 100)}%`}
          min={0}
          max={1}
          step={0.05}
          value={state.volume}
          onChange={(event) =>
            dispatch({ type: "setVolume", volume: Number(event.currentTarget.value) })
          }
        />
        {onCaptureFrame && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="nf-video-control"
            aria-label={captureLabel}
            title={captureLabel}
            disabled={!(state.duration > 0)}
            onClick={() => onCaptureFrame(state.currentTime)}
          >
            <Camera weight="fill" />
          </Button>
        )}
        {onOpenFullscreen && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="nf-video-control nf-video-fullscreen"
            aria-label={fullscreenLabel}
            title={fullscreenLabel}
            onClick={() => onOpenFullscreen()}
          >
            <CornersOut weight="fill" />
          </Button>
        )}
      </div>
    </section>
  );
}
