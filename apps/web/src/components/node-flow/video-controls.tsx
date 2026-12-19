import { getVideoModelConfig, MUSE_VIDEO_2_MODEL_ID, type NodeFlowVideoDraft } from "@repo/shared";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { videoModelQuote } from "@/lib/node-flow-model-quote";
import {
  clampNodeFlowVideoSettings,
  getNodeFlowVideoAspectRatios,
  getNodeFlowVideoModes,
  type NodeFlowVideoSettingChange,
  switchNodeFlowVideoModel,
} from "@/lib/node-flow-video-settings";
import { isVideoModelIdAvailable, useAvailableVideoModels } from "@/lib/video-model-catalog";
import { NodeFlowModelPicker } from "./model-picker";
import { nodeFlowWheelGuard } from "./wheel-guard";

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
  const controlsDisabled = disabled || !modelAvailable;
  const modeLabel = (mode: NodeFlowVideoDraft["mode"]) => t(`video.modes.${mode}`);
  // Models that expose a provider audio field always render the switch; absent persisted state
  // keeps the provider default (audio on) so the summary and the switch agree.
  const supportsAudio = model.supportsAudio === true;
  const audioOn = settings.audio !== false;
  return (
    <>
      <NodeFlowModelPicker
        kind="video"
        current={model}
        models={availableModels}
        disabled={disabled}
        label={t("modelMenu.label")}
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
      <span className="nf-tool-divider" />
      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            disabled={controlsDisabled}
            className="h-8 gap-1 px-1 text-xs"
            aria-label={t("video.parameters")}
            data-video-params-trigger
            data-video-audio-setting={supportsAudio ? (audioOn ? "on" : "off") : undefined}
          >
            <span>
              {modeLabel(settings.mode)} ·{" "}
              {settings.aspectRatio === "auto" ? t("video.auto") : settings.aspectRatio}
              {settings.resolution && ` · ${settings.resolution}`} · {settings.duration}s
              {supportsAudio && ` · ${t(audioOn ? "video.audioOn" : "video.audioOff")}`}
            </span>
          </Button>
        </PopoverTrigger>
        <PopoverContent
          ref={nodeFlowWheelGuard}
          side="bottom"
          sideOffset={8}
          className="nodrag nopan nowheel space-y-3 bg-popover"
          aria-label={t("video.parameters")}
        >
          <VideoSetting
            label={t("video.mode")}
            dataSetting="mode"
            value={settings.mode}
            disabled={controlsDisabled}
            options={getNodeFlowVideoModes(settings.model).map((value) => ({
              value,
              label: modeLabel(value),
            }))}
            onChange={(value) => {
              const mode = getNodeFlowVideoModes(settings.model).find((item) => item === value);
              if (mode) onChange(clampNodeFlowVideoSettings(settings.model, { ...settings, mode }));
            }}
          />
          {settings.model === MUSE_VIDEO_2_MODEL_ID && settings.mode === "reference" && (
            <p className="text-xs text-muted-foreground">{t("museReferenceHint")}</p>
          )}
          <VideoSetting
            label={t("video.aspectRatio")}
            dataSetting="aspectRatio"
            value={settings.aspectRatio}
            disabled={controlsDisabled}
            options={getNodeFlowVideoAspectRatios(settings.model, settings.mode).map((value) => ({
              value,
              label: value === "auto" ? t("video.auto") : value,
            }))}
            onChange={(value) => {
              const aspectRatio = getNodeFlowVideoAspectRatios(settings.model, settings.mode).find(
                (item) => item === value,
              );
              if (aspectRatio) onChange({ ...settings, aspectRatio });
            }}
          />
          {model.supportedResolutions && (
            <VideoSetting
              label={t("video.resolution")}
              dataSetting="resolution"
              value={settings.resolution ?? "default"}
              disabled={controlsDisabled}
              options={[
                ...(!settings.resolution
                  ? [{ value: "default", label: t("video.defaultResolution") }]
                  : []),
                ...model.supportedResolutions.map((value) => ({ value, label: value })),
              ]}
              onChange={(value) => {
                const resolution = model.supportedResolutions?.find((item) => item === value);
                onChange({ ...settings, resolution });
              }}
            />
          )}
          <VideoSetting
            label={t("video.duration")}
            dataSetting="duration"
            value={String(settings.duration)}
            disabled={controlsDisabled}
            options={model.supportedDurations.map((value) => ({
              value: String(value),
              label: `${value}s`,
            }))}
            onChange={(value) => onChange({ ...settings, duration: Number(value) })}
          />
          {supportsAudio && (
            <div className="space-y-1.5" data-video-setting="audio">
              <span className="text-xs text-muted-foreground">{t("video.audio")}</span>
              {/* biome-ignore lint/a11y/useSemanticElements: two-button audio toggle; not a form. */}
              <div role="group" aria-label={t("video.audio")} className="flex items-center gap-1">
                <Button
                  type="button"
                  variant={audioOn ? "secondary" : "ghost"}
                  size="sm"
                  className="h-8 flex-1 text-xs"
                  aria-pressed={audioOn}
                  data-video-audio-option="on"
                  disabled={controlsDisabled}
                  onClick={() => onChange({ ...settings, audio: true })}
                >
                  {t("video.audioOn")}
                </Button>
                <Button
                  type="button"
                  variant={audioOn ? "ghost" : "secondary"}
                  size="sm"
                  className="h-8 flex-1 text-xs"
                  aria-pressed={!audioOn}
                  data-video-audio-option="off"
                  disabled={controlsDisabled}
                  onClick={() => onChange({ ...settings, audio: false })}
                >
                  {t("video.audioOff")}
                </Button>
              </div>
            </div>
          )}
        </PopoverContent>
      </Popover>
    </>
  );
}

function VideoSetting({
  label,
  dataSetting,
  value,
  disabled,
  options,
  onChange,
}: {
  label: string;
  dataSetting: "mode" | "aspectRatio" | "resolution" | "duration";
  value: string;
  disabled: boolean;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-1.5" data-video-setting={dataSetting}>
      <span className="text-xs text-muted-foreground">{label}</span>
      <Select value={value} disabled={disabled} onValueChange={onChange}>
        <SelectTrigger aria-label={label} className="bg-background text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent ref={nodeFlowWheelGuard} className="nodrag nopan nowheel">
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
