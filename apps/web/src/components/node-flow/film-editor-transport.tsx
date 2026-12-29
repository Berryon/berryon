import { PauseIcon, PlayIcon, SkipBackIcon, SkipForwardIcon } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { clock, frameAt, type Shot } from "./film-editor-cut";
export function FilmTransport({
  shots,
  time,
  displayTime,
  totalSeconds,
  playing,
  toggle,
  onSeek,
}: {
  shots: Shot[];
  time: number;
  displayTime: number;
  totalSeconds: number;
  playing: boolean;
  toggle: () => void;
  onSeek: (n: number) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const icon = "size-8 rounded-full";
  const transport = (direction: number) => {
    const frame = frameAt(shots, time);
    if (!frame) return;
    onSeek(
      direction === 1
        ? frame.start + frame.shot.duration
        : frame.offset > 0.15
          ? frame.start
          : frame.start - (shots[frame.index - 1]?.duration ?? 0),
    );
  };
  return (
    <div className="mx-auto flex h-14 w-full max-w-xl shrink-0 items-center gap-2 sm:gap-3 text-[11px] tabular-nums text-muted-foreground">
      <div className="flex items-center gap-1">
        <Button
          size="icon"
          className={icon}
          variant="ghost"
          aria-label={t("timeline.previous")}
          disabled={!time}
          onClick={() => transport(-1)}
        >
          <SkipBackIcon />
        </Button>
        <Button
          size="icon"
          variant="secondary"
          className="size-8 rounded-full bg-foreground text-background hover:bg-foreground/90"
          disabled={!shots.length}
          aria-label={t(playing ? "playlist.pause" : "playlist.play")}
          onClick={toggle}
        >
          {playing ? <PauseIcon weight="fill" /> : <PlayIcon weight="fill" />}
        </Button>
        <Button
          size="icon"
          className={icon}
          variant="ghost"
          aria-label={t("timeline.next")}
          disabled={time >= totalSeconds}
          onClick={() => transport(1)}
        >
          <SkipForwardIcon />
        </Button>
      </div>
      <span className="text-foreground">{clock(displayTime, true)}</span>
      <input
        type="range"
        aria-label={t("timeline.seek")}
        onKeyDown={(event) => {
          if (event.key === " ") {
            event.preventDefault();
            if (!event.repeat) toggle();
          }
        }}
        className="h-1 min-w-0 flex-1 cursor-pointer accent-foreground [&::-webkit-slider-thumb]:scale-75"
        min={0}
        max={totalSeconds}
        step={1 / 30}
        value={displayTime}
        onChange={(event) => onSeek(Number(event.target.value))}
      />
      {clock(totalSeconds, true)}
    </div>
  );
}
