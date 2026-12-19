import { CaretDownIcon } from "@phosphor-icons/react";
import {
  IMAGE_MODEL_LIST,
  type ImageModelConfig,
  VIDEO_MODEL_LIST,
  type VideoModelConfig,
} from "@repo/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ModelOptionList } from "@/components/canvas/model-select";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { env } from "@/env";
import { modelMenuName } from "@/lib/model-display";
import { getModelIcon } from "@/lib/model-icons";
import { useFreshVideoModelConfig } from "@/lib/video-model-catalog";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./model-picker.css";

type PickerProps<Model extends ImageModelConfig | VideoModelConfig> = {
  current: Model;
  models: readonly Model[];
  disabled: boolean;
  /** Accessible name of the trigger ("Model"). */
  label: string;
  /** Per-row price for a run with this node's settings carried over; null hides it. */
  quoteMicroUsd: (model: Model) => number | null;
  onChange: (model: Model) => void;
};

/**
 * Node canvas model picker: the design canvas's model list (icon, name, one-line description,
 * launch tag and price per row) in a node-canvas popover. Only models the node canvas can send are
 * listed, so there are no locked rows.
 */
export function NodeFlowModelPicker<Model extends ImageModelConfig | VideoModelConfig>({
  kind,
  current,
  models,
  disabled,
  label,
  quoteMicroUsd,
  onChange,
}: PickerProps<Model> & { kind: "image" | "video" }) {
  const { t } = useTranslation("canvas");
  const [open, setOpen] = useState(false);
  const isVideo = kind === "video";
  const freshVideoModel = useFreshVideoModelConfig(
    isVideo ? (current as VideoModelConfig) : VIDEO_MODEL_LIST[0]!,
  );
  const activeCurrent = isVideo ? (freshVideoModel as Model) : current;
  const Icon = getModelIcon(activeCurrent.id, activeCurrent.provider).Mono;
  const name = modelMenuName(activeCurrent, t);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          disabled={disabled}
          aria-label={`${label}: ${name}`}
          title={name}
          className="nf-model-picker-trigger nodrag nopan nowheel"
          data-model-picker={kind}
          data-video-model-trigger={isVideo || undefined}
        >
          <Icon size={16} aria-hidden />
          <span className="nf-model-picker-name">{name}</span>
          <CaretDownIcon className="nf-model-picker-caret" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        ref={nodeFlowWheelGuard}
        side="bottom"
        align="start"
        sideOffset={8}
        collisionPadding={12}
        aria-label={label}
        className="nf-model-picker-popover isolate max-h-[min(440px,var(--radix-popover-content-available-height))] w-80 max-w-[calc(100vw-24px)] overflow-y-auto overscroll-contain rounded-[12px] border border-border bg-popover p-0 text-popover-foreground shadow-[0_24px_60px_rgba(0,0,0,0.45)] nodrag nopan nowheel"
      >
        <ModelOptionList
          hideMediaTabs
          mediaMode={kind}
          models={models}
          currentModel={isVideo ? IMAGE_MODEL_LIST[0]! : (current as ImageModelConfig)}
          currentVideoModel={isVideo ? freshVideoModel : VIDEO_MODEL_LIST[0]!}
          quoteMicroUsd={(model) =>
            env.VITE_SELF_HOST_MODE ? null : quoteMicroUsd(model as Model)
          }
          onModelChange={(model) => {
            if (!isVideo && model.id !== activeCurrent.id) onChange(model as Model);
          }}
          onVideoModelChange={(model) => {
            if (isVideo && model.id !== activeCurrent.id) onChange(model as Model);
          }}
          onMediaModeChange={() => {}}
          onDismiss={() => setOpen(false)}
        />
      </PopoverContent>
    </Popover>
  );
}
