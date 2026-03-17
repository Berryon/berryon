import { ASPECT_RATIOS, VIDEO_ASPECT_RATIOS, useAIStore } from "@/stores/use-ai-store";
import type { ImageSize } from "@repo/shared";
import { useMemo } from "react";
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
    <div className="flex items-center rounded-lg bg-muted p-0.5">
      {options.map((opt) => (
        <button
          type="button"
          key={String(opt)}
          onClick={() => onChange(opt)}
          className={`flex-1 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
            value === opt
              ? "bg-card text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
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
    <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
      {children}
    </p>
  );
}

function ImageSettings() {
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
        <div className="px-4 py-3">
          <SectionLabel>分辨率</SectionLabel>
          <PillGroup
            options={supportedSizes as readonly ImageSize[]}
            value={imageSize}
            onChange={setImageSize}
          />
        </div>
      )}

      {/* Aspect Ratio Grid */}
      <div className={`${showResolution ? "border-t border-border" : ""} px-4 py-3`}>
        <SectionLabel>比例</SectionLabel>
        <div className="grid grid-cols-5 gap-1.5">
          {ASPECT_RATIOS.filter((opt) =>
            currentModel.supportedAspectRatios.includes(opt.value),
          ).map((opt) => {
            const isActive = aspectRatio === opt.value;
            return (
              <button
                type="button"
                key={opt.value}
                onClick={() => setAspectRatio(opt.value)}
                className={`flex flex-col items-center gap-1 rounded-lg border px-1 py-2 transition-colors ${
                  isActive
                    ? "border-ring bg-accent text-foreground"
                    : "border-border bg-card text-muted-foreground hover:border-border hover:bg-muted"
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
        <div className="border-t border-border px-4 py-3">
          <SectionLabel>生成数量</SectionLabel>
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

function VideoSettings() {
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
      <div className="px-4 py-3">
        <SectionLabel>比例</SectionLabel>
        <div className="grid grid-cols-3 gap-1.5">
          {availableAspectRatios.map((opt) => {
            const isActive = videoAspectRatio === opt.value;
            return (
              <button
                type="button"
                key={opt.value}
                onClick={() => setVideoAspectRatio(opt.value)}
                className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-2.5 transition-colors ${
                  isActive
                    ? "border-ring bg-accent text-foreground"
                    : "border-border bg-card text-muted-foreground hover:border-border hover:bg-muted"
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
      <div className="border-t border-border px-4 py-3">
        <SectionLabel>时长</SectionLabel>
        <select
          value={videoDuration}
          onChange={(e) => setVideoDuration(Number(e.target.value))}
          className="w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground outline-none focus:border-ring"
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

export function SettingsPanel() {
  const { mediaMode } = useAIStore();

  return (
    <div className="absolute bottom-full left-0 z-50 mb-2 w-72 overflow-hidden rounded-xl border border-white/10 bg-surface shadow-xl">
      {mediaMode === "video" ? <VideoSettings /> : <ImageSettings />}
    </div>
  );
}
