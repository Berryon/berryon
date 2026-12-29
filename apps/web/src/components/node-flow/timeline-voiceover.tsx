import {
  CaretDownIcon,
  CheckIcon,
  MicrophoneIcon,
  PauseIcon,
  PlayIcon,
  TrashIcon,
  UploadSimpleIcon,
  WaveformIcon,
} from "@phosphor-icons/react";
import type { NodeFlowDocument } from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Shimmer } from "@/components/ui/shimmer";
import type { AudioPeaks } from "@/lib/audio-peaks";
import { useBillingEnabled } from "@/lib/billing-display";
import { formatFilmCost } from "@/lib/flow-agent-film-summary";
import { isFilmVoicePending } from "@/lib/node-flow-film-sound";
import {
  audioDisplayName,
  type NodeFlowTimelineShotPlan,
  updateNodeFlowTimelineShot,
} from "@/lib/node-flow-timeline";
import { filmVoiceLabel, isFilmVoiceStale, quoteFilmVoice } from "./film-editor-voices";
import { Waveform } from "./film-editor-waveform";
import type { NodeFlowTimelineAudioUpload } from "./timeline";
import type { BeginVoiceoverChange } from "./voiceover-changes";

const WAVE_WIDTH = 148;

type TimelinePatch = (
  update: (current: NodeFlowDocument) => NodeFlowDocument,
  isCurrent: () => boolean,
) => Promise<boolean>;

export type RequestFilmVoice = (shotId: string, text: string) => unknown;

function VoicePlayer({
  url,
  seconds,
  peaks,
  filmPlaying,
  onPlay,
}: {
  url: string;
  seconds?: number;
  peaks?: AudioPeaks;
  filmPlaying: boolean;
  onPlay: () => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [progress, setProgress] = useState(0);
  const [measured, setMeasured] = useState<number>();
  const length = peaks?.seconds ?? seconds ?? measured;
  useEffect(() => {
    if (filmPlaying) audio.current?.pause();
  }, [filmPlaying]);
  const toggle = () => {
    const player = audio.current;
    if (!player) return;
    if (playing) {
      player.pause();
      return;
    }
    onPlay();
    setFailed(false);
    setPlaying(true);
    void Promise.resolve(player.play()).catch((error: unknown) => {
      setPlaying(false);
      if (!(error instanceof DOMException && error.name === "AbortError")) setFailed(true);
    });
  };
  const wave = { peaks, seconds: length ?? 1, width: WAVE_WIDTH, height: 18 };
  return (
    <>
      <div className="flex h-10 items-center gap-2.5 rounded-xl bg-muted px-2">
        {/* biome-ignore lint/a11y/useMediaCaption: the narration text sits right above the player */}
        <audio
          ref={audio}
          src={url}
          preload="metadata"
          onLoadedMetadata={(event) => {
            const { duration } = event.currentTarget;
            if (Number.isFinite(duration)) setMeasured(duration);
          }}
          onTimeUpdate={(event) => {
            const { currentTime, duration } = event.currentTarget;
            setProgress(duration > 0 ? currentTime / duration : 0);
          }}
          onPause={() => setPlaying(false)}
          onEnded={(event) => {
            event.currentTarget.currentTime = 0;
            setPlaying(false);
            setProgress(0);
          }}
        />
        <Button
          type="button"
          size="icon"
          variant="secondary"
          data-film-voice-play
          className="size-6 shrink-0 rounded-full bg-foreground text-background hover:bg-foreground/90 [&_svg]:size-3"
          aria-label={t(playing ? "timeline.pauseVoice" : "timeline.playVoice")}
          onClick={toggle}
        >
          {playing ? <PauseIcon weight="fill" /> : <PlayIcon weight="fill" />}
        </Button>
        <span className="relative min-w-0 flex-1 overflow-hidden">
          <Waveform {...wave} className="block text-muted-foreground" />
          <span
            className="absolute inset-y-0 left-0 overflow-hidden"
            style={{ width: WAVE_WIDTH * progress }}
          >
            <Waveform {...wave} className="block text-foreground" />
          </span>
        </span>
        {length !== undefined && (
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
            {length.toFixed(1)}s
          </span>
        )}
      </div>
      {failed && (
        <p role="alert" className="text-xs text-destructive">
          {t("timeline.voiceError")}
        </p>
      )}
    </>
  );
}

export function VoiceoverControl({
  document,
  shot,
  uploadAudio,
  beginChange,
  apply,
  audioNodes = [],
  peaks,
  seconds,
  generating = false,
  failed = false,
  filmPlaying = false,
  disabled = false,
  onPlay = () => {},
  onRequestVoice,
}: {
  document: NodeFlowDocument;
  shot: NodeFlowTimelineShotPlan;
  uploadAudio?: NodeFlowTimelineAudioUpload;
  apply: TimelinePatch;
  beginChange: BeginVoiceoverChange;
  audioNodes?: ReadonlyArray<{ nodeId: string; title: string }>;
  peaks?: AudioPeaks;
  seconds?: number;
  generating?: boolean;
  failed?: boolean;
  filmPlaying?: boolean;
  disabled?: boolean;
  onPlay?: () => void;
  onRequestVoice?: RequestFilmVoice;
}) {
  const { t } = useTranslation("nodeFlow");
  const billingEnabled = useBillingEnabled();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(false);
  const url = shot.voiceoverUrl;
  const boundNodeId = shot.voiceoverNodeId ?? null;
  const text = shot.narration.trim();
  const pending = isFilmVoicePending(shot);
  const stale = !generating && isFilmVoiceStale(document, shot);
  const bindNode = async (voiceoverNodeId: string | null) => {
    const isCurrent = beginChange(shot.nodeId);
    setUploading(false);
    setError(false);
    const saved = await apply(
      (current) => updateNodeFlowTimelineShot(current, shot.nodeId, { voiceoverNodeId }),
      isCurrent,
    );
    if (!saved && isCurrent()) setError(true);
  };
  const handleFile = async (file: File | undefined) => {
    if (!file || !uploadAudio) return;
    const isCurrent = beginChange(shot.nodeId);
    setUploading(true);
    setError(false);
    try {
      const uploaded = await uploadAudio(file, { kind: "voiceover", nodeId: shot.nodeId });
      if (!isCurrent()) return;
      const saved = await apply(
        (current) =>
          updateNodeFlowTimelineShot(current, shot.nodeId, {
            voiceoverUrl: uploaded.url,
            voiceoverName: uploaded.name,
          }),
        isCurrent,
      );
      if (!saved && isCurrent()) setError(true);
    } catch {
      if (isCurrent()) setError(true);
    } finally {
      if (isCurrent()) setUploading(false);
    }
  };
  const named = filmVoiceLabel(document, shot, t);
  let label = t("timeline.addVoice");
  if (url) label = named ?? audioDisplayName(url);
  else if (boundNodeId) label = named ?? t("timeline.untitledAudio");
  const bound = !!url || !!boundNodeId;
  const requestable =
    !!onRequestVoice && !!text && !generating && !uploading && (stale || failed || !url);
  const quote = requestable ? quoteFilmVoice(document, shot, billingEnabled) : null;
  const price = billingEnabled && quote !== null ? formatFilmCost(quote) : "";
  return (
    <div className="grid gap-2">
      {url && (
        <VoicePlayer
          key={url}
          url={url}
          seconds={seconds}
          peaks={peaks}
          filmPlaying={filmPlaying}
          onPlay={onPlay}
        />
      )}
      {(generating || (pending && !requestable)) && (
        <div
          role="status"
          data-film-voice-pending
          className="flex h-10 items-center gap-2 rounded-xl bg-muted px-3 text-xs text-muted-foreground"
        >
          <WaveformIcon size={16} />
          <Shimmer>{t("timeline.voicePending")}</Shimmer>
        </div>
      )}
      {failed && !generating && (
        <p role="status" data-film-voice-failed className="text-xs text-destructive">
          {t("timeline.voiceFailed")}
        </p>
      )}
      {stale && !failed && (
        <p role="status" data-film-voice-stale className="text-xs text-muted-foreground">
          {t("timeline.voiceStale")}
        </p>
      )}
      {requestable && (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          data-film-request-voice
          disabled={disabled}
          className="h-9 rounded-xl bg-foreground text-xs text-background hover:bg-foreground/90"
          onClick={() => onRequestVoice?.(shot.nodeId, text)}
        >
          {t(url && !failed ? "timeline.updateVoice" : "timeline.createVoice", { price }).trim()}
        </Button>
      )}
      <DropdownMenu modal={false} handoffScope={shot.nodeId}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            data-film-voice-menu
            data-timeline-voiceover={bound || undefined}
            aria-label={bound ? `${t("timeline.voiceMenu")}: ${label}` : label}
            className="h-9 w-full justify-between rounded-xl bg-muted px-3 text-[13px] font-normal text-foreground hover:bg-accent"
          >
            <span className="flex min-w-0 items-center gap-2">
              {!bound && !uploading && <MicrophoneIcon className="text-muted-foreground" />}
              {uploading ? (
                <Shimmer>{t("timeline.uploading")}</Shimmer>
              ) : (
                <span className="truncate">{label}</span>
              )}
            </span>
            <CaretDownIcon className="text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          collisionPadding={12}
          className="max-h-[min(360px,var(--radix-dropdown-menu-content-available-height))] w-(--radix-dropdown-menu-trigger-width) overflow-y-auto overscroll-contain rounded-xl text-[13px]"
        >
          <DropdownMenuItem
            data-timeline-voiceover-upload
            disabled={!uploadAudio || uploading}
            onSelect={() => inputRef.current?.click()}
          >
            <UploadSimpleIcon />
            {t("timeline.uploadVoiceover")}
          </DropdownMenuItem>
          {audioNodes.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                {t("timeline.canvasAudio")}
              </DropdownMenuLabel>
              {audioNodes.map((node) => (
                <DropdownMenuItem
                  key={node.nodeId}
                  data-voice-choice={node.nodeId}
                  onSelect={() => {
                    if (node.nodeId !== boundNodeId) void bindNode(node.nodeId);
                  }}
                >
                  <span className="min-w-0 flex-1 truncate">
                    {node.title || t("timeline.untitledAudio")}
                  </span>
                  {node.nodeId === boundNodeId && <CheckIcon />}
                </DropdownMenuItem>
              ))}
            </>
          )}
          {bound && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem data-timeline-voiceover-clear onSelect={() => void bindNode(null)}>
                <TrashIcon />
                {t("timeline.removeVoiceover")}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <input
        ref={inputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        data-timeline-voiceover-upload-input
        aria-label={t("timeline.uploadVoiceover")}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          void handleFile(file);
        }}
      />
      {error && (
        <p className="text-xs text-destructive" role="alert" data-timeline-voiceover-upload-error>
          {t("timeline.uploadFailed")}
        </p>
      )}
    </div>
  );
}
