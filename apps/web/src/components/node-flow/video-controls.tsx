import {
  canUseModelWithPlan,
  getRequiredPlanTierForModel,
  getVideoModelConfig,
  type NodeFlowVideoDraft,
  type PlanTier,
  VIDEO_MODEL_LIST,
} from "@repo/shared";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getModelIcon } from "@/lib/model-icons";
import {
  clampNodeFlowVideoSettings,
  getNodeFlowVideoAspectRatios,
  getNodeFlowVideoModes,
} from "@/lib/node-flow-video-settings";
import { nodeFlowWheelGuard } from "./wheel-guard";

export function NodeFlowVideoControls({
  settings,
  disabled,
  planTier,
  onChange,
}: {
  settings: NodeFlowVideoDraft;
  disabled: boolean;
  planTier: PlanTier | undefined;
  onChange: (settings: NodeFlowVideoDraft) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const model = getVideoModelConfig(settings.model);
  const ModelIcon = getModelIcon(settings.model).Mono;
  const modeLabel = (mode: NodeFlowVideoDraft["mode"]) => t(`video.modes.${mode}`);
  // Models that expose a provider audio field always render the switch; absent persisted state
  // keeps the provider default (audio on) so the summary and the switch agree.
  const supportsAudio = model.supportsAudio === true;
  const audioOn = settings.audio !== false;
  return (
    <>
      <Select
        value={settings.model}
        disabled={disabled}
        onValueChange={(value) => {
          const next = VIDEO_MODEL_LIST.find((item) => item.id === value);
          if (next) onChange(clampNodeFlowVideoSettings(next.id, settings));
        }}
      >
        <SelectTrigger
          className="h-8 w-auto gap-2 border-0 px-1 text-xs shadow-none"
          aria-label={t("video.model")}
          data-video-model-trigger
        >
          <ModelIcon size={16} />
          <SelectValue />
        </SelectTrigger>
        <SelectContent ref={nodeFlowWheelGuard} className="nodrag nopan nowheel">
          {VIDEO_MODEL_LIST.map((option) => {
            const required = getRequiredPlanTierForModel(option.id);
            const checking = required !== "free" && planTier === undefined;
            const unavailable = !!planTier && !canUseModelWithPlan(planTier, option.id);
            let reason = "";
            if (checking) reason = t("modelMenu.checkingAccess");
            else if (unavailable) reason = t("modelMenu.planUnavailable");
            return (
              <SelectItem key={option.id} value={option.id} disabled={checking || unavailable}>
                {option.name}
                {reason && ` · ${reason}`}
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>
      <span className="nf-tool-divider" />
      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            disabled={disabled}
            className="h-8 gap-1 px-1 text-xs"
            aria-label={t("video.parameters")}
            data-video-params-trigger
            data-video-audio-setting={supportsAudio ? (audioOn ? "on" : "off") : undefined}
          >
            {modeLabel(settings.mode)} ·{" "}
            {settings.aspectRatio === "auto" ? t("video.auto") : settings.aspectRatio}
            {settings.resolution && ` · ${settings.resolution}`} · {settings.duration}s
            {supportsAudio && ` · ${t(audioOn ? "video.audioOn" : "video.audioOff")}`}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          ref={nodeFlowWheelGuard}
          side="top"
          sideOffset={8}
          className="nodrag nopan nowheel space-y-3 bg-popover"
          aria-label={t("video.parameters")}
        >
          <VideoSetting
            label={t("video.mode")}
            dataSetting="mode"
            value={settings.mode}
            disabled={disabled}
            options={getNodeFlowVideoModes(settings.model).map((value) => ({
              value,
              label: modeLabel(value),
            }))}
            onChange={(value) => {
              const mode = getNodeFlowVideoModes(settings.model).find((item) => item === value);
              if (mode) onChange(clampNodeFlowVideoSettings(settings.model, { ...settings, mode }));
            }}
          />
          <VideoSetting
            label={t("video.aspectRatio")}
            dataSetting="aspectRatio"
            value={settings.aspectRatio}
            disabled={disabled}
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
              disabled={disabled}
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
            disabled={disabled}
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
                  disabled={disabled}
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
                  disabled={disabled}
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
