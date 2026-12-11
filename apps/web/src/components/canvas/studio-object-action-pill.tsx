import {
  ArrowRightIcon,
  EraserIcon,
  LightningIcon,
  PaletteIcon,
  PencilSimpleIcon,
  SelectionForegroundIcon,
} from "@phosphor-icons/react";
import type { RecognizePointCandidate } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { BerryOrbit } from "@/components/common/berryon-loader";
import { cn } from "@/lib/utils";
import { normalizeHexColor, OBJECT_RECOLOR_SWATCHES } from "./studio-mask-utils";

export type StudioObjectActionPanel = "none" | "edit" | "recolor";

interface StudioObjectActionPillProps {
  left: number;
  top: number;
  width: number;
  candidates: RecognizePointCandidate[];
  selectedIndex: number;
  onSelectCandidate: (index: number) => void;
  thumbs: Record<number, string>;
  activeLabel: string;
  actionPanel: StudioObjectActionPanel;
  onToggleActionPanel: (panel: "edit" | "recolor") => void;
  editPrompt: string;
  onEditPromptChange: (value: string) => void;
  onEditSubmit: () => void;
  recolorHex: string;
  onRecolorHexChange: (value: string) => void;
  onRecolorSubmit: () => void;
  onExtract: () => void;
  onRemove: () => void;
  isDetecting: boolean;
  isSubmitting: boolean;
  aspectRatioValid: boolean;
  showCost: boolean;
  inpaintCostLabel: string;
  extractCostLabel: string;
}

export function StudioObjectActionPill({
  left,
  top,
  width,
  candidates,
  selectedIndex,
  onSelectCandidate,
  thumbs,
  activeLabel,
  actionPanel,
  onToggleActionPanel,
  editPrompt,
  onEditPromptChange,
  onEditSubmit,
  recolorHex,
  onRecolorHexChange,
  onRecolorSubmit,
  onExtract,
  onRemove,
  isDetecting,
  isSubmitting,
  aspectRatioValid,
  showCost,
  inpaintCostLabel,
  extractCostLabel,
}: StudioObjectActionPillProps) {
  const { t } = useTranslation("canvas");
  const isLocked = isDetecting || isSubmitting;
  const maskedDisabled = isLocked || !aspectRatioValid;
  const aspectTooltip = aspectRatioValid ? undefined : t("studio.aspectRatioUnsupported");

  return (
    <div
      data-studio-object-pill
      className="pointer-events-auto absolute z-30 flex flex-col gap-2 rounded-2xl border border-border/80 bg-popover/95 p-2.5 text-popover-foreground shadow-[0_18px_48px_rgba(0,0,0,0.42)] backdrop-blur-xl"
      style={{ left, top, width }}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {candidates.length > 1 ? (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {candidates.map((candidate, index) => {
            const isSelected = index === selectedIndex;
            return (
              <button
                // biome-ignore lint/suspicious/noArrayIndexKey: Candidate order comes directly from vision response.
                key={`${candidate.label}-${index}`}
                type="button"
                disabled={isLocked}
                onClick={() => onSelectCandidate(index)}
                title={candidate.label}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 rounded-lg border p-1 pr-2 text-xs transition-colors disabled:opacity-50",
                  isSelected
                    ? "border-primary bg-primary/15 text-foreground"
                    : "border-border/70 bg-muted/40 text-muted-foreground hover:bg-accent",
                )}
              >
                {thumbs[index] ? (
                  <img
                    src={thumbs[index]}
                    alt={candidate.label}
                    className="h-10 w-10 rounded-md object-cover"
                  />
                ) : (
                  <span className="flex h-10 w-10 items-center justify-center rounded-md bg-muted text-[10px]">
                    {index + 1}
                  </span>
                )}
                <span className="max-w-[96px] truncate font-medium">{candidate.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            disabled={maskedDisabled}
            title={aspectTooltip}
            onClick={() => onToggleActionPanel("edit")}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
              actionPanel === "edit"
                ? "bg-primary text-primary-foreground"
                : "bg-muted/70 text-foreground hover:bg-accent",
            )}
          >
            <PencilSimpleIcon className="h-3.5 w-3.5" />
            {t("studio.object.actions.edit")}
          </button>
          <button
            type="button"
            disabled={maskedDisabled}
            title={aspectTooltip}
            onClick={() => onToggleActionPanel("recolor")}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
              actionPanel === "recolor"
                ? "bg-primary text-primary-foreground"
                : "bg-muted/70 text-foreground hover:bg-accent",
            )}
          >
            <PaletteIcon className="h-3.5 w-3.5" />
            {t("studio.object.actions.recolor")}
          </button>
          <button
            type="button"
            disabled={isLocked}
            title={`${t("studio.object.extractTooltip", { label: activeLabel })}${showCost ? ` · ${extractCostLabel}` : ""}`}
            onClick={onExtract}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-muted/70 px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
          >
            <SelectionForegroundIcon className="h-3.5 w-3.5" />
            {t("studio.object.actions.extract")}
          </button>
          <button
            type="button"
            disabled={maskedDisabled}
            title={aspectTooltip ?? t("studio.object.removeTooltip", { label: activeLabel })}
            onClick={onRemove}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-muted/70 px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? (
              <BerryOrbit className="size-3.5" />
            ) : (
              <EraserIcon className="h-3.5 w-3.5" />
            )}
            {t("studio.object.actions.remove")}
          </button>
        </div>
        {showCost ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-muted/70 px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
            <LightningIcon className="h-3 w-3 text-yellow-400" weight="fill" />
            {inpaintCostLabel}
          </span>
        ) : null}
      </div>

      {actionPanel === "edit" && aspectRatioValid ? (
        <div className="flex items-center gap-1.5 pt-0.5">
          <input
            type="text"
            disabled={isLocked}
            value={editPrompt}
            onChange={(event) => onEditPromptChange(event.target.value)}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === "Enter" && !event.nativeEvent.isComposing && !isLocked) {
                onEditSubmit();
              }
            }}
            placeholder={t("studio.object.editPlaceholder", { label: activeLabel })}
            className="h-8 flex-1 rounded-lg border border-border/80 bg-muted/50 px-2.5 text-xs text-foreground outline-none placeholder:text-muted-foreground focus:border-primary"
          />
          <button
            type="button"
            disabled={!editPrompt.trim() || isLocked}
            onClick={onEditSubmit}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-primary px-3 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
          >
            {isSubmitting ? (
              <BerryOrbit className="size-3.5" />
            ) : (
              <ArrowRightIcon className="h-3.5 w-3.5" />
            )}
            <span>{t("studio.object.editSubmit")}</span>
          </button>
        </div>
      ) : null}

      {actionPanel === "recolor" && aspectRatioValid ? (
        <div className="flex flex-col gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {OBJECT_RECOLOR_SWATCHES.map((swatch) => (
              <button
                key={swatch}
                type="button"
                disabled={isLocked}
                aria-label={swatch}
                onClick={() => onRecolorHexChange(swatch)}
                className={cn(
                  "h-6 w-6 rounded-full border transition-transform hover:scale-110 disabled:opacity-50",
                  recolorHex.toUpperCase() === swatch
                    ? "border-foreground ring-2 ring-primary ring-offset-1 ring-offset-popover"
                    : "border-border/80",
                )}
                style={{ backgroundColor: swatch }}
              />
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              disabled={isLocked}
              value={recolorHex}
              onChange={(event) => onRecolorHexChange(event.target.value)}
              onKeyDown={(event) => {
                event.stopPropagation();
                if (event.key === "Enter" && !event.nativeEvent.isComposing && !isLocked) {
                  onRecolorSubmit();
                }
              }}
              placeholder={t("studio.object.recolorHexPlaceholder")}
              className="h-8 w-28 rounded-lg border border-border/80 bg-muted/50 px-2.5 font-mono text-xs text-foreground outline-none focus:border-primary"
            />
            <button
              type="button"
              disabled={!normalizeHexColor(recolorHex) || isLocked}
              onClick={onRecolorSubmit}
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-primary px-3 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
            >
              {isSubmitting ? <BerryOrbit className="size-3.5" /> : null}
              <span>{t("studio.object.recolorApply")}</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
