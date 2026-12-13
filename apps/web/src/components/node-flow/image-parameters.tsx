import {
  GPT_IMAGE_2_DEFAULT_DIMENSIONS_BY_RATIO,
  getDefaultGptImage2Dimensions,
  getImageModelConfig,
  MAX_NODE_FLOW_PROMPT_LENGTH,
  type NodeFlowImageDraft,
} from "@repo/shared";
import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { NodeFlowBatchResultMode } from "@/lib/node-flow-batch-result-preferences";
import { FlowIcon } from "./flow-icons";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./image-parameters.css";

type AspectRatio = NodeFlowImageDraft["aspectRatio"];
type QualityTier = NonNullable<NodeFlowImageDraft["quality"]>;

const KNOWN_RATIOS: Partial<Record<AspectRatio, { width: number; height: number }>> = {
  auto: { width: 1, height: 1 },
  "1:1": { width: 1, height: 1 },
  "4:3": { width: 4, height: 3 },
  "3:4": { width: 3, height: 4 },
  "16:9": { width: 16, height: 9 },
  "9:16": { width: 9, height: 16 },
  "3:2": { width: 3, height: 2 },
  "2:3": { width: 2, height: 3 },
  "21:9": { width: 21, height: 9 },
  "5:4": { width: 5, height: 4 },
  "4:5": { width: 4, height: 5 },
  "1:4": { width: 1, height: 4 },
  "4:1": { width: 4, height: 1 },
  "1:8": { width: 1, height: 8 },
  "8:1": { width: 8, height: 1 },
};

const QUALITY_TIERS: readonly QualityTier[] = ["low", "medium", "high"];

function parseRatioDimensions(value: AspectRatio): { width: number; height: number } {
  const preset = KNOWN_RATIOS[value];
  if (preset) return preset;
  const parts = value.split(":").map(Number);
  if (
    parts.length === 2 &&
    Number.isFinite(parts[0]) &&
    Number.isFinite(parts[1]) &&
    parts[0] > 0 &&
    parts[1] > 0
  ) {
    return { width: parts[0], height: parts[1] };
  }
  return { width: 1, height: 1 };
}

function RatioGlyph({ ratio, size }: { ratio: AspectRatio; size: number }) {
  const { width, height } = parseRatioDimensions(ratio);
  const longest = Math.max(width, height);
  return (
    <span className="nf-image-ratio-glyph" style={{ width: size, height: size }} aria-hidden>
      <span
        style={{
          width: ratio === "auto" ? size * 0.72 : (size * width) / longest,
          height: ratio === "auto" ? size * 0.72 : (size * height) / longest,
          ...(ratio === "auto" && { borderStyle: "dashed" }),
        }}
      />
    </span>
  );
}

export interface NodeFlowImageParametersProps {
  settings: NodeFlowImageDraft;
  disabled: boolean;
  onChange: (
    patch: Partial<
      Pick<
        NodeFlowImageDraft,
        "aspectRatio" | "imageSize" | "quality" | "width" | "height" | "midjourneyOptions"
      >
    >,
  ) => void;
}

export function NodeFlowImageParameters({
  settings,
  disabled,
  onChange,
}: NodeFlowImageParametersProps) {
  const { t } = useTranslation("nodeFlow");
  const [open, setOpen] = useState(false);
  const config = getImageModelConfig(settings.model);
  const supportedRatios: readonly AspectRatio[] = config.supportsCustomDimensions
    ? ["auto", ...(Object.keys(GPT_IMAGE_2_DEFAULT_DIMENSIONS_BY_RATIO) as AspectRatio[])]
    : config.supportedAspectRatios;
  const sizeOptions =
    !config.supportsCustomDimensions && config.supportedSizes.length > 1
      ? config.supportedSizes
      : [];
  const qualityOptions: readonly QualityTier[] = config.supportsQuality ? QUALITY_TIERS : [];
  if (supportedRatios.length === 0 && sizeOptions.length === 0 && qualityOptions.length === 0) {
    return null;
  }

  const ratioLabel =
    settings.aspectRatio === "auto" ? t("controls.ratioAuto") : settings.aspectRatio;
  const secondaryLabel =
    config.supportsQuality && settings.quality
      ? t(`controls.quality_${settings.quality}`)
      : sizeOptions.length > 0 || !config.supportsCustomDimensions
        ? settings.imageSize
        : null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          disabled={disabled}
          className="nf-image-parameters-trigger nodrag nopan nowheel"
          aria-label={t("controls.parameters")}
        >
          <RatioGlyph ratio={settings.aspectRatio} size={16} />
          <span className="nf-image-parameters-value">
            <span>{ratioLabel}</span>
            {secondaryLabel && (
              <span className="nf-image-parameters-quality-value">
                <span className="nf-image-parameters-dot" aria-hidden>
                  ·
                </span>
                {secondaryLabel}
              </span>
            )}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        ref={nodeFlowWheelGuard}
        side="bottom"
        align="center"
        sideOffset={8}
        aria-label={t("controls.parameters")}
        className="nf-image-controls-popover nf-image-parameters-popover nodrag nopan nowheel"
      >
        <ImageParametersPanel
          settings={settings}
          supportedRatios={supportedRatios}
          sizeOptions={sizeOptions}
          qualityOptions={qualityOptions}
          supportsCustomDimensions={Boolean(config.supportsCustomDimensions)}
          disabled={disabled}
          onChange={onChange}
        />
      </PopoverContent>
    </Popover>
  );
}

function ImageParametersPanel({
  settings,
  supportedRatios,
  sizeOptions,
  qualityOptions,
  supportsCustomDimensions,
  disabled,
  onChange,
}: NodeFlowImageParametersProps & {
  supportedRatios: readonly AspectRatio[];
  sizeOptions: readonly NodeFlowImageDraft["imageSize"][];
  qualityOptions: readonly QualityTier[];
  supportsCustomDimensions: boolean;
}) {
  const { t } = useTranslation("nodeFlow");
  const sizeId = useId();
  const qualityId = useId();
  const ratioId = useId();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const sizeIndex = Math.max(0, sizeOptions.indexOf(settings.imageSize));
  const qualityIndex = settings.quality ? qualityOptions.indexOf(settings.quality) : -1;
  const hasSquare = supportedRatios.includes("1:1");
  const gridRatios = hasSquare
    ? supportedRatios.filter((ratio) => ratio !== "1:1")
    : supportedRatios;

  const selectRatio = (nextRatio: AspectRatio) => {
    if (supportsCustomDimensions) {
      if (nextRatio === "auto") {
        onChange({ aspectRatio: "auto", width: undefined, height: undefined });
        return;
      }
      const dims = getDefaultGptImage2Dimensions(
        nextRatio as keyof typeof GPT_IMAGE_2_DEFAULT_DIMENSIONS_BY_RATIO,
      );
      onChange({
        aspectRatio: nextRatio,
        ...(dims ? { width: dims.width, height: dims.height } : {}),
      });
      return;
    }
    onChange({ aspectRatio: nextRatio });
  };

  const renderRatio = (ratio: AspectRatio, square = false) => (
    <Button
      type="button"
      variant="ghost"
      key={ratio}
      disabled={disabled}
      aria-pressed={settings.aspectRatio === ratio}
      onClick={() => selectRatio(ratio)}
      className="nf-image-ratio-option"
      data-square={square || undefined}
    >
      <RatioGlyph ratio={ratio} size={square ? 20 : 14} />
      <span>{ratio === "auto" ? t("controls.ratioAuto") : ratio}</span>
    </Button>
  );

  return (
    <div className="nf-image-parameters-panel">
      {sizeOptions.length > 1 && (
        <section className="nf-image-parameters-section">
          <div id={sizeId} className="nf-image-parameters-label">
            {t("controls.quality")}
          </div>
          {/* biome-ignore lint/a11y/useSemanticElements: Preserve the reference div layout for this command button group. */}
          <div className="nf-image-quality-group" role="group" aria-labelledby={sizeId}>
            <span
              className="nf-image-selection-highlight nf-image-quality-highlight"
              aria-hidden
              style={{
                left: mounted
                  ? `calc(2px + ((100% - 4px) / ${sizeOptions.length}) * ${sizeIndex})`
                  : 0,
                width: mounted ? `calc((100% - 4px) / ${sizeOptions.length})` : 0,
              }}
            />
            {sizeOptions.map((size) => (
              <Button
                type="button"
                variant="ghost"
                key={size}
                disabled={disabled}
                aria-pressed={settings.imageSize === size}
                onClick={() =>
                  onChange({
                    imageSize: size,
                    ...(getImageModelConfig(settings.model).supportsHd && {
                      midjourneyOptions: {
                        raw: false,
                        referenceStrength: 1,
                        ...settings.midjourneyOptions,
                        hd: size === "2K",
                      },
                    }),
                  })
                }
                className="nf-image-quality-option"
              >
                {size}
              </Button>
            ))}
          </div>
        </section>
      )}
      {qualityOptions.length > 0 && (
        <section className="nf-image-parameters-section">
          <div id={qualityId} className="nf-image-parameters-label">
            {t("controls.qualityTier")}
          </div>
          {/* biome-ignore lint/a11y/useSemanticElements: Preserve the reference div layout for this command button group. */}
          <div className="nf-image-quality-group" role="group" aria-labelledby={qualityId}>
            <span
              className="nf-image-selection-highlight nf-image-quality-highlight"
              aria-hidden
              style={{
                left: mounted
                  ? `calc(2px + ((100% - 4px) / ${qualityOptions.length}) * ${qualityIndex})`
                  : 0,
                width:
                  mounted && qualityIndex >= 0
                    ? `calc((100% - 4px) / ${qualityOptions.length})`
                    : 0,
              }}
            />
            {qualityOptions.map((tier) => (
              <Button
                type="button"
                variant="ghost"
                key={tier}
                disabled={disabled}
                aria-pressed={settings.quality === tier}
                onClick={() => onChange({ quality: tier })}
                className="nf-image-quality-option"
              >
                {t(`controls.quality_${tier}`)}
              </Button>
            ))}
          </div>
        </section>
      )}
      {supportedRatios.length > 0 && (
        <section className="nf-image-parameters-section">
          <div id={ratioId} className="nf-image-parameters-label">
            {t("controls.ratio")}
          </div>
          {/* biome-ignore lint/a11y/useSemanticElements: Preserve the reference div layout for this command button group. */}
          <div className="nf-image-ratio-group" role="group" aria-labelledby={ratioId}>
            {hasSquare && <div className="nf-image-square-column">{renderRatio("1:1", true)}</div>}
            <div className="nf-image-ratio-grid">
              {gridRatios.map((ratio) => renderRatio(ratio))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

export interface NodeFlowImageQuantityProps {
  count: 1 | 2 | 3 | 4;
  /** Locks the whole control (active run/read-only). */
  disabled: boolean;
  /** Disables only the variation count options (fixed-output or non-N models); settings stay reachable. */
  quantityDisabled?: boolean;
  batchResultMode: NodeFlowBatchResultMode;
  onChange: (count: 1 | 2 | 4) => void;
  onBatchResultModeChange: (mode: NodeFlowBatchResultMode) => void;
}

export function NodeFlowImageQuantity({
  count,
  disabled,
  quantityDisabled = false,
  batchResultMode,
  onChange,
  onBatchResultModeChange,
}: NodeFlowImageQuantityProps) {
  const { t } = useTranslation("nodeFlow");
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          disabled={disabled}
          aria-label={
            quantityDisabled ? t("batchResult.triggerLabel") : t("controls.variations", { count })
          }
          title={
            quantityDisabled ? t("batchResult.triggerLabel") : t("controls.variations", { count })
          }
          className="nf-image-quantity-trigger nodrag nopan nowheel"
        >
          {quantityDisabled ? <FlowIcon name="toolbar-more" /> : `${count}×`}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        ref={nodeFlowWheelGuard}
        side="bottom"
        align="center"
        sideOffset={8}
        aria-label={t("controls.variations", { count })}
        className="nf-image-controls-popover nf-image-quantity-popover nodrag nopan nowheel"
      >
        <div className="nf-image-quantity-panel">
          {([4, 2, 1] as const).map((quantity) => (
            <Button
              type="button"
              variant="ghost"
              key={quantity}
              disabled={disabled || quantityDisabled}
              className="nf-image-quantity-option"
              aria-pressed={count === quantity}
              aria-label={t("controls.variations", { count: quantity })}
              onClick={() => {
                onChange(quantity);
                setOpen(false);
              }}
            >
              {quantity}×
            </Button>
          ))}
          <span className="nf-tool-divider" />
          <fieldset className="nf-image-batch-result">
            <legend className="nf-image-batch-result-label">{t("batchResult.label")}</legend>
            <div className="nf-image-batch-result-options">
              {(["tile", "stack"] as const).map((mode) => (
                <Button
                  type="button"
                  variant="ghost"
                  key={mode}
                  disabled={disabled}
                  className="nf-image-quantity-option"
                  aria-pressed={batchResultMode === mode}
                  aria-label={t(`batchResult.${mode}`)}
                  onClick={() => onBatchResultModeChange(mode)}
                >
                  {t(`batchResult.${mode}`)}
                </Button>
              ))}
            </div>
          </fieldset>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export interface NodeFlowNegativePromptProps {
  value: string | undefined;
  disabled: boolean;
  onChange: (negativePrompt: string | undefined) => void;
}

/** Optional negative prompt for image nodes (GN subset): persisted in the image draft only. */
export function NodeFlowNegativePrompt({ value, disabled, onChange }: NodeFlowNegativePromptProps) {
  const { t } = useTranslation("nodeFlow");
  const [open, setOpen] = useState(false);
  const fieldId = useId();
  const current = value ?? "";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          disabled={disabled}
          className="nf-negative-prompt-trigger nodrag nopan nowheel"
          aria-label={t("controls.negativePrompt")}
          title={t("controls.negativePrompt")}
          data-active={current.trim() ? true : undefined}
        >
          <FlowIcon name="toolbar-more" />
          <span>{t("controls.negativePrompt")}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        side="bottom"
        className="nf-negative-prompt-popover nodrag nopan nowheel"
        ref={nodeFlowWheelGuard}
      >
        <label htmlFor={fieldId} className="nf-negative-prompt-label">
          {t("controls.negativePrompt")}
        </label>
        <textarea
          id={fieldId}
          className="nf-negative-prompt-input"
          value={current}
          maxLength={MAX_NODE_FLOW_PROMPT_LENGTH}
          disabled={disabled}
          placeholder={t("controls.negativePromptPlaceholder")}
          onChange={(event) => {
            const next = event.currentTarget.value;
            onChange(next.trim() ? next : undefined);
          }}
        />
        <div className="nf-negative-prompt-actions">
          <span className="nf-negative-prompt-hint">{t("controls.negativePromptHint")}</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled || !current}
            onClick={() => onChange(undefined)}
          >
            {t("controls.negativePromptClear")}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
