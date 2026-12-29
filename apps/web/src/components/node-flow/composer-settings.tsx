import { CaretUpIcon } from "@phosphor-icons/react";
import {
  type GPT_IMAGE_2_DEFAULT_DIMENSIONS_BY_RATIO,
  getDefaultGptImage2Dimensions,
  getImageModelConfig,
  getVideoModelConfig,
  MAX_NODE_FLOW_PROMPT_LENGTH,
  NANO_BANANA_3_MODEL_ID,
  type NodeFlowImageDraft,
  type NodeFlowNode,
  type NodeFlowVideoDraft,
  nanoBanana3MaxImagesForSize,
} from "@repo/shared";
import { type ReactNode, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  composerSettingsPopoverClass,
  composerSettingsTriggerClass,
} from "@/components/canvas/floating-surface";
import {
  ImageSettings,
  PillGroup,
  SectionLabel,
  VideoSettings,
} from "@/components/canvas/settings-panel";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { NodeFlowBatchResultMode } from "@/lib/node-flow-batch-result-preferences";
import type { NodeFlowImagePreferencePatch } from "@/lib/node-flow-image-preferences";
import { getNodeFlowVideoAspectRatios } from "@/lib/node-flow-video-settings";
import { cn } from "@/lib/utils";
import { nodeFlowWheelGuard } from "./wheel-guard";

export function ComposerSettings({
  label,
  summary,
  disabled,
  children,
  ...props
}: {
  label: string;
  summary: string;
  disabled: boolean;
  children: ReactNode;
} & Record<`data-${string}`, string | boolean | undefined>) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={`${label}: ${summary}`}
          className={cn(
            composerSettingsTriggerClass(open),
            "min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-60",
          )}
          {...props}
        >
          <span className="truncate font-medium">{summary}</span>
          <CaretUpIcon className="h-3 w-3 shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        ref={nodeFlowWheelGuard}
        side="top"
        align="start"
        sideOffset={12}
        collisionPadding={12}
        style={{ zIndex: 260 }}
        aria-label={label}
        className={cn(composerSettingsPopoverClass, "nodrag nopan nowheel overscroll-contain")}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

export function SettingsSection({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className="border-t border-border/80 px-3.5 py-3.5 first:border-t-0">
      {label && <SectionLabel>{label}</SectionLabel>}
      {children}
    </div>
  );
}

export function SettingsSwitch({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-xs font-medium text-foreground">{label}</span>
      <Switch checked={checked} disabled={disabled} aria-label={label} onCheckedChange={onChange} />
    </div>
  );
}

const DEFAULT_MIDJOURNEY = { hd: false, raw: false, referenceStrength: 1 };

function gptDimensions(ratio: NodeFlowImageDraft["aspectRatio"]) {
  if (ratio === "auto") return null;
  return (
    getDefaultGptImage2Dimensions(ratio as keyof typeof GPT_IMAGE_2_DEFAULT_DIMENSIONS_BY_RATIO) ??
    null
  );
}

export function imageSettingsSummary(
  settings: NodeFlowImageDraft,
  count: number,
  auto: string,
): string {
  const model = getImageModelConfig(settings.model);
  const ratio = settings.aspectRatio === "auto" ? auto : settings.aspectRatio;
  const preset = model.supportsCustomDimensions ? gptDimensions(settings.aspectRatio) : null;
  const isCustom =
    preset &&
    settings.width &&
    settings.height &&
    (preset.width !== settings.width || preset.height !== settings.height);
  return [
    isCustom ? `${settings.width}×${settings.height}` : ratio,
    !model.supportsCustomDimensions && model.supportedSizes.length > 1 && settings.imageSize,
    count > 1 && `×${count}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function imageSizePatch(
  settings: NodeFlowImageDraft,
  imageSize: NodeFlowImageDraft["imageSize"],
  count: number,
): NodeFlowImagePreferencePatch {
  const maxImages =
    settings.model === NANO_BANANA_3_MODEL_ID ? nanoBanana3MaxImagesForSize(imageSize) : count;
  return {
    image: {
      imageSize,
      ...(getImageModelConfig(settings.model).supportsHd && {
        midjourneyOptions: {
          ...DEFAULT_MIDJOURNEY,
          ...settings.midjourneyOptions,
          hd: imageSize === "2K",
        },
      }),
    },
    ...(count > maxImages && { count: maxImages as NodeFlowNode["draft"]["count"] }),
  };
}

export function NodeFlowImageSettings({
  settings,
  count,
  outputCount,
  hasReferenceImages,
  disabled,
  batchResultMode,
  onChange,
  onNegativePromptChange,
  onBatchResultModeChange,
}: {
  settings: NodeFlowImageDraft;
  count: NodeFlowNode["draft"]["count"];
  outputCount: number;
  hasReferenceImages: boolean;
  disabled: boolean;
  batchResultMode: NodeFlowBatchResultMode;
  onChange: (patch: NodeFlowImagePreferencePatch) => void;
  onNegativePromptChange: (negativePrompt: string | undefined) => void;
  onBatchResultModeChange: (mode: NodeFlowBatchResultMode) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const negativeId = useId();
  const model = getImageModelConfig(settings.model);
  const presetSize = useRef<{ width: number; height: number } | null>(null);
  const setAspectRatio = (aspectRatio: NodeFlowImageDraft["aspectRatio"]) => {
    if (!model.supportsCustomDimensions) return onChange({ image: { aspectRatio } });
    const size = gptDimensions(aspectRatio);
    presetSize.current = size;
    onChange({ image: { aspectRatio, width: size?.width, height: size?.height } });
  };
  const setDimensions = (width: number | undefined, height: number | undefined) => {
    const preset = presetSize.current;
    presetSize.current = null;
    if (!width || !height || (preset?.width === width && preset.height === height)) return;
    onChange({ image: { width, height } });
  };
  return (
    <ComposerSettings
      label={t("controls.parameters")}
      summary={imageSettingsSummary(settings, outputCount, t("controls.ratioAuto"))}
      disabled={disabled}
      data-image-params-trigger
    >
      <ImageSettings
        currentModel={model}
        aspectRatio={settings.aspectRatio}
        setAspectRatio={setAspectRatio}
        imageSize={settings.imageSize}
        setImageSize={(size) => onChange(imageSizePatch(settings, size, count))}
        numberOfImages={count}
        setNumberOfImages={(next) => onChange({ count: next as NodeFlowNode["draft"]["count"] })}
        quality={settings.quality}
        setQuality={(quality) => onChange({ image: { quality } })}
        width={settings.width}
        height={settings.height}
        setDimensions={setDimensions}
        setWidth={(width) => setDimensions(width, settings.height)}
        setHeight={(height) => setDimensions(settings.width, height)}
        midjourneyOptions={settings.midjourneyOptions ?? DEFAULT_MIDJOURNEY}
        setMidjourneyOptions={(midjourneyOptions) =>
          onChange({
            image: {
              midjourneyOptions,
              ...(midjourneyOptions.hd !== (settings.midjourneyOptions?.hd ?? false) && {
                imageSize: midjourneyOptions.hd ? "2K" : "1K",
              }),
            },
          })
        }
        hasReferenceImages={hasReferenceImages}
      />
      {outputCount > 1 && (
        <SettingsSection label={t("selected.results")}>
          <PillGroup
            options={["tile", "stack"] as const}
            value={batchResultMode}
            onChange={onBatchResultModeChange}
            renderLabel={(mode) => t(`batchResult.${mode}`)}
          />
        </SettingsSection>
      )}
      <SettingsSection label={t("controls.negativePrompt")}>
        <Textarea
          id={negativeId}
          aria-label={t("controls.negativePrompt")}
          className="min-h-16 resize-none rounded-[8px] px-2.5 py-2 text-xs focus-visible:ring-1 focus-visible:ring-offset-0 md:text-xs"
          value={settings.negativePrompt ?? ""}
          maxLength={MAX_NODE_FLOW_PROMPT_LENGTH}
          placeholder={t("controls.negativePromptPlaceholder")}
          onChange={(event) => {
            const next = event.currentTarget.value;
            onNegativePromptChange(next.trim() ? next : undefined);
          }}
        />
      </SettingsSection>
    </ComposerSettings>
  );
}

export function NodeFlowVideoSettings({
  settings,
  disabled,
  onChange,
}: {
  settings: NodeFlowVideoDraft;
  disabled: boolean;
  onChange: (settings: NodeFlowVideoDraft) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const model = getVideoModelConfig(settings.model);
  const audioOn = settings.audio !== false;
  const summary = [
    settings.aspectRatio === "auto" ? t("video.auto") : settings.aspectRatio,
    settings.resolution,
    `${settings.duration}s`,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <ComposerSettings
      label={t("video.parameters")}
      summary={summary}
      disabled={disabled}
      data-video-params-trigger
      data-video-audio-setting={model.supportsAudio ? (audioOn ? "on" : "off") : undefined}
    >
      <VideoSettings
        currentVideoModel={model}
        supportedAspectRatios={getNodeFlowVideoAspectRatios(settings.model, settings.mode)}
        videoAspectRatio={settings.aspectRatio}
        setVideoAspectRatio={(aspectRatio) => onChange({ ...settings, aspectRatio })}
        videoDuration={settings.duration}
        setVideoDuration={(duration) => onChange({ ...settings, duration })}
        videoResolution={settings.resolution}
        setVideoResolution={(resolution) => onChange({ ...settings, resolution })}
      />
      {model.supportsAudio && (
        <SettingsSection>
          <SettingsSwitch
            label={t("video.audio")}
            checked={audioOn}
            onChange={(audio) => onChange({ ...settings, audio })}
          />
        </SettingsSection>
      )}
    </ComposerSettings>
  );
}
