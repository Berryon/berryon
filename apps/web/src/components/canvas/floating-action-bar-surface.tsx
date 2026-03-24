import type { SelectionState } from "@/hooks/use-selection-state";
import type { MediaMode } from "@/stores/use-ai-store";
import { ArrowRightIcon, CaretUpIcon, LightningIcon, SpinnerGapIcon } from "@phosphor-icons/react";
import type { AspectRatio, VideoAspectRatio } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { MediaModeSelect } from "./media-mode-select";
import { ModelSelect } from "./model-select";
import { SettingsPanel } from "./settings-panel";

interface FloatingActionBarSurfaceProps {
  selection: SelectionState;
  editMode: "normal" | "inpaint";
  mediaMode: MediaMode;
  setMediaMode: (mode: MediaMode) => void;
  prompt: string;
  setPrompt: (value: string) => void;
  handleKeyPress: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  getPlaceholder: () => string;
  contextLabel: string;
  settingsSummary: string;
  showSettings: boolean;
  setShowSettings: (value: boolean) => void;
  settingsRef: React.RefObject<HTMLDivElement>;
  handleImageAspectRatioChange: (value: AspectRatio) => void;
  handleVideoAspectRatioChange: (value: VideoAspectRatio) => void;
  generatingCount: number;
  isVideo: boolean;
  isInpainting: boolean;
  credits: number;
  handleGenerate: () => void;
  handleInpaint: () => void;
}

export function FloatingActionBarSurface({
  selection,
  editMode,
  mediaMode,
  setMediaMode,
  prompt,
  setPrompt,
  handleKeyPress,
  getPlaceholder,
  contextLabel,
  settingsSummary,
  showSettings,
  setShowSettings,
  settingsRef,
  handleImageAspectRatioChange,
  handleVideoAspectRatioChange,
  generatingCount,
  isVideo,
  isInpainting,
  credits,
  handleGenerate,
  handleInpaint,
}: FloatingActionBarSurfaceProps) {
  const { t } = useTranslation("canvas");
  const isInpaintMode = editMode === "inpaint";
  const controlSurfaceClass = "border-border/80 bg-popover/75 backdrop-blur-md";
  const controlButtonClass =
    "bg-muted/65 text-muted-foreground hover:bg-accent/85 hover:text-foreground";
  const controlButtonActiveClass = "bg-background/95 text-foreground";

  return (
    <div
      className={`relative overflow-visible rounded-[16px] border ${controlSurfaceClass} ${
        isInpaintMode ? "" : ""
      }`}
    >
      {!isInpaintMode && (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-12 rounded-t-[16px] bg-[linear-gradient(180deg,hsl(var(--background)/0.72),transparent)]" />
      )}
      {isInpaintMode && (
        <div className="relative px-3.5 py-2">
          <p className="text-sm text-muted-foreground">{t("actionBar.inpaintModeHint")}</p>
        </div>
      )}

      {(selection.type === "single-image" || selection.type === "multi-image") &&
        editMode !== "inpaint" && (
          <div className="relative flex items-center gap-2.5 px-3.5 py-1.5">
            {(selection.type === "single-image"
              ? [selection.image]
              : selection.images.slice(0, 5)
            ).map((img) => (
              <div
                key={img.id}
                className="h-10 w-10 flex-shrink-0 overflow-hidden rounded-[7px] bg-accent"
              >
                <img
                  src={img.src}
                  alt=""
                  draggable={false}
                  className="h-full w-full object-cover"
                />
              </div>
            ))}
            {selection.type === "multi-image" && selection.images.length > 5 && (
              <span className="text-xs text-muted-foreground">+{selection.images.length - 5}</span>
            )}
            <div className="min-w-0">
              <div className="text-xs font-medium text-foreground/90">{contextLabel}</div>
              <div className="text-[11px] text-muted-foreground">
                {selection.type === "single-image"
                  ? t("actionBar.referenceImages_one")
                  : t("actionBar.referenceImages_other", { count: selection.count })}
              </div>
            </div>
          </div>
        )}

      {selection.type === "single-placeholder" && editMode !== "inpaint" && (
        <div className="relative px-3.5 py-2">
          <div className="text-xs font-medium text-foreground/90">{contextLabel}</div>
          <div className="text-[11px] text-muted-foreground">
            {t("actionBar.continuePlaceholder")}
          </div>
        </div>
      )}

      <div className="px-3.5 pt-2 pb-1">
        <div className="rounded-[10px] bg-muted/60 px-3.5 py-2.5 shadow-[inset_0_0_0_1px_hsl(var(--border)/0.7)]">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={handleKeyPress}
            placeholder={getPlaceholder()}
            className="w-full resize-none border-none bg-transparent text-sm leading-[1.5] text-foreground placeholder-muted-foreground outline-none"
            rows={3}
            style={{ minHeight: "56px", maxHeight: "120px" }}
            onInput={(e) => {
              const target = e.target as HTMLTextAreaElement;
              target.style.height = "auto";
              target.style.height = `${Math.min(target.scrollHeight, 120)}px`;
            }}
          />
        </div>
      </div>

      <div className="relative flex items-center justify-between whitespace-nowrap px-3 py-1.5">
        <div className="flex items-center gap-2">
          {editMode !== "inpaint" && (
            <MediaModeSelect
              mediaMode={mediaMode}
              setMediaMode={setMediaMode}
              className="border-transparent bg-muted/70"
            />
          )}
          <div className="relative" ref={settingsRef}>
            <button
              type="button"
              onClick={() => setShowSettings(!showSettings)}
              className={`flex h-8 items-center gap-1.5 rounded-[9px] px-2.5 text-xs transition-colors ${
                showSettings ? controlButtonActiveClass : controlButtonClass
              }`}
            >
              <span className="font-medium">{settingsSummary}</span>
              <CaretUpIcon className="h-3 w-3" />
            </button>
            {showSettings && (
              <SettingsPanel
                align="left"
                onImageAspectRatioChange={handleImageAspectRatioChange}
                onVideoAspectRatioChange={handleVideoAspectRatioChange}
              />
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isInpainting && (
            <p className="text-xs text-muted-foreground">{t("actionBar.inpainting")}</p>
          )}
          {!isInpainting && generatingCount > 0 && (
            <p className="text-xs text-muted-foreground">
              {t("actionBar.generatingCount", { count: generatingCount })}
            </p>
          )}
          {editMode !== "inpaint" && (
            <ModelSelect className="min-w-[170px] justify-between border-transparent bg-muted/70" />
          )}

          {editMode === "inpaint" ? (
            <button
              type="button"
              onClick={handleInpaint}
              disabled={!prompt.trim() || isInpainting}
              className="flex h-8 items-center gap-1.5 rounded-full bg-accent/80 px-3 text-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
            >
              {isInpainting ? (
                <SpinnerGapIcon className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <ArrowRightIcon className="h-4 w-4" />
                  <span className="text-sm font-medium">{t("actionBar.inpaint")}</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleGenerate}
              disabled={!prompt.trim()}
              className="flex h-9 items-center overflow-hidden rounded-full bg-primary text-primary-foreground transition-all hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-transparent disabled:text-muted-foreground/50 disabled:ring-1 disabled:ring-border/60 disabled:ring-inset"
              title={isVideo ? t("actionBar.generateVideo") : t("actionBar.generateImage")}
            >
              {generatingCount > 0 ? (
                <span className="flex items-center gap-1.5 px-4">
                  <SpinnerGapIcon className="h-3.5 w-3.5 animate-spin" />
                  <span className="text-xs font-medium">{t("actionBar.generate")}</span>
                </span>
              ) : (
                <>
                  <span className="flex items-center gap-1 border-r border-primary-foreground/20 px-3 py-2">
                    <LightningIcon className="h-3.5 w-3.5 text-yellow-400" weight="fill" />
                    <span className="text-xs font-medium">{credits}</span>
                  </span>
                  <span className="flex items-center gap-1.5 px-3 py-2">
                    <span className="text-xs font-semibold">{t("actionBar.generate")}</span>
                    <ArrowRightIcon className="h-3.5 w-3.5" />
                  </span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
