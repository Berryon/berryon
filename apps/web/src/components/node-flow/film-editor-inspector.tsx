import { MicrophoneIcon, SpeakerHighIcon } from "@phosphor-icons/react";
import { type ReactNode, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { isComposingKey } from "@/lib/ime-keyboard";
import {
  NODE_FLOW_FILM_QUALITIES,
  resolveNodeFlowFilmAspectRatio,
  resolveNodeFlowFilmOutput,
} from "@/lib/node-flow-film-quality";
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
import { LiveSettings } from "./film-editor-live";

function Caption({ shot, commit }: { shot: Shot; commit: Commit }) {
  const { t } = useTranslation("nodeFlow");
  const [draft, setDraft] = useState<string | null>(null);
  const id = useId();
  const group = useRef("");
  return (
    <label htmlFor={id} className="grid gap-2">
      <span className="flex items-center gap-2">
        <MicrophoneIcon size={16} />
        {t("timeline.narration")}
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
        onKeyDown={(event) => {
          if (event.key !== "Escape" || isComposingKey(event.nativeEvent)) return;
          event.preventDefault();
          event.currentTarget.closest<HTMLElement>("[data-film-workspace]")?.focus();
        }}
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
function Volume({
  plan,
  kind,
  commit,
}: {
  plan: NodeFlowTimelinePlan;
  kind: "shotAudioVolume" | "musicVolume";
  commit: Commit;
}) {
  const { t } = useTranslation("nodeFlow");
  const group = useRef("");
  const value = Math.round(plan.audio[kind] * 100);
  const film = kind === "shotAudioVolume";
  return (
    <label className="grid gap-3">
      <span className="flex items-center gap-2">
        <SpeakerHighIcon size={16} />
        {t(film ? "timeline.shotVolume" : "timeline.musicVolume")}
        {film && <span className="text-xs text-muted-foreground">{t("timeline.wholeFilm")}</span>}
        <span className="ml-auto text-xs tabular-nums text-muted-foreground">{value}%</span>
      </span>
      <input
        type="range"
        data-film-volume={kind}
        className="h-1 w-full cursor-pointer accent-foreground [&::-webkit-slider-thumb]:scale-75"
        min={0}
        max={100}
        value={value}
        onPointerDown={() => {
          group.current = crypto.randomUUID();
        }}
        onChange={(e) => {
          const v = Number(e.target.value) / 100;
          commit((doc) => setNodeFlowTimelineAudio(doc, { [kind]: v }), group.current || undefined);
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
  live,
  source,
  musicSelected,
  subtitles,
  onSubtitles,
  locked,
}: {
  plan: NodeFlowTimelinePlan;
  shot?: Shot;
  music: string | null;
  commit: Commit;
  voiceover: ReactNode;
  live?: ReactNode;
  source: ReactNode;
  musicSelected: boolean;
  subtitles: boolean;
  onSubtitles: (v: boolean) => void;
  locked: boolean;
}) {
  const { t } = useTranslation("nodeFlow");
  const id = useId();
  const srt = buildNodeFlowSrt(plan);
  const aspectRatio = resolveNodeFlowFilmAspectRatio(
    plan.shots.map((s) => ({ width: s.width ?? 0, height: s.height ?? 0, seconds: s.duration })),
  );

  return (
    <fieldset disabled={locked} className="flex min-w-0 flex-col gap-5 p-5 text-[13px]">
      <div className="flex items-center gap-2">
        <h2 className="min-w-0 flex-1 truncate text-sm font-medium" title={shot?.title}>
          {shot
            ? shot.title || t("timeline.untitledVideo")
            : musicSelected
              ? music
              : t("timeline.filmSettings")}
        </h2>
        {shot && (
          <span className="text-xs tabular-nums text-muted-foreground">
            {shot.duration.toFixed(1)}s
          </span>
        )}
      </div>

      {live}
      {shot && !(live && shot.lines?.length) && (
        <div className="grid gap-2">
          <Caption key={`caption-${shot.nodeId}`} shot={shot} commit={commit} />
          {voiceover}
        </div>
      )}
      <Volume
        key={musicSelected ? "music" : "clips"}
        plan={plan}
        kind={musicSelected ? "musicVolume" : "shotAudioVolume"}
        commit={commit}
      />
      {!shot && !musicSelected && music && (
        <Volume plan={plan} kind="musicVolume" commit={commit} />
      )}
      {musicSelected && source}
      {!shot && !musicSelected && (
        <div className="grid gap-4 border-t border-border pt-4 text-xs">
          <label htmlFor={`${id}subtitles`} className="flex items-center justify-between gap-2">
            {t("timeline.subtitles")}
            <Switch
              id={`${id}subtitles`}
              className="data-[state=checked]:bg-foreground"
              checked={subtitles}
              onCheckedChange={onSubtitles}
            />
          </label>
          <LiveSettings plan={plan} commit={commit} />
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
          <div className="grid gap-2">
            {t("timeline.quality")}
            <div className="flex gap-1 rounded-xl bg-muted p-1" title={t("timeline.qualityHint")}>
              {NODE_FLOW_FILM_QUALITIES.map((q) => (
                <Button
                  key={q}
                  data-timeline-quality={q}
                  size="sm"
                  variant="ghost"
                  aria-pressed={plan.exportQuality === q}
                  className={cn(
                    "h-11 flex-1 flex-col gap-0 rounded-lg px-1 text-xs",
                    plan.exportQuality === q && "bg-background text-foreground",
                  )}
                  onClick={() => commit((doc) => setNodeFlowTimelineExportQuality(doc, q))}
                >
                  {q}
                  <span className="text-[11px] text-muted-foreground">
                    {Number(
                      (resolveNodeFlowFilmOutput(q, aspectRatio).videoBitrate / 1000000).toFixed(2),
                    )}{" "}
                    Mbps
                  </span>
                </Button>
              ))}
            </div>
          </div>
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
      )}
    </fieldset>
  );
}
