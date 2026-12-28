import {
  CaretDownIcon,
  ClosedCaptioningIcon,
  SlidersHorizontalIcon,
  SpeakerHighIcon,
} from "@phosphor-icons/react";
import { type ReactNode, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { isNodeFlowFilmQuality, NODE_FLOW_FILM_QUALITIES } from "@/lib/node-flow-film-quality";
import {
  buildNodeFlowSrt,
  type NodeFlowTimelinePlan,
  setNodeFlowTimelineAudio,
  setNodeFlowTimelineExportQuality,
  setNodeFlowTimelineTransition,
  updateNodeFlowTimelineShot,
} from "@/lib/node-flow-timeline";
import { cn } from "@/lib/utils";
import type { Commit, Shot } from "./film-editor-cut";

export const fieldClass =
  "h-9 w-full truncate rounded-xl border border-border bg-muted px-3 text-xs outline-none focus-visible:ring-1 focus-visible:ring-ring";
function Caption({ shot, commit }: { shot: Shot; commit: Commit }) {
  const { t } = useTranslation("nodeFlow");
  const [draft, setDraft] = useState<string | null>(null);
  const id = useId();
  const group = useRef("");
  return (
    <label htmlFor={id} className="grid gap-2">
      <span className="flex items-center gap-2">
        <ClosedCaptioningIcon size={16} />
        {t("timeline.caption")}
      </span>
      <Textarea
        id={id}
        maxLength={300}
        rows={3}
        className="min-h-16 resize-none rounded-xl bg-muted text-[13px] md:text-[13px]"
        data-timeline-narration
        value={draft ?? shot.narration}
        placeholder={t("timeline.narrationPlaceholder")}
        onFocus={() => {
          group.current = crypto.randomUUID();
        }}
        onBlur={() => setDraft(null)}
        onChange={(e) => {
          const narration = e.target.value;
          setDraft(narration);
          commit(
            (doc) => updateNodeFlowTimelineShot(doc, shot.nodeId, { narration }),
            group.current,
          );
        }}
      />
    </label>
  );
}
export function Inspector({
  plan,
  shot,
  music,
  commit,
  voiceover,
  source,
  subtitles,
  onSubtitles,
  locked,
}: {
  plan: NodeFlowTimelinePlan;
  shot?: Shot;
  music: string | null;
  commit: Commit;
  voiceover: ReactNode;
  source: ReactNode;
  subtitles: boolean;
  onSubtitles: (v: boolean) => void;
  locked: boolean;
}) {
  const { t } = useTranslation("nodeFlow");
  const id = useId();
  const group = useRef("");
  const volume = shot ? "shotAudioVolume" : "musicVolume";
  const value = Math.round(plan.audio[volume] * 100);
  const srt = buildNodeFlowSrt(plan);
  return (
    <fieldset disabled={locked} className="flex min-w-0 flex-col gap-5 p-5 text-[13px]">
      <div className="flex items-center gap-2">
        <h2 className="min-w-0 flex-1 truncate text-sm font-medium" title={shot?.title}>
          {shot ? shot.title || t("timeline.untitledVideo") : t("timeline.music")}
        </h2>
        {shot && (
          <span className="text-xs tabular-nums text-muted-foreground">
            {shot.duration.toFixed(1)}s
          </span>
        )}
      </div>
      {!shot && source}
      {(shot || music) && (
        <label className="grid gap-3">
          <span className="flex items-center gap-2">
            <SpeakerHighIcon size={16} />
            {t(shot ? "timeline.shotVolume" : "timeline.musicVolume")}
            <span className="ml-auto text-xs tabular-nums text-muted-foreground">{value}%</span>
          </span>
          <input
            type="range"
            className="h-1 w-full cursor-pointer accent-foreground [&::-webkit-slider-thumb]:scale-75"
            min={0}
            max={100}
            value={value}
            onPointerDown={() => {
              group.current = crypto.randomUUID();
            }}
            onChange={(e) => {
              const v = Number(e.target.value) / 100;
              commit(
                (doc) => setNodeFlowTimelineAudio(doc, { [volume]: v }),
                group.current || undefined,
              );
            }}
          />
        </label>
      )}
      {shot && (
        <>
          <Caption key={`caption-${shot.nodeId}`} shot={shot} commit={commit} />
          {voiceover}
        </>
      )}
      <details className="group border-t border-border pt-4">
        <summary className="flex cursor-pointer list-none items-center gap-2 text-muted-foreground hover:text-foreground">
          <SlidersHorizontalIcon size={16} />
          {t("timeline.advanced")}
          <CaretDownIcon className="ml-auto group-open:rotate-180" size={16} />
        </summary>
        <div className="mt-4 grid gap-4 text-xs">
          <label htmlFor={`${id}subtitles`} className="flex items-center justify-between gap-2">
            {t("timeline.subtitles")}
            <Switch
              id={`${id}subtitles`}
              className="data-[state=checked]:bg-foreground"
              checked={subtitles}
              onCheckedChange={onSubtitles}
            />
          </label>
          {srt && (
            <a
              className="text-muted-foreground underline"
              download="berryon-film.srt"
              href={`data:application/x-subrip;charset=utf-8,${encodeURIComponent(srt)}`}
            >
              {t("timeline.exportSrt")}
            </a>
          )}
          {music && (
            <label htmlFor={`${id}duckMusic`} className="flex items-center justify-between gap-2">
              {t("timeline.duckMusic")}
              <Switch
                id={`${id}duckMusic`}
                className="data-[state=checked]:bg-foreground"
                checked={plan.audio.duckMusic}
                onCheckedChange={(duckMusic) =>
                  commit((doc) => setNodeFlowTimelineAudio(doc, { duckMusic }))
                }
              />
            </label>
          )}
          <label className="grid gap-2">
            {t("timeline.quality")}
            <select
              className={fieldClass}
              data-timeline-quality
              value={plan.exportQuality}
              title={t("timeline.qualityHint")}
              onChange={(e) => {
                const quality = e.target.value;
                if (isNodeFlowFilmQuality(quality))
                  commit((doc) => setNodeFlowTimelineExportQuality(doc, quality));
              }}
            >
              {NODE_FLOW_FILM_QUALITIES.map((q) => (
                <option key={q} value={q}>
                  {t(`timeline.quality${q}`)}
                </option>
              ))}
            </select>
          </label>
          <div className="grid gap-2">
            {t("timeline.transition")}
            <div className="flex rounded-xl bg-muted p-1">
              {(["cut", "fade"] as const).map((option) => (
                <Button
                  key={option}
                  variant="ghost"
                  size="sm"
                  className={cn(
                    "h-7 flex-1 text-xs",
                    plan.transition === option && "bg-background text-foreground",
                  )}
                  aria-pressed={plan.transition === option}
                  onClick={() => commit((doc) => setNodeFlowTimelineTransition(doc, option))}
                >
                  {t(option === "cut" ? "timeline.transitionCut" : "timeline.transitionFade")}
                </Button>
              ))}
            </div>
          </div>
        </div>
      </details>
    </fieldset>
  );
}
