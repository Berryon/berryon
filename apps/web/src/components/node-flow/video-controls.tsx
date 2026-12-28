import { getVideoModelConfig, type NodeFlowVideoDraft } from "@repo/shared";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { videoModelQuote } from "@/lib/node-flow-model-quote";
import {
  type NodeFlowVideoSettingChange,
  switchNodeFlowVideoModel,
} from "@/lib/node-flow-video-settings";
import { isVideoModelIdAvailable, useAvailableVideoModels } from "@/lib/video-model-catalog";
import { NodeFlowVideoSettings } from "./composer-settings";
import { NodeFlowModelPicker } from "./model-picker";

/** One line per setting that could not carry over to the new model. */
export function describeNodeFlowVideoModelSwitch(
  t: TFunction<"nodeFlow">,
  modelName: string,
  changes: readonly NodeFlowVideoSettingChange[],
  inputs: { images: number; clips: number },
): string[] {
  const value = (setting: NodeFlowVideoSettingChange["setting"], raw: string | null) => {
    if (raw === null) return t("video.switch.unsupported");
    if (setting === "mode") return t(`video.modes.${raw as NodeFlowVideoDraft["mode"]}`);
    if (setting === "duration") return `${raw}s`;
    if (setting === "aspectRatio" && raw === "auto") return t("video.auto");
    return raw;
  };
  return changes.map((change) => {
    if (change.setting === "mode" && change.to === "text" && inputs.images + inputs.clips > 0)
      return t("video.switch.inputsUnused", { model: modelName });
    if (change.setting === "audio") return t("video.switch.audioUnsupported", { model: modelName });
    return t("video.switch.changed", {
      setting: t(`video.${change.setting}`),
      from: value(change.setting, change.from),
      to: value(change.setting, change.to),
    });
  });
}

export function NodeFlowVideoControls({
  nodeId,
  settings,
  mediaInputs,
  assetReferenceUrls,
  inputs,
  disabled,
  onChange,
}: {
  nodeId: string;
  settings: NodeFlowVideoDraft;
  mediaInputs: Parameters<typeof videoModelQuote>[1];
  assetReferenceUrls: readonly string[];
  /** Connected image frames/references and video/audio clips; they decide the input mode. */
  inputs: { images: number; clips: number };
  disabled: boolean;
  onChange: (settings: NodeFlowVideoDraft) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const availableModels = useAvailableVideoModels();
  const model = getVideoModelConfig(settings.model);
  const modelAvailable = isVideoModelIdAvailable(settings.model);
  return (
    <>
      <NodeFlowVideoSettings
        settings={settings}
        disabled={disabled || !modelAvailable}
        onChange={onChange}
      />
      <span className="flex-1" />
      <NodeFlowModelPicker
        kind="video"
        current={model}
        models={availableModels}
        disabled={disabled}
        quoteMicroUsd={(option) => {
          return videoModelQuote(
            option.id === settings.model
              ? settings
              : switchNodeFlowVideoModel(settings, option.id, inputs).settings,
            mediaInputs,
            assetReferenceUrls,
          );
        }}
        onChange={(option) => {
          const { settings: next, changes } = switchNodeFlowVideoModel(settings, option.id, inputs);
          onChange(next);
          const lines = describeNodeFlowVideoModelSwitch(t, option.name, changes, inputs);
          if (lines.length)
            toast.info(t("video.switch.title", { model: option.name }), {
              id: `node-flow-model-switch-${nodeId}`,
              description: (
                <span className="flex flex-col gap-0.5">
                  {lines.map((line) => (
                    <span key={line}>{line}</span>
                  ))}
                </span>
              ),
            });
        }}
      />
    </>
  );
}
