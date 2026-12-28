import { FilmStripIcon, MusicNotesIcon, PlusIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { memo, type PointerEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { usePointerDrag } from "@/hooks/use-pointer-drag";
import type { NodeFlowTimelineCandidate, NodeFlowTimelinePlan } from "@/lib/node-flow-timeline";
import { cn } from "@/lib/utils";
import { clock, type Shot, startOf, type Trim, trimBy } from "./film-editor-cut";

const Frames = memo(function Frames({ shot }: { shot: Shot }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const { mediaUrl, trimStart, duration } = shot;
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !mediaUrl) return;
    const video = document.createElement("video");
    setFailed(false);
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    const count = Math.min(14, Math.max(1, Math.ceil(duration * 1.8)));
    const cell = 96;
    canvas.width = count * cell;
    canvas.height = 144;
    const ctx = canvas.getContext("2d");
    let index = 0;
    function sample() {
      const target = Math.max(
        0,
        Math.min(video.duration - 0.02, trimStart + ((index + 0.35) * duration) / count),
      );
      if (target === video.currentTime && video.readyState >= 2) draw();
      else video.currentTime = target;
    }
    function draw() {
      if (!ctx || video.readyState < 2 || index >= count) return;
      const scale = Math.max(cell / video.videoWidth, 144 / video.videoHeight);
      const w = cell / scale,
        h = 144 / scale;
      for (let i = index; i < count; i++)
        ctx.drawImage(
          video,
          (video.videoWidth - w) / 2,
          (video.videoHeight - h) / 2,
          w,
          h,
          i * cell,
          0,
          cell,
          144,
        );
      index++;
      if (index < count) sample();
    }
    video.onloadedmetadata = sample;
    video.onseeked = draw;
    video.onerror = () => setFailed(true);
    video.src = mediaUrl;
    return () => {
      video.onloadedmetadata = video.onseeked = video.onerror = null;
      video.removeAttribute("src");
      video.load();
    };
  }, [mediaUrl, trimStart, duration]);
  return (
    <>
      <canvas ref={ref} className="absolute inset-0 size-full object-cover" />
      {failed && (
        <WarningCircleIcon className="absolute right-3 bottom-2 text-destructive" size={16} />
      )}
    </>
  );
});

export function FilmStrip({
  plan,
  selected,
  locked,
  time,
  zoom,
  playing,
  candidates,
  music,
  onMusic,
  onAdd,
  onSeek,
  onPick,
  onReorder,
  onTrim,
  onPreview,
}: {
  plan: NodeFlowTimelinePlan;
  selected: string | null;
  locked: boolean;
  time: number;
  zoom: number;
  playing: boolean;
  candidates: NodeFlowTimelineCandidate[];
  music: string | null;
  onMusic: () => void;
  onAdd: (id: string) => void;
  onSeek: (time: number) => void;
  onPick: (id: string, time: number) => void;
  onReorder: (id: string, target: string) => void;
  onTrim: (trim: Trim) => void;
  onPreview: (trim: Trim | null) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const scroll = useRef<HTMLDivElement>(null);
  const lane = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState(820);
  const [drag, setDrag] = useState<{ id: string; delta: number; target: string } | null>(null);
  const [preview, setPreview] = useState<Trim | null>(null);
  const { shots, totalSeconds } = plan;
  const pps = Math.max(32, Math.min(92, (viewport - 76) / Math.max(1, totalSeconds))) * zoom;
  const width = pps * totalSeconds;
  const startDrag = usePointerDrag(
    JSON.stringify([locked, shots.map((s) => [s.nodeId, s.trimStart, s.trimEnd])]),
  );
  useLayoutEffect(() => {
    const element = scroll.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setViewport(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const el = scroll.current;
    if (!el || drag || preview) return;
    const x = time * pps;
    if (x < el.scrollLeft || x > el.scrollLeft + viewport - 18)
      el.scrollLeft = Math.max(0, x - (playing ? viewport * 0.2 : viewport / 2));
  }, [time, pps, viewport, playing, drag, preview]);

  function localX(clientX: number) {
    return clientX - (lane.current?.getBoundingClientRect().left ?? 0);
  }
  function scrub(e: PointerEvent<HTMLElement>) {
    if (e.button !== 0 || !e.isPrimary) return;
    const seek = (x: number) => onSeek(Math.min(totalSeconds, Math.max(0, localX(x) / pps)));
    seek(e.clientX);
    startDrag(e, { move: (event) => seek(event.clientX) });
  }
  function begin(e: PointerEvent<HTMLElement>, shot: Shot, edge?: Trim["edge"]) {
    if (e.button !== 0 || !e.isPrimary) return;
    const start = startOf(shots, shot.nodeId);
    const origin = localX(e.clientX);
    onPick(
      shot.nodeId,
      edge ? start : Math.min(start + shot.duration - 0.001, Math.max(start, origin / pps)),
    );
    if (locked) return;
    let target = shot.nodeId;
    let changed: Trim | null = null;
    const clear = () => {
      setDrag(null);
      setPreview(null);
      onPreview(null);
    };
    startDrag(e, {
      move: (event) => {
        const el = scroll.current;
        if (el) {
          const bounds = el.getBoundingClientRect();
          if (event.clientX < bounds.left + 16) el.scrollLeft -= 12;
          else if (event.clientX > bounds.right - 16) el.scrollLeft += 12;
        }
        const delta = localX(event.clientX) - origin;
        if (edge) {
          changed = trimBy(shot, edge, delta / pps);
          setPreview(changed);
          onPreview(changed);
          return;
        }
        if (Math.abs(delta) < 4) {
          target = shot.nodeId;
          setDrag(null);
          return;
        }
        const center = localX(event.clientX) / pps;
        let cursor = 0;
        target = shot.nodeId;
        for (const other of shots) {
          const mid = cursor + other.duration / 2;
          if (other === shot && center < mid) break;
          if ((cursor < start && center <= mid) || (cursor > start && center >= mid)) {
            target = other.nodeId;
            if (cursor < start) break;
          }
          cursor += other.duration;
        }
        setDrag({ id: shot.nodeId, target, delta });
      },
      finish: () => {
        clear();
        if (changed) onTrim(changed);
        else if (target !== shot.nodeId) onReorder(shot.nodeId, target);
      },
      cancel: clear,
    });
  }
  const interval = [1, 2, 5, 10, 20, 30, 60].find((n) => n * pps >= 64) ?? 60;
  const x = preview
    ? startOf(shots, preview.nodeId) * pps +
      (preview.edge === "start"
        ? preview.trimStart - (shots.find((s) => s.nodeId === preview.nodeId)?.trimStart ?? 0)
        : preview.trimEnd - preview.trimStart) *
        pps
    : time * pps;
  return (
    <div className="flex min-w-0 select-none gap-2 px-3 pb-3 sm:gap-4 sm:px-5 sm:pb-5">
      <div className="flex w-6 shrink-0 flex-col items-center gap-2 pt-8 text-muted-foreground">
        <div className="grid h-16 place-items-center">
          <FilmStripIcon size={16} />
        </div>
        <div className="grid h-10 place-items-center">
          <MusicNotesIcon size={16} />
        </div>
      </div>
      <div
        ref={scroll}
        className="min-w-0 flex-1 overflow-x-auto overscroll-contain [scrollbar-width:thin]"
      >
        <div ref={lane} className="relative ml-2 pb-2" style={{ width: width + 64 }}>
          <div
            className="relative h-8 touch-none cursor-ew-resize"
            onPointerDown={scrub}
            aria-hidden
          >
            {Array.from(
              { length: Math.floor((totalSeconds * 4) / interval) + 1 },
              (_, i) => (i * interval) / 4,
            ).map((s, i) => (
              <span
                key={s}
                style={{ left: s * pps }}
                className={cn(
                  "absolute bottom-1 text-[11px] tabular-nums text-muted-foreground",
                  i % 4 ? "h-1 border-l border-muted-foreground/50" : "pb-0.5",
                )}
              >
                {i % 4 === 0 ? clock(s) : null}
              </span>
            ))}
          </div>
          <div className="flex h-16 items-center">
            {shots.map((shot, i) => {
              const active = shot.nodeId === selected;
              const moving = drag?.id === shot.nodeId;
              const target = drag?.target === shot.nodeId && !moving;
              const trimming = preview?.nodeId === shot.nodeId ? preview : null;
              const duration = trimming ? trimming.trimEnd - trimming.trimStart : shot.duration;
              return (
                <div
                  key={shot.nodeId}
                  className="relative h-full shrink-0 px-0.5"
                  style={{ width: shot.duration * pps }}
                >
                  <div
                    className={cn(
                      "absolute inset-y-0 rounded-lg bg-muted",
                      active && "z-10 ring-2 ring-foreground",
                      moving && "z-20 opacity-80 shadow-lg",
                      target &&
                        (startOf(shots, drag.id) < startOf(shots, shot.nodeId)
                          ? "border-r-4 border-foreground"
                          : "border-l-4 border-foreground"),
                    )}
                    style={{
                      left: 2 + (trimming ? trimming.trimStart - shot.trimStart : 0) * pps,
                      width: Math.max(4, duration * pps - 4),
                      transform: moving ? `translate(${drag.delta}px,-5px)` : undefined,
                    }}
                  >
                    <button
                      type="button"
                      data-film-clip={shot.nodeId}
                      aria-label={shot.title || t("timeline.untitledVideo")}
                      aria-pressed={active}
                      title={shot.title}
                      className="relative block size-full touch-none cursor-grab overflow-hidden rounded-lg focus-visible:ring-2 focus-visible:ring-foreground active:cursor-grabbing"
                      onPointerDown={(e) => begin(e, shot)}
                      onClick={(e) => {
                        if (e.detail === 0) onPick(shot.nodeId, startOf(shots, shot.nodeId));
                      }}
                      onKeyDown={(e) => {
                        if (locked || !e.altKey || !["ArrowLeft", "ArrowRight"].includes(e.key))
                          return;
                        e.preventDefault();
                        const other = shots[i + (e.key === "ArrowLeft" ? -1 : 1)];
                        if (other) onReorder(shot.nodeId, other.nodeId);
                      }}
                    >
                      <Frames shot={shot} />
                      <span className="absolute bottom-1 left-3 max-w-[calc(100%-1.5rem)] truncate rounded bg-background/80 px-1.5 py-0.5 text-[11px] tabular-nums">
                        {duration.toFixed(1)}s
                      </span>
                    </button>
                    {!locked &&
                      (["start", "end"] as const).map((edge) => (
                        <button
                          key={edge}
                          type="button"
                          aria-label={t(
                            edge === "start" ? "timeline.trimStart" : "timeline.trimEnd",
                          )}
                          data-film-edge={edge}
                          onPointerDown={(e) => begin(e, shot, edge)}
                          onKeyDown={(e) => {
                            if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                            e.preventDefault();
                            onTrim(trimBy(shot, edge, e.key === "ArrowLeft" ? -1 / 30 : 1 / 30));
                          }}
                          className={cn(
                            "absolute inset-y-0 grid w-2.5 touch-none cursor-ew-resize place-items-center bg-foreground hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring",
                            edge === "start" ? "left-0 rounded-l-md" : "right-0 rounded-r-md",
                            !active && "opacity-0",
                          )}
                        >
                          <span className="h-4 w-0.5 rounded-full bg-background/70" />
                        </button>
                      ))}
                  </div>
                </div>
              );
            })}
            {candidates.length > 0 && !locked && (
              <label
                title={t("timeline.addShot")}
                className="relative ml-3 grid size-8 place-items-center rounded-full bg-muted hover:bg-accent focus-within:ring-2"
              >
                <PlusIcon size={16} />
                <select
                  aria-label={t("timeline.addShot")}
                  data-timeline-add-shot
                  className="absolute inset-0 size-full cursor-pointer opacity-0"
                  value=""
                  onChange={(e) => onAdd(e.target.value)}
                >
                  <option value="" disabled>
                    {t("timeline.addShot")}
                  </option>
                  {candidates.map((c) => (
                    <option key={c.nodeId} value={c.nodeId}>
                      {c.title || t("timeline.untitledVideo")}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {shots.length > 0 && (
            <button
              type="button"
              data-film-music
              onClick={onMusic}
              aria-pressed={selected === null}
              className={cn(
                "mt-2 flex h-10 min-w-32 items-center gap-2 truncate rounded-lg border px-3 text-xs",
                music
                  ? "border-border bg-accent"
                  : "border-dashed border-border bg-muted/30 text-muted-foreground hover:bg-muted",
                selected === null && "ring-1 ring-foreground",
              )}
              style={{ width: width || "100%" }}
            >
              {music ? <MusicNotesIcon size={16} /> : <PlusIcon size={16} />}
              <span className="sticky left-3 truncate">{music || t("timeline.addMusic")}</span>
            </button>
          )}
          <div
            className="pointer-events-none absolute inset-y-0 z-30 w-px bg-foreground shadow-sm"
            style={{ left: x }}
          >
            <div className="absolute -left-1 top-0 size-[9px] rounded-b-full bg-foreground" />
          </div>
        </div>
      </div>
    </div>
  );
}
