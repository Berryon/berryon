import { ArrowClockwiseIcon, FilmStripIcon } from "@phosphor-icons/react";
import { FILM_VOICE_LEAD_SECONDS } from "@repo/shared";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Shimmer } from "@/components/ui/shimmer";
import { drawNodeFlowFilmSubtitle } from "@/lib/node-flow-film-export";
import { FADE_SECONDS } from "@/lib/node-flow-film-export-audio";
import { type FilmLiveTrack, filmCaptionAt } from "@/lib/node-flow-film-live";
import { drawFilmLive, loadFilmAvatar } from "@/lib/node-flow-film-live-draw";
import {
  resolveNodeFlowFilmAspectRatio,
  resolveNodeFlowFilmOutput,
} from "@/lib/node-flow-film-quality";
import {
  type FilmVoiceSeconds,
  filmMusicLevelAt,
  getFilmMusicUrl,
  planFilmMusicLevels,
} from "@/lib/node-flow-film-sound";
import type { NodeFlowTimelinePlan } from "@/lib/node-flow-timeline";
import { frameAt, type Trim } from "./film-editor-cut";

function AudioBus({
  src,
  time,
  playing,
  volume,
  loop = false,
}: {
  src: string;
  time: number;
  playing: boolean;
  volume: number;
  loop?: boolean;
}) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const audio = ref.current;
    if (!audio) return;
    audio.muted = false;
    audio.volume = volume;
    const sync = () => {
      if (!audio.duration) return;
      const position = loop ? time % audio.duration : Math.min(time, audio.duration);
      if (Math.abs(audio.currentTime - position) > 0.16) audio.currentTime = position;
      if (!playing || position >= audio.duration) audio.pause();
      else if (audio.paused) void audio.play().catch(() => {});
    };
    sync();
    audio.onloadedmetadata = sync;
    return () => {
      audio.onloadedmetadata = null;
    };
  }, [time, playing, volume, loop]);
  return <audio muted ref={ref} preload="auto" src={src} loop={loop} />;
}

export function FilmPreview({
  plan,
  time,
  playing,
  trim,
  live = null,
  voiceSeconds,
  onSettled,
  onTime,
  onPause,
  onToggle,
}: {
  plan: NodeFlowTimelinePlan;
  live?: FilmLiveTrack | null;
  time: number;
  playing: boolean;
  trim: Trim | null;
  voiceSeconds?: FilmVoiceSeconds;
  onSettled: () => void;
  onTime: (n: number) => void;
  onPause: () => void;
  onToggle: () => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const frame = frameAt(plan.shots, time);
  const shot = frame?.shot;
  const start = frame?.start ?? 0;
  const offset = frame?.offset ?? 0;
  const url = shot?.mediaUrl;
  const [retry, setRetry] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [sizes, setSizes] = useState<Record<string, { width: number; height: number }>>({});
  const canvas = useRef<HTMLCanvasElement>(null);
  const current = useRef<HTMLVideoElement | null>(null);
  const callbacks = useRef({ onPause, onTime });
  callbacks.current = { onPause, onTime };
  const settled = !url || status !== "loading";
  useEffect(() => {
    if (settled) onSettled();
  }, [settled, onSettled]);
  const ratio = resolveNodeFlowFilmAspectRatio(
    plan.shots.map((s) => ({
      width: sizes[s.mediaUrl ?? ""]?.width ?? s.width ?? 0,
      height: sizes[s.mediaUrl ?? ""]?.height ?? s.height ?? 0,
      seconds: s.duration,
    })),
  );
  const { width, height } = resolveNodeFlowFilmOutput("720p", ratio);
  const caption = useRef<HTMLCanvasElement>(null);
  const subtitleSize = resolveNodeFlowFilmOutput(plan.exportQuality ?? "1080p", ratio);
  const liveAt = live && !trim ? time : null;
  const spoken = live ? filmCaptionAt(live, time) : undefined;
  const narration = shot?.narration || spoken?.text;
  const translation = shot?.narration ? undefined : spoken?.translation;
  const avatarUrl = live?.avatarUrl ?? null;
  const [avatar, setAvatar] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    let current = true;
    void loadFilmAvatar(avatarUrl).then((image) => {
      if (current) setAvatar(image);
    });
    return () => {
      current = false;
    };
  }, [avatarUrl]);
  useLayoutEffect(() => {
    const ctx = caption.current?.getContext("2d");
    if (!ctx) return;
    const size = [subtitleSize.width, subtitleSize.height] as const;
    ctx.clearRect(0, 0, ...size);
    if (live && liveAt !== null) drawFilmLive(ctx, live, liveAt, ...size, avatar);
    if (narration) drawNodeFlowFilmSubtitle(ctx, narration, ...size, !!live, translation);
  }, [narration, translation, live, liveAt, avatar, subtitleSize.width, subtitleSize.height]);
  const next = plan.shots[(frame?.index ?? 0) + 1];
  const position =
    trim && trim.nodeId === shot?.nodeId
      ? trim.edge === "start"
        ? trim.trimStart
        : trim.trimEnd - 1 / 60
      : (shot?.trimStart ?? 0) + offset;
  const trimStart = shot?.trimStart ?? 0;
  const trimEnd = shot?.trimEnd ?? 0;
  const voice = shot?.voiceoverUrl;
  const { audio } = plan;
  const music = getFilmMusicUrl(audio);
  const musicLevels = useMemo(() => planFilmMusicLevels(plan, voiceSeconds), [plan, voiceSeconds]);
  const fade =
    plan.transition === "fade" && playing
      ? Math.min(1, offset / FADE_SECONDS, ((shot?.duration ?? 0) - offset) / FADE_SECONDS)
      : 1;
  const volume = audio.shotAudioVolume * Math.max(0, fade);
  const target = useRef(position);
  target.current = position;
  useLayoutEffect(() => {
    const video = current.current;
    const screen = canvas.current;
    if (!video || !screen || !url || video.dataset.source !== `${shot?.nodeId}:${retry}`) return;
    video.muted = false;
    let disposed = false;
    let raf = 0;
    const fail = () => {
      if (!disposed) {
        setStatus("failed");
        callbacks.current.onPause();
      }
    };
    let lastFrame = -1;
    const draw = () => {
      if (disposed || video.seeking || video.readyState < 2 || lastFrame === video.currentTime)
        return;
      lastFrame = video.currentTime;
      const ctx = screen.getContext("2d");
      if (!ctx) return;
      const scale = Math.max(width / video.videoWidth, height / video.videoHeight);
      const w = video.videoWidth * scale,
        h = video.videoHeight * scale;
      ctx.drawImage(video, (width - w) / 2, (height - h) / 2, w, h);
      setStatus("ready");
    };
    const seek = () => {
      if (!video.duration) return;
      const dest = Math.max(0, Math.min(video.duration - 0.01, target.current));
      if (Math.abs(video.currentTime - dest) > 0.012) video.currentTime = dest;
      draw();
    };
    const tick = () => {
      if (disposed) return;
      draw();
      if (!video.seeking && (video.currentTime >= trimEnd || video.ended)) {
        video.pause();
        callbacks.current.onTime(start + (trimEnd - trimStart));
        return;
      }
      if (!video.seeking && video.readyState >= 2)
        callbacks.current.onTime(start + Math.max(0, video.currentTime - trimStart));
      raf = requestAnimationFrame(tick);
    };
    video.onloadedmetadata = seek;
    video.onloadeddata = draw;
    video.onseeked = draw;
    video.onerror = fail;
    if (video.error) fail();
    else {
      if (video.readyState < 2) setStatus("loading");
      seek();
      if (playing) {
        void video.play().catch(fail);
        raf = requestAnimationFrame(tick);
      }
    }
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      video.pause();
      video.onloadedmetadata = video.onloadeddata = video.onseeked = video.onerror = null;
    };
  }, [url, shot?.nodeId, start, trimStart, trimEnd, playing, width, height, retry]);
  useLayoutEffect(() => {
    const v = current.current;
    if (!v) return;
    v.volume = volume;
    if (!playing && v.duration) {
      const dest = Math.max(0, Math.min(position, v.duration - 0.01));
      if (Math.abs(v.currentTime - dest) > 0.005) v.currentTime = dest;
    }
  });
  if (!shot || !url)
    return (
      <div className="flex flex-col items-center gap-3 text-xs text-muted-foreground">
        <FilmStripIcon size={32} />
        {t("timeline.empty")}
      </div>
    );
  return (
    <>
      {[shot, next].map(
        (s) =>
          s?.mediaUrl && (
            <video
              muted
              crossOrigin="anonymous"
              hidden
              playsInline
              preload={s === shot || settled ? "auto" : "none"}
              data-source={`${s.nodeId}:${retry}`}
              key={`${s.nodeId}:${retry}`}
              ref={s === shot ? current : null}
              src={s.mediaUrl}
              onLoadedMetadata={(e) => {
                const video = e.currentTarget;
                if (s === next) video.currentTime = s.trimStart;
                const key = s.mediaUrl!;
                setSizes((previous) =>
                  previous[key]
                    ? previous
                    : {
                        ...previous,
                        [key]: { width: video.videoWidth, height: video.videoHeight },
                      },
                );
              }}
            />
          ),
      )}
      {music && (
        <AudioBus
          key={music}
          src={music}
          time={time}
          playing={playing && status === "ready"}
          loop
          volume={filmMusicLevelAt(musicLevels, time)}
        />
      )}
      {voice && (
        <AudioBus
          key={shot.nodeId + voice}
          src={voice}
          time={Math.max(0, offset - FILM_VOICE_LEAD_SECONDS)}
          playing={playing && offset >= FILM_VOICE_LEAD_SECONDS && status === "ready"}
          volume={1}
        />
      )}
      <div
        className="relative max-h-full overflow-hidden rounded-lg bg-muted shadow-lg"
        style={{ aspectRatio: width / height, width: `min(100cqw, ${(100 * width) / height}cqh)` }}
      >
        {status === "failed" ? (
          <div
            role="alert"
            className="flex h-full flex-col items-center justify-center gap-3 p-3 text-center text-xs"
          >
            <span className="text-destructive">{t("timeline.loadFailed")}</span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setStatus("loading");
                setRetry((n) => n + 1);
              }}
            >
              <ArrowClockwiseIcon />
              {t("timeline.retry")}
            </Button>
          </div>
        ) : null}
        <button
          type="button"
          hidden={status === "failed"}
          aria-label={t(playing ? "playlist.pause" : "playlist.play")}
          tabIndex={-1}
          className="relative size-full [container-type:size]"
          onClick={onToggle}
          style={{ opacity: fade }}
        >
          <canvas ref={canvas} width={width} height={height} className="size-full" />
          <canvas
            aria-hidden
            ref={caption}
            width={subtitleSize.width}
            height={subtitleSize.height}
            className="pointer-events-none absolute inset-0 size-full"
          />
        </button>
        {status === "loading" && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center text-xs">
            <Shimmer>{t("timeline.loading")}</Shimmer>
          </div>
        )}
      </div>
    </>
  );
}
