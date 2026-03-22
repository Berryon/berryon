import { ASPECT_RATIOS, VIDEO_ASPECT_RATIOS, useAIStore } from "@/stores/use-ai-store";
import type { AspectRatio, ImageSize, VideoAspectRatio } from "@repo/shared";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { AspectRatioIcon } from "./aspect-ratio-icon";

function PillGroup<T extends string | number>({
  options,
  value,
  onChange,
  renderLabel,
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  renderLabel?: (v: T) => string;
}) {
  return (
    <div className="flex items-center rounded-[10px] bg-[#101012] p-0.5 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.05)]">
      {options.map((opt) => (
        <button
          type="button"
          key={String(opt)}
          onClick={() => onChange(opt)}
          className={`flex-1 rounded-[7px] px-3 py-1.5 text-xs font-medium transition-colors ${
            value === opt
              ? "bg-[#3a3a41] text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
              : "text-muted-foreground hover:bg-white/5 hover:text-foreground"
          }`}
        >
          {renderLabel ? renderLabel(opt) : String(opt)}
        </button>
      ))}
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-2.5 text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground/80">
      {children}
    </p>
  );
}

function ImageSettings({
  onAspectRatioChange,
}: {
  onAspectRatioChange?: (value: AspectRatio) => void;
}) {
  const { t } = useTranslation("canvas");
  const {
    currentModel,
    aspectRatio,
    setAspectRatio,
    imageSize,
    setImageSize,
    numberOfImages,
    setNumberOfImages,
  } = useAIStore();

  const supportedSizes = currentModel.supportedSizes;
  const showResolution = supportedSizes.length > 1;
  const showImageCount = currentModel.maxImages > 1;

  const imageCountOptions = useMemo(
    () => Array.from({ length: currentModel.maxImages }, (_, i) => i + 1),
    [currentModel.maxImages],
  );

  return (
    <>
      {/* Resolution (only for models with multiple sizes) */}
      {showResolution && (
        <div className="px-3.5 py-3.5">
          <SectionLabel>{t("settings.resolution")}</SectionLabel>
          <PillGroup
            options={supportedSizes as readonly ImageSize[]}
            value={imageSize}
            onChange={setImageSize}
          />
        </div>
      )}

      {/* Aspect Ratio Grid */}
      <div className={`${showResolution ? "border-t border-white/8" : ""} px-3.5 py-3`}>
        <SectionLabel>{t("settings.aspectRatio")}</SectionLabel>
        <div className="grid grid-cols-5 gap-1.5">
          {ASPECT_RATIOS.filter((opt) =>
            currentModel.supportedAspectRatios.includes(opt.value),
          ).map((opt) => {
            const isActive = aspectRatio === opt.value;
            return (
              <button
                type="button"
                key={opt.value}
                onClick={() =>
                  onAspectRatioChange ? onAspectRatioChange(opt.value) : setAspectRatio(opt.value)
                }
                className={`flex flex-col items-center gap-1 rounded-[7px] border px-1 py-2 transition-colors ${
                  isActive
                    ? "border-white/12 bg-[#323239] text-foreground"
                    : "border-white/8 bg-[#202024] text-muted-foreground hover:border-white/12 hover:bg-[#2a2a2f] hover:text-foreground"
                }`}
              >
                <AspectRatioIcon ratio={opt.value} size={24} active={isActive} />
                <span className="text-[10px] font-medium leading-none">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Number of Images (hidden when model only supports 1) */}
      {showImageCount && (
        <div className="border-t border-white/8 px-3.5 py-3.5">
          <SectionLabel>{t("settings.imageCount")}</SectionLabel>
          <PillGroup
            options={imageCountOptions}
            value={numberOfImages}
            onChange={setNumberOfImages}
          />
        </div>
      )}
    </>
  );
}

function VideoSettings({
  onAspectRatioChange,
}: {
  onAspectRatioChange?: (value: VideoAspectRatio) => void;
}) {
  const { t } = useTranslation("canvas");
  const {
    currentVideoModel,
    videoAspectRatio,
    setVideoAspectRatio,
    videoDuration,
    setVideoDuration,
  } = useAIStore();

  // Filter options based on current model's supported values
  const availableAspectRatios = VIDEO_ASPECT_RATIOS.filter((opt) =>
    currentVideoModel.supportedAspectRatios.includes(opt.value),
  );
  const availableDurations = currentVideoModel.supportedDurations;

  return (
    <>
      {/* Aspect Ratio */}
      <div className="px-3.5 py-3.5">
        <SectionLabel>{t("settings.aspectRatio")}</SectionLabel>
        <div className="grid grid-cols-3 gap-1.5">
          {availableAspectRatios.map((opt) => {
            const isActive = videoAspectRatio === opt.value;
            return (
              <button
                type="button"
                key={opt.value}
                onClick={() =>
                  onAspectRatioChange
                    ? onAspectRatioChange(opt.value)
                    : setVideoAspectRatio(opt.value)
                }
                className={`flex flex-col items-center gap-1 rounded-[7px] border px-2 py-2.5 transition-colors ${
                  isActive
                    ? "border-white/12 bg-[#323239] text-foreground"
                    : "border-white/8 bg-[#202024] text-muted-foreground hover:border-white/12 hover:bg-[#2a2a2f] hover:text-foreground"
                }`}
              >
                <AspectRatioIcon ratio={opt.value} size={28} active={isActive} />
                <span className="text-[10px] font-medium leading-none">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Duration */}
      <div className="border-t border-white/8 px-3.5 py-3.5">
        <SectionLabel>{t("settings.duration")}</SectionLabel>
        <select
          value={videoDuration}
          onChange={(e) => setVideoDuration(Number(e.target.value))}
          className="w-full rounded-[7px] border border-white/8 bg-[#202024] px-3 py-2 text-xs text-foreground outline-none transition-colors focus:border-white/15"
        >
          {availableDurations.map((d) => (
            <option key={d} value={d}>
              {d}s
            </option>
          ))}
        </select>
      </div>
    </>
  );
}

export function SettingsPanel({
  align = "left",
  onImageAspectRatioChange,
  onVideoAspectRatioChange,
}: {
  align?: "left" | "right";
  onImageAspectRatioChange?: (value: AspectRatio) => void;
  onVideoAspectRatioChange?: (value: VideoAspectRatio) => void;
}) {
  const { mediaMode } = useAIStore();

  return (
    <div
      className={`absolute bottom-full z-50 mb-3 w-72 rounded-[12px] border border-white/8 bg-[rgba(28,28,30,0.94)] shadow-[0_18px_40px_rgba(0,0,0,0.5)] backdrop-blur-xl ${
        align === "right" ? "right-0" : "left-0"
      }`}
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-12 rounded-t-[12px] bg-[linear-gradient(180deg,rgba(255,255,255,0.05),transparent)]" />
      <div className="relative overflow-hidden rounded-[12px]">
        {mediaMode === "video" ? (
          <VideoSettings onAspectRatioChange={onVideoAspectRatioChange} />
        ) : (
          <ImageSettings onAspectRatioChange={onImageAspectRatioChange} />
        )}
      </div>
    </div>
  );
}
