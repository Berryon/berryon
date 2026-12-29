import { ScissorsIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { Shimmer } from "@/components/ui/shimmer";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { AudioPeaks } from "@/lib/audio-peaks";
import { cn } from "@/lib/utils";
import type { FilmVoiceBlock } from "./film-editor-voices";
import { Waveform } from "./film-editor-waveform";

const BLOCK_PADDING = 8;
const CUT_WIDTH = 14;
const HATCH = "repeating-linear-gradient(135deg, currentColor 0 1px, transparent 1px 4px)";

export const FilmVoiceLane = memo(function FilmVoiceLane({
  blocks,
  peaks,
  pps,
  selected,
  generating,
  onPick,
}: {
  blocks: readonly FilmVoiceBlock[];
  peaks: ReadonlyMap<string, AudioPeaks>;
  pps: number;
  selected?: string;
  generating: ReadonlySet<string>;
  onPick: (block: FilmVoiceBlock) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  return (
    <TooltipProvider delayDuration={200}>
      {blocks.map((block) => {
        const width = Math.max(6, block.duration * pps);
        const active = block.nodeId === selected;
        const cut = block.cutSeconds > 0;
        const busy = block.state === "pending" || generating.has(block.nodeId);
        const text = block.text || t("timeline.untitledAudio");
        const failed = block.state === "failed" && !generating.has(block.nodeId);
        const cutNote = cut
          ? t("timeline.voiceCut", { seconds: block.cutSeconds.toFixed(1) })
          : null;
        const note = failed ? t("timeline.voiceFailed") : cutNote;
        const inner = width - BLOCK_PADDING * 2 - (cut ? CUT_WIDTH : 0);
        const button = (
          <button
            type="button"
            data-film-voice={block.nodeId}
            data-state={block.state}
            data-cut={cut || undefined}
            aria-pressed={active}
            aria-label={[t("timeline.voiceLine", { text }), note].filter(Boolean).join(". ")}
            title={note ? undefined : text}
            onClick={() => onPick(block)}
            style={{ left: block.start * pps, width }}
            className={cn(
              "absolute inset-y-0 flex flex-col justify-center gap-0.5 overflow-hidden rounded-lg text-left text-[11px] leading-[14px] transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-inset",
              block.state === "text" &&
                "border border-border text-muted-foreground hover:bg-muted/50",
              failed && "border border-destructive/40 bg-destructive/6 text-foreground",
              block.state !== "text" &&
                !failed &&
                "bg-accent text-foreground hover:bg-foreground/15",
              active &&
                (block.state === "text" || failed
                  ? "border-foreground/50 text-foreground"
                  : "bg-foreground/20 hover:bg-foreground/20"),
            )}
          >
            <span
              className="block truncate"
              style={{ marginLeft: BLOCK_PADDING, maxWidth: Math.max(0, inner) }}
            >
              <Shimmer active={busy}>{text}</Shimmer>
            </span>
            {failed && !block.url && (
              <span
                className="flex items-center gap-1 text-destructive"
                style={{ marginLeft: BLOCK_PADDING, maxWidth: Math.max(0, inner) }}
              >
                <WarningCircleIcon size={12} className="shrink-0" />
                <span className="truncate">{t("timeline.voiceFailed")}</span>
              </span>
            )}
            {block.url && inner > 0 && (
              <span className="block" style={{ marginLeft: BLOCK_PADDING }}>
                <Waveform
                  peaks={peaks.get(block.url)}
                  seconds={block.duration}
                  width={inner}
                  height={12}
                  className="block text-muted-foreground"
                />
              </span>
            )}
            {cut && (
              <span
                aria-hidden
                data-film-voice-cut
                className="absolute inset-y-0 right-0 grid place-items-center border-l border-dashed border-foreground/50 text-foreground/40"
                style={{ width: CUT_WIDTH, backgroundImage: HATCH }}
              >
                <ScissorsIcon size={10} className="rounded-full bg-accent text-foreground" />
              </span>
            )}
          </button>
        );
        if (!note) return <span key={block.nodeId}>{button}</span>;
        return (
          <Tooltip key={block.nodeId}>
            <TooltipTrigger asChild>{button}</TooltipTrigger>
            <TooltipContent side="top">{note}</TooltipContent>
          </Tooltip>
        );
      })}
    </TooltipProvider>
  );
});
