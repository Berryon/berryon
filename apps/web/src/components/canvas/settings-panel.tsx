import {
  ASPECT_RATIOS,
  IMAGE_MODELS,
  VIDEO_ASPECT_RATIOS,
  VIDEO_DURATIONS,
  VIDEO_MODELS,
  useAIStore,
} from "@/stores/use-ai-store";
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
    <div className="flex items-center rounded-lg bg-gray-100 p-0.5">
      {options.map((opt) => (
        <button
          type="button"
          key={String(opt)}
          onClick={() => onChange(opt)}
          className={`flex-1 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
            value === opt ? "bg-white text-gray-800 shadow-sm" : "text-gray-500 hover:text-gray-700"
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
    <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-400">{children}</p>
  );
}

function ImageSettings() {
  const {
    currentModel,
    setCurrentModel,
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
      {/* Model */}
      <div className="px-4 py-3">
        <SectionLabel>模型</SectionLabel>
        <div className="flex items-center rounded-lg bg-gray-100 p-0.5">
          {IMAGE_MODELS.map((model) => (
            <button
              type="button"
              key={model.id}
              onClick={() => setCurrentModel(model)}
              className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                currentModel.id === model.id
                  ? "bg-white text-gray-800 shadow-sm"
                  : "text-gray-500 hover:text-gray-700"
              }`}
            >
              {model.name}
            </button>
          ))}
        </div>
      </div>

      {/* Resolution (only for models with multiple sizes) */}
      {showResolution && (
        <div className="border-t border-gray-100 px-4 py-3">
          <SectionLabel>分辨率</SectionLabel>
          <PillGroup
            options={supportedSizes as readonly ImageSize[]}
            value={imageSize}
            onChange={setImageSize}
          />
        </div>
      )}

      {/* Aspect Ratio Grid */}
      <div className="border-t border-gray-100 px-4 py-3">
        <SectionLabel>比例</SectionLabel>
        <div className="grid grid-cols-5 gap-1.5">
          {ASPECT_RATIOS.map((opt) => {
            const isActive = aspectRatio === opt.value;
            return (
              <button
                type="button"
                key={opt.value}
                onClick={() => setAspectRatio(opt.value)}
                className={`flex flex-col items-center gap-1 rounded-lg border px-1 py-2 transition-colors ${
                  isActive
                    ? "border-purple-300 bg-purple-50 text-purple-700"
                    : "border-gray-200 bg-white text-gray-500 hover:border-gray-300 hover:bg-gray-50"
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
        <div className="border-t border-gray-100 px-4 py-3">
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
    setCurrentVideoModel,
    videoAspectRatio,
    setVideoAspectRatio,
    videoDuration,
    setVideoDuration,
  } = useAIStore();

  return (
    <>
      {/* Model */}
      <div className="px-4 py-3">
        <SectionLabel>模型</SectionLabel>
        <div className="flex items-center rounded-lg bg-gray-100 p-0.5">
          {VIDEO_MODELS.map((model) => (
            <button
              type="button"
              key={model.id}
              onClick={() => setCurrentVideoModel(model)}
              className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                currentVideoModel.id === model.id
                  ? "bg-white text-gray-800 shadow-sm"
                  : "text-gray-500 hover:text-gray-700"
              }`}
            >
              {model.name}
            </button>
          ))}
        </div>
      </div>

      {/* Aspect Ratio */}
      <div className="border-t border-gray-100 px-4 py-3">
        <SectionLabel>比例</SectionLabel>
        <div className="grid grid-cols-3 gap-1.5">
          {VIDEO_ASPECT_RATIOS.map((opt) => {
            const isActive = videoAspectRatio === opt.value;
            return (
              <button
                type="button"
                key={opt.value}
                onClick={() => setVideoAspectRatio(opt.value)}
                className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-2.5 transition-colors ${
                  isActive
                    ? "border-blue-300 bg-blue-50 text-blue-700"
                    : "border-gray-200 bg-white text-gray-500 hover:border-gray-300 hover:bg-gray-50"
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
      <div className="border-t border-gray-100 px-4 py-3">
        <SectionLabel>时长</SectionLabel>
        <PillGroup
          options={VIDEO_DURATIONS}
          value={videoDuration}
          onChange={setVideoDuration}
          renderLabel={(d) => `${d}s`}
        />
      </div>
    </>
  );
}

export function SettingsPanel() {
  const { mediaMode } = useAIStore();

  return (
    <div className="absolute bottom-full left-0 z-50 mb-2 w-72 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl">
      {mediaMode === "video" ? <VideoSettings /> : <ImageSettings />}
    </div>
  );
}
