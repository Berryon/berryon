import {
  ASPECT_RATIOS,
  IMAGE_MODELS,
  IMAGE_SIZES,
  NUMBER_OF_IMAGES_OPTIONS,
  VIDEO_ASPECT_RATIOS,
  VIDEO_DURATIONS,
  VIDEO_MODELS,
  useAIStore,
} from "@/stores/use-ai-store";
import { Check } from "lucide-react";

export function SettingsPanel() {
  const {
    mediaMode,
    currentModel,
    setCurrentModel,
    aspectRatio,
    setAspectRatio,
    imageSize,
    setImageSize,
    numberOfImages,
    setNumberOfImages,
    currentVideoModel,
    setCurrentVideoModel,
    videoAspectRatio,
    setVideoAspectRatio,
    videoDuration,
    setVideoDuration,
  } = useAIStore();

  if (mediaMode === "video") {
    return (
      <div className="absolute bottom-full left-0 z-50 mb-2 w-72 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl">
        {/* Video Model Selection */}
        <div className="border-b border-gray-100 px-4 py-3">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">模型</p>
          <div className="space-y-1">
            {VIDEO_MODELS.map((model) => (
              <button
                type="button"
                key={model.id}
                onClick={() => setCurrentVideoModel(model)}
                className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 transition-colors hover:bg-gray-50 ${
                  currentVideoModel.id === model.id ? "bg-blue-50" : ""
                }`}
              >
                <div className="flex-1 text-left">
                  <div className="text-sm font-medium text-gray-800">{model.name}</div>
                  <div className="text-xs text-gray-500">{model.description}</div>
                </div>
                {currentVideoModel.id === model.id && <Check className="h-4 w-4 text-blue-600" />}
              </button>
            ))}
          </div>
        </div>

        {/* Video Aspect Ratio */}
        <div className="border-b border-gray-100 px-4 py-3">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">比例</p>
          <div className="flex flex-wrap gap-1.5">
            {VIDEO_ASPECT_RATIOS.map((option) => (
              <button
                type="button"
                key={option.value}
                onClick={() => setVideoAspectRatio(option.value)}
                className={`rounded-md px-2.5 py-1 text-xs transition-colors ${
                  videoAspectRatio === option.value
                    ? "bg-blue-100 text-blue-700"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {/* Video Duration */}
        <div className="px-4 py-3">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">时长</p>
          <div className="flex items-center rounded-lg bg-gray-100 p-0.5">
            {VIDEO_DURATIONS.map((d) => (
              <button
                type="button"
                key={d}
                onClick={() => setVideoDuration(d)}
                className={`rounded-md px-3 py-1 text-sm transition-colors ${
                  videoDuration === d
                    ? "bg-white text-gray-800 shadow-sm"
                    : "text-gray-500 hover:text-gray-700"
                }`}
              >
                {d}s
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="absolute bottom-full left-0 z-50 mb-2 w-72 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl">
      {/* Model Selection */}
      <div className="border-b border-gray-100 px-4 py-3">
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">模型</p>
        <div className="space-y-1">
          {IMAGE_MODELS.map((model) => (
            <button
              type="button"
              key={model.id}
              onClick={() => setCurrentModel(model)}
              className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 transition-colors hover:bg-gray-50 ${
                currentModel.id === model.id ? "bg-purple-50" : ""
              }`}
            >
              <div className="flex-1 text-left">
                <div className="text-sm font-medium text-gray-800">{model.name}</div>
                <div className="text-xs text-gray-500">{model.description}</div>
              </div>
              {currentModel.id === model.id && <Check className="h-4 w-4 text-purple-600" />}
            </button>
          ))}
        </div>
      </div>

      {/* Aspect Ratio */}
      <div className="border-b border-gray-100 px-4 py-3">
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">比例</p>
        <div className="flex flex-wrap gap-1.5">
          {ASPECT_RATIOS.map((option) => (
            <button
              type="button"
              key={option.value}
              onClick={() => setAspectRatio(option.value)}
              className={`rounded-md px-2.5 py-1 text-xs transition-colors ${
                aspectRatio === option.value
                  ? "bg-purple-100 text-purple-700"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {/* Image Size (Pro only) */}
      {currentModel.id === "gemini-3-pro-image-preview" && (
        <div className="border-b border-gray-100 px-4 py-3">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">分辨率</p>
          <div className="flex gap-1.5">
            {IMAGE_SIZES.map((option) => (
              <button
                type="button"
                key={option.value}
                onClick={() => setImageSize(option.value)}
                className={`rounded-md px-2.5 py-1 text-xs transition-colors ${
                  imageSize === option.value
                    ? "bg-purple-100 text-purple-700"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Number of Images */}
      <div className="px-4 py-3">
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">生成数量</p>
        <div className="flex items-center rounded-lg bg-gray-100 p-0.5">
          {NUMBER_OF_IMAGES_OPTIONS.map((n) => (
            <button
              type="button"
              key={n}
              onClick={() => setNumberOfImages(n)}
              className={`rounded-md px-3 py-1 text-sm transition-colors ${
                numberOfImages === n
                  ? "bg-white text-gray-800 shadow-sm"
                  : "text-gray-500 hover:text-gray-700"
              }`}
            >
              {n}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
