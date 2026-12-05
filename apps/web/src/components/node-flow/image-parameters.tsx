import { MAX_NODE_FLOW_PROMPT_LENGTH, type NodeFlowImageDraft } from "@repo/shared";
import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { NodeFlowBatchResultMode } from "@/lib/node-flow-batch-result-preferences";
import { FlowIcon } from "./flow-icons";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./image-parameters.css";

const ratios = [
  { value: "1:1", width: 1, height: 1 },
  { value: "4:3", width: 4, height: 3 },
  { value: "3:4", width: 3, height: 4 },
  { value: "16:9", width: 16, height: 9 },
  { value: "9:16", width: 9, height: 16 },
  { value: "3:2", width: 3, height: 2 },
  { value: "2:3", width: 2, height: 3 },
  { value: "21:9", width: 21, height: 9 },
] as const;

type Ratio = (typeof ratios)[number];
type SeedreamQuality = "1K" | "2K" | "3K" | "4K";

const qualities = {
  "seedream-5-lite": ["2K", "3K"],
  "seedream-5-pro": ["1K", "2K"],
  "seedream-5.5": ["1K", "2K"],
  "kling-v4-image": ["2K", "4K"],
} as const;

const SEEDREAM_PARAMETER_MODELS: readonly NodeFlowImageDraft["model"][] = [
  "seedream-5-lite",
  "seedream-5-pro",
  "seedream-5.5",
  "kling-v4-image",
];

function RatioGlyph({ ratio, size }: { ratio: Ratio; size: number }) {
  const longest = Math.max(ratio.width, ratio.height);
  return (
    <span className="nf-image-ratio-glyph" style={{ width: size, height: size }} aria-hidden>
      <span
        style={{
          width: (size * ratio.width) / longest,
          height: (size * ratio.height) / longest,
        }}
      />
    </span>
  );
}

export interface NodeFlowSeedreamParametersProps {
  settings: NodeFlowImageDraft;
  disabled: boolean;
  onChange: (patch: Partial<Pick<NodeFlowImageDraft, "aspectRatio" | "imageSize">>) => void;
}

export function NodeFlowSeedreamParameters({
  settings,
  disabled,
  onChange,
}: NodeFlowSeedreamParametersProps) {
  const { t } = useTranslation("nodeFlow");
  const [open, setOpen] = useState(false);
  const ratio = ratios.find((option) => option.value === settings.aspectRatio);
  if (!SEEDREAM_PARAMETER_MODELS.includes(settings.model)) return null;
  const options = qualities[settings.model as keyof typeof qualities];
  if (!ratio || !options.some((option) => option === settings.imageSize)) return null;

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
          <RatioGlyph ratio={ratio} size={16} />
          <span className="nf-image-parameters-value">
            <span>{ratio.value}</span>
            <span className="nf-image-parameters-quality-value">
              <span className="nf-image-parameters-dot" aria-hidden>
                ·
              </span>
              {settings.imageSize}
            </span>
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        ref={nodeFlowWheelGuard}
        side="top"
        align="center"
        sideOffset={8}
        aria-label={t("controls.parameters")}
        className="nf-image-controls-popover nf-image-parameters-popover nodrag nopan nowheel"
      >
        <SeedreamParametersPanel
          settings={settings}
          options={options}
          disabled={disabled}
          onChange={onChange}
        />
      </PopoverContent>
    </Popover>
  );
}

function SeedreamParametersPanel({
  settings,
  options,
  disabled,
  onChange,
}: NodeFlowSeedreamParametersProps & { options: readonly SeedreamQuality[] }) {
  const { t } = useTranslation("nodeFlow");
  const qualityId = useId();
  const ratioId = useId();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const qualityIndex = options.indexOf(settings.imageSize as SeedreamQuality);
  const ratioIndex = ratios.findIndex((option) => option.value === settings.aspectRatio);
  const squareSelected = ratioIndex === 0;
  const column = (ratioIndex - 1) % 4;
  const row = Math.floor((ratioIndex - 1) / 4);
  const renderRatio = (ratio: Ratio, square = false) => (
    <Button
      type="button"
      variant="ghost"
      key={ratio.value}
      disabled={disabled}
      aria-pressed={settings.aspectRatio === ratio.value}
      onClick={() => onChange({ aspectRatio: ratio.value })}
      className="nf-image-ratio-option"
      data-square={square || undefined}
    >
      <RatioGlyph ratio={ratio} size={square ? 20 : 14} />
      <span>{ratio.value}</span>
    </Button>
  );

  return (
    <div className="nf-image-parameters-panel">
      <section className="nf-image-parameters-section">
        <div id={qualityId} className="nf-image-parameters-label">
          {t("controls.quality")}
        </div>
        {/* biome-ignore lint/a11y/useSemanticElements: Preserve the reference div layout for this command button group. */}
        <div className="nf-image-quality-group" role="group" aria-labelledby={qualityId}>
          <span
            className="nf-image-selection-highlight nf-image-quality-highlight"
            aria-hidden
            style={{ left: mounted ? 2 + qualityIndex * 146 : 0, width: mounted ? 146 : 0 }}
          />
          {options.map((quality) => (
            <Button
              type="button"
              variant="ghost"
              key={quality}
              disabled={disabled}
              aria-pressed={settings.imageSize === quality}
              onClick={() => onChange({ imageSize: quality })}
              className="nf-image-quality-option"
            >
              {quality}
            </Button>
          ))}
        </div>
      </section>
      <section className="nf-image-parameters-section">
        <div id={ratioId} className="nf-image-parameters-label">
          {t("controls.ratio")}
        </div>
        {/* biome-ignore lint/a11y/useSemanticElements: Preserve the reference div layout for this command button group. */}
        <div className="nf-image-ratio-group" role="group" aria-labelledby={ratioId}>
          <span
            className="nf-image-selection-highlight nf-image-ratio-highlight"
            aria-hidden
            style={{
              left: mounted ? 4 : 0,
              top: mounted ? 4 : 0,
              width: mounted ? 56 : 0,
              height: mounted ? 56 : 0,
              ...(!squareSelected &&
                mounted && {
                  left: 66 + column * 57.5,
                  top: 4 + row * 47,
                  width: 53.5,
                  height: 43,
                }),
            }}
          />
          <div className="nf-image-square-column">{renderRatio(ratios[0], true)}</div>
          <div className="nf-image-ratio-grid">
            {ratios.slice(1).map((ratio) => renderRatio(ratio))}
          </div>
        </div>
      </section>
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
        side="top"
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
        side="top"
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
