import {
  ArrowClockwiseIcon,
  CheckIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Shimmer } from "@/components/ui/shimmer";
import { NODE_FLOW_MUSIC_TRACK_URLS } from "@/lib/node-flow-timeline";
import { nodeFlowVideoThumbnailUrl } from "@/lib/node-flow-video-thumbnail";
import { cn } from "@/lib/utils";
import type { Shot } from "./film-editor-cut";

export function ClipPicker({
  videos,
  shots,
  locked,
  onAdd,
  placement = "toolbar",
  onOpen,
}: {
  videos: Shot[];
  shots: Shot[];
  locked: boolean;
  onAdd: (ids: string[]) => boolean;
  placement?: "toolbar" | "end" | "empty";
  onOpen: () => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const [open, setOpen] = useState(false);
  const [order, setOrder] = useState<string[]>([]);
  const placed = new Set(shots.map((shot) => shot.nodeId));
  const available = order.filter((id) => !placed.has(id) && videos.some((v) => v.nodeId === id));
  const compact = placement === "end";
  const empty = placement === "empty";
  const label = t(empty ? "timeline.addClips" : "timeline.addShot");
  return (
    <Popover
      open={open}
      onOpenChange={(value) => {
        if (value) onOpen();
        setOpen(value);
        setOrder([]);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          data-timeline-add-shot={placement}
          variant={empty ? "default" : compact ? "secondary" : "ghost"}
          size="sm"
          className={cn(
            "h-8 rounded-full text-xs",
            compact && "ml-3 size-8 p-0",
            !compact && !empty && "text-foreground max-sm:px-1.5",
          )}
          disabled={locked}
          title={label}
          aria-label={label}
        >
          <PlusIcon />
          {!compact && label}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side={empty ? "bottom" : "top"}
        align={empty ? "center" : "start"}
        sideOffset={8}
        collisionPadding={12}
        aria-label={label}
        className="flex max-h-[min(520px,var(--radix-popover-content-available-height))] w-[min(400px,calc(100vw-24px))] flex-col gap-3 rounded-2xl border-border/80 p-4 text-[13px] shadow-xl"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium">{t("timeline.canvasClips")}</span>
          {videos.every((v) => placed.has(v.nodeId)) ? (
            <span className="text-xs text-muted-foreground">{t("timeline.allAdded")}</span>
          ) : (
            <Button
              data-film-confirm-add
              size="sm"
              className="h-7 rounded-full bg-foreground text-xs text-background hover:bg-foreground/90"
              variant="secondary"
              disabled={!available.length || locked}
              onClick={() => {
                if (onAdd(available)) {
                  setOpen(false);
                  setOrder([]);
                }
              }}
            >
              {available.length
                ? t("timeline.addSelected", { count: available.length })
                : t("timeline.addClips")}
            </Button>
          )}
        </div>
        <div className="grid min-h-0 grid-cols-3 gap-2 overflow-y-auto overscroll-contain p-0.5">
          {videos.map((v) => {
            const active = placed.has(v.nodeId);
            const index = available.indexOf(v.nodeId);
            const title = v.title || t("timeline.untitledVideo");
            return (
              <button
                type="button"
                data-film-option={v.nodeId}
                key={v.nodeId}
                className="group min-w-0 text-left text-xs focus-visible:outline-none"
                title={active ? t("timeline.inFilm") : title}
                aria-pressed={active || index >= 0}
                disabled={active || locked || (index < 0 && available.length + shots.length >= 100)}
                onClick={() =>
                  setOrder(
                    index < 0
                      ? [...available, v.nodeId]
                      : available.filter((id) => id !== v.nodeId),
                  )
                }
              >
                <span
                  className={cn(
                    "relative block aspect-[4/5] overflow-hidden rounded-xl bg-muted ring-foreground group-focus-visible:ring-2 group-hover:ring-1",
                    index >= 0 && "ring-2",
                  )}
                >
                  <video
                    preload="metadata"
                    muted
                    playsInline
                    src={nodeFlowVideoThumbnailUrl(v.mediaUrl!)}
                    className={cn("size-full object-cover", active && "opacity-50")}
                  />
                  {(active || index >= 0) && (
                    <span className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-foreground text-[11px] font-medium text-background">
                      {active ? (
                        <CheckIcon size={14} aria-label={t("timeline.inFilm")} />
                      ) : (
                        index + 1
                      )}
                    </span>
                  )}
                  <span className="absolute bottom-1.5 left-1.5 rounded-md bg-background/80 px-1.5 text-[11px] leading-5 tabular-nums">
                    {v.sourceDuration.toFixed(1)}s
                  </span>
                </span>
                <span className={cn("block truncate py-1.5", active && "text-muted-foreground")}>
                  {title}
                </span>
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
export interface MusicChoice {
  id: string;
  title: string;
  url: string;
}
function Tracks({
  items,
  current,
  pick,
}: {
  items: MusicChoice[];
  current: string | null;
  pick: (id: string) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const preview = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState("");
  const [error, setError] = useState("");
  useEffect(
    () => () => {
      preview.current?.pause();
      preview.current = null;
    },
    [],
  );
  function audition(item: MusicChoice) {
    preview.current?.pause();
    preview.current = null;
    setPlaying("");
    setError("");
    if (playing === item.id) return;
    const audio = new Audio(item.url);
    preview.current = audio;
    audio.volume = 0.55;
    audio.onended = () => {
      if (preview.current === audio) setPlaying("");
    };
    setPlaying(item.id);
    void audio.play().catch(() => {
      if (preview.current === audio) {
        setPlaying("");
        setError(item.id);
      }
    });
  }
  return (
    <>
      {items.map((item, index) => (
        <div key={item.id}>
          {index === 0 && (
            <div className="px-2 py-1.5 text-xs text-muted-foreground">{t("timeline.builtIn")}</div>
          )}
          {item.id.startsWith("node:") && !items[index - 1]?.id.startsWith("node:") && (
            <div className="mt-1 border-t border-border px-2 py-1.5 text-xs text-muted-foreground">
              {t("timeline.canvasAudio")}
            </div>
          )}
          <div className="flex items-center gap-1 rounded-xl p-1 hover:bg-accent">
            <Button
              variant="secondary"
              size="icon"
              className="size-7 rounded-full"
              data-film-audition={item.id}
              aria-label={`${t(playing === item.id ? "playlist.pause" : "playlist.play")} ${item.title}`}
              onClick={() => audition(item)}
            >
              {playing === item.id ? (
                <PauseIcon weight="fill" />
              ) : error === item.id ? (
                <ArrowClockwiseIcon />
              ) : (
                <PlayIcon weight="fill" />
              )}
            </Button>
            <Button
              data-film-track={item.id}
              variant="ghost"
              className="h-8 min-w-0 flex-1 justify-between px-2 text-[13px] font-normal text-foreground"
              onClick={() => pick(item.id)}
            >
              <span className="truncate">{item.title}</span>
              {current === item.id && <CheckIcon />}
            </Button>
          </div>
          {error === item.id && (
            <p role="alert" className="px-2 text-xs text-destructive">
              {t("timeline.audioError")}
            </p>
          )}
        </div>
      ))}
    </>
  );
}
export function MusicPicker({
  label,
  waveform,
  pending,
  selected,
  open,
  locked,
  onOpenChange,
  onSelect,
  current,
  tracks,
  upload,
  uploading,
  error,
}: {
  label: string | null;
  waveform?: ReactNode;
  pending?: boolean;
  selected: boolean;
  open: boolean;
  locked: boolean;
  onOpenChange: (value: boolean) => void;
  onSelect: (value: string) => void;
  current: string | null;
  tracks: MusicChoice[];
  upload?: () => void;
  uploading: boolean;
  error: boolean;
}) {
  const { t } = useTranslation("nodeFlow");
  const keys = {
    "rain-ambient": "timeline.musicRain",
    "soft-pulse": "timeline.musicSoftPulse",
    "night-air": "timeline.musicNightAir",
  };
  const builtins = Object.entries(NODE_FLOW_MUSIC_TRACK_URLS).map(([id, url]) => ({
    id,
    title: t(keys[id as keyof typeof keys]),
    url,
  }));
  const pick = (value: string) => {
    if (current !== value) onSelect(value);
    onOpenChange(false);
  };
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-film-music
          aria-pressed={selected}
          disabled={locked}
          className={cn(
            "relative flex size-full items-center justify-start gap-2 rounded-lg border px-2.5 text-xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-inset",
            label
              ? "border-transparent bg-muted hover:bg-accent/70"
              : "border-dashed border-border bg-muted/30 text-muted-foreground hover:bg-muted",
            selected && "ring-1 ring-foreground",
          )}
        >
          {label && (
            <span aria-hidden className="absolute inset-0 flex items-center rounded-lg">
              {waveform}
            </span>
          )}
          <span
            className={cn(
              "sticky left-2.5 flex min-w-0 max-w-64 items-center gap-2",
              label && "rounded-md bg-background/85 px-2 py-1",
            )}
          >
            {!label && <PlusIcon size={16} />}
            {uploading ? (
              <Shimmer>{t("timeline.uploading")}</Shimmer>
            ) : (
              <Shimmer active={pending ?? false} className="truncate">
                {label || t("timeline.addMusic")}
              </Shimmer>
            )}
            {error && (
              <span role="alert" data-timeline-music-upload-error className="text-destructive">
                {t("timeline.uploadFailed")}
              </span>
            )}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        sideOffset={8}
        collisionPadding={12}
        aria-label={t("timeline.music")}
        className="max-h-[min(440px,var(--radix-popover-content-available-height))] w-[min(316px,calc(100vw-24px))] overflow-y-auto overscroll-contain rounded-2xl border-border/80 p-2 shadow-xl"
      >
        {open && <Tracks items={[...builtins, ...tracks]} current={current} pick={pick} />}
        {upload && (
          <div className="mt-1 border-t border-border pt-1">
            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-start text-[13px]"
              onClick={() => {
                upload();
                onOpenChange(false);
              }}
              disabled={uploading}
            >
              <UploadSimpleIcon />
              {t("timeline.uploadMusic")}
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
