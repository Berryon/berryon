import {
  IMAGE_MODEL_LIST,
  type ImageModelConfig,
  VIDEO_MODEL_LIST,
  type VideoModelConfig,
} from "@repo/shared";
import { ModelSelect } from "@/components/canvas/model-select";
import { env } from "@/env";

export function NodeFlowModelPicker<Model extends ImageModelConfig | VideoModelConfig>({
  kind,
  current,
  models,
  disabled,
  quoteMicroUsd,
  onChange,
}: {
  kind: "image" | "video";
  current: Model;
  models: readonly Model[];
  disabled: boolean;
  quoteMicroUsd: (model: Model) => number | null;
  onChange: (model: Model) => void;
}) {
  const isVideo = kind === "video";
  const select = (model: ImageModelConfig | VideoModelConfig) => {
    if (model.id !== current.id) onChange(model as Model);
  };
  return (
    <span className="contents" data-model-picker={kind}>
      <ModelSelect
        hideMediaTabs
        className="border-transparent bg-muted/70 disabled:pointer-events-none disabled:opacity-60 max-md:max-w-[calc(100vw-200px)]"
        disabled={disabled}
        mediaMode={kind}
        models={models}
        currentModel={isVideo ? IMAGE_MODEL_LIST[0]! : (current as ImageModelConfig)}
        currentVideoModel={isVideo ? (current as VideoModelConfig) : VIDEO_MODEL_LIST[0]!}
        quoteMicroUsd={(model) => (env.VITE_SELF_HOST_MODE ? null : quoteMicroUsd(model as Model))}
        onModelChange={select}
        onVideoModelChange={select}
        onMediaModeChange={() => {}}
      />
    </span>
  );
}
