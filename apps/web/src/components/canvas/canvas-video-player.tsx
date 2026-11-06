import {
  ArrowsOutSimpleIcon,
  PauseIcon,
  PlayIcon,
  SpeakerHighIcon,
  SpeakerSlashIcon,
} from "@phosphor-icons/react";
import {
  type KeyboardEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
  clampVideoTime,
  formatVideoTime,
  getVideoKeyboardCommand,
  getVideoKeyboardSeekDelta,
  normalizeVideoDuration,
} from "@/lib/canvas-video-playback";
import { cn } from "@/lib/utils";

export interface CanvasVideoPlayerProps {
  src: string;
  poster?: string | null;
  label: string;
  durationHint?: number;
  variant?: "inline" | "preview";
  compact?: boolean;
  autoPlay?: boolean;
  className?: string;
  onOpenFullscreen?: () => void;
  onDoubleClick?: () => void;
  /** The preview dialog focuses this element after Radix finishes its own focus trap. */
  focusRef?: { current: HTMLElement | null };
}

// Only one canvas video should play at a time; starting another pauses the previous one.
let activePause: (() => void) | null = null;

export function CanvasVideoPlayer({
  src,
  poster,
  label,
  durationHint,
  variant = "inline",
  compact = false,
  autoPlay = false,
  className,
  onOpenFullscreen,
  onDoubleClick,
  focusRef,
}: CanvasVideoPlayerProps) {
  const { t } = useTranslation("canvas");
  const rootRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(normalizeVideoDuration(durationHint ?? 0));
  const [currentTime, setCurrentTime] = useState(0);
  const [muted, setMuted] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [failed, setFailed] = useState(false);

  const pause = useCallback(() => {
    setPlaying(false);
    videoRef.current?.pause();
  }, []);

  const togglePlay = useCallback(() => {
    if (failed) return;
    setPlaying((current) => !current);
  }, [failed]);

  // Keep the media element and the exclusive-playback registry in sync.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (playing) {
      if (activePause && activePause !== pause) activePause();
      activePause = pause;
      void Promise.resolve(video.play()).catch(() => setPlaying(false));
    } else {
      video.pause();
      if (activePause === pause) activePause = null;
    }
    return () => {
      if (activePause === pause) activePause = null;
    };
  }, [pause, playing]);

  useEffect(() => {
    const video = videoRef.current;
    if (video) video.muted = muted;
  }, [muted]);

  useEffect(() => {
    // Intentional src dependency: a different video must reset playback state.
    void src;
    setPlaying(false);
    setCurrentTime(0);
    setDuration(normalizeVideoDuration(durationHint ?? 0));
    setFailed(false);
  }, [durationHint, src]);

  useEffect(() => {
    void src;
    if (autoPlay) setPlaying(true);
  }, [autoPlay, src]);

  const seekTo = useCallback(
    (time: number) => {
      const video = videoRef.current;
      const next = clampVideoTime(time, duration);
      if (video) video.currentTime = next;
      setCurrentTime(next);
    },
    [duration],
  );

  const handleSeekInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    seekTo(Number(event.currentTarget.value));
  };

  const handleKeyboard = (event: KeyboardEvent<HTMLElement>) => {
    if (variant !== "preview" || event.target !== event.currentTarget) return;
    const command = getVideoKeyboardCommand(event.key);
    if (!command) return;
    event.preventDefault();
    event.stopPropagation();
    if (command === "toggle") togglePlay();
    else if (command === "toggle-mute") setMuted((current) => !current);
    else seekTo(currentTime + getVideoKeyboardSeekDelta(command, event.shiftKey));
  };

  const stopPointer = (event: PointerEvent<HTMLElement>) => event.stopPropagation();
  const stopDoubleClick = (event: React.MouseEvent<HTMLElement>) => {
    event.stopPropagation();
    event.preventDefault();
  };
  const showControls = variant === "preview" || playing || hovered;
  const labelText = label || t("videoPreview.video");
  const playLabel = t(playing ? "videoPreview.pause" : "videoPreview.play");
  const muteLabel = t(muted ? "videoPreview.unmute" : "videoPreview.mute");

  return (
    <section
      ref={(element) => {
        rootRef.current = element;
        if (focusRef) focusRef.current = element;
      }}
      data-video-player
      data-variant={variant}
      data-playing={playing || undefined}
      data-failed={failed || undefined}
      aria-label={labelText}
      tabIndex={variant === "preview" ? 0 : -1}
      className={cn(
        "relative h-full w-full overflow-hidden rounded-xl bg-black outline-none",
        variant === "preview" && "focus-visible:ring-2 focus-visible:ring-white/70",
        className,
      )}
      style={{ pointerEvents: "all" }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      onKeyDown={handleKeyboard}
      onDoubleClick={(event) => {
        if (!onDoubleClick) return;
        event.stopPropagation();
        event.preventDefault();
        onDoubleClick();
      }}
    >
      <video
        ref={videoRef}
        src={src}
        poster={poster ?? undefined}
        muted={muted}
        playsInline
        preload="metadata"
        draggable={false}
        aria-label={labelText}
        className="block h-full w-full object-contain"
        onClick={() => {
          if (playing) pause();
        }}
        onLoadedMetadata={(event) => {
          setDuration(normalizeVideoDuration(event.currentTarget.duration));
          setCurrentTime(event.currentTarget.currentTime);
          setFailed(false);
        }}
        onDurationChange={(event) =>
          setDuration(normalizeVideoDuration(event.currentTarget.duration))
        }
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onError={() => setFailed(true)}
      />

      {!playing && !failed ? (
        <button
          type="button"
          aria-label={playLabel}
          title={playLabel}
          onPointerDownCapture={stopPointer}
          onClick={(event) => {
            event.stopPropagation();
            togglePlay();
          }}
          onDoubleClick={stopDoubleClick}
          className={cn(
            "absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/80 bg-black/55 text-white transition-colors hover:bg-black/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80",
            variant === "preview" ? "h-20 w-20" : "h-14 w-14",
          )}
        >
          <PlayIcon weight="fill" className={variant === "preview" ? "h-9 w-9" : "h-6 w-6"} />
        </button>
      ) : null}

      {!playing && duration > 0 && !failed ? (
        <span className="pointer-events-none absolute bottom-2 right-2 rounded bg-black/65 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-white">
          {formatVideoTime(duration)}
        </span>
      ) : null}

      {failed ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/80 p-4 text-center">
          <p className="text-xs text-white/80">{t("videoPreview.loadFailed")}</p>
          <button
            type="button"
            onPointerDownCapture={stopPointer}
            onClick={(event) => {
              event.stopPropagation();
              setFailed(false);
              const video = videoRef.current;
              if (video && typeof video.load === "function") video.load();
            }}
            className="rounded-md border border-white/30 px-2 py-1 text-xs text-white hover:bg-white/10"
          >
            {t("videoPreview.retry")}
          </button>
        </div>
      ) : null}

      {showControls && !failed ? (
        <div
          role="toolbar"
          aria-label={labelText}
          data-video-controls
          onPointerDownCapture={stopPointer}
          onDoubleClick={stopDoubleClick}
          className="absolute inset-x-0 bottom-0 flex items-center gap-2 px-2 pb-2 pt-6"
          style={{
            background: "linear-gradient(to top, rgba(0,0,0,0.82), rgba(0,0,0,0))",
            pointerEvents: "all",
          }}
        >
          <button
            type="button"
            aria-label={playLabel}
            title={playLabel}
            onClick={() => togglePlay()}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-white/90 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            {playing ? (
              <PauseIcon weight="fill" className="h-4 w-4" />
            ) : (
              <PlayIcon weight="fill" className="h-4 w-4" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={Math.min(currentTime, duration)}
            disabled={duration <= 0}
            aria-label={t("videoPreview.seek")}
            aria-valuetext={`${formatVideoTime(currentTime)} / ${formatVideoTime(duration)}`}
            onChange={handleSeekInput}
            className={cn(
              "h-4 min-w-0 flex-1 cursor-pointer appearance-none bg-transparent",
              "[&::-webkit-slider-runnable-track]:h-[3px] [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-white/30",
              "[&::-webkit-slider-thumb]:mt-[-3.5px] [&::-webkit-slider-thumb]:h-2.5 [&::-webkit-slider-thumb]:w-2.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white",
              "[&::-moz-range-track]:h-[3px] [&::-moz-range-track]:rounded-full [&::-moz-range-track]:bg-white/30",
              "[&::-moz-range-thumb]:h-2.5 [&::-moz-range-thumb]:w-2.5 [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white",
              "disabled:cursor-default disabled:opacity-50",
            )}
          />
          {!compact ? (
            <span className="shrink-0 text-[11px] tabular-nums text-white/80">
              {`${formatVideoTime(currentTime)} / ${formatVideoTime(duration)}`}
            </span>
          ) : null}
          <button
            type="button"
            aria-label={muteLabel}
            title={muteLabel}
            onClick={() => setMuted((current) => !current)}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-white/90 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            {muted ? (
              <SpeakerSlashIcon weight="fill" className="h-4 w-4" />
            ) : (
              <SpeakerHighIcon weight="fill" className="h-4 w-4" />
            )}
          </button>
          {onOpenFullscreen ? (
            <button
              type="button"
              aria-label={t("videoPreview.fullscreen")}
              title={t("videoPreview.fullscreen")}
              onClick={(event) => {
                event.stopPropagation();
                onOpenFullscreen();
              }}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-white/90 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            >
              <ArrowsOutSimpleIcon weight="bold" className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
