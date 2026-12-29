import {
  ArrowClockwiseIcon,
  ArrowsInSimpleIcon,
  ArrowsOutSimpleIcon,
  BezierCurveIcon,
  CaretDownIcon,
  CopyIcon,
  CornersOutIcon,
  CropIcon,
  DotsThreeIcon,
  EraserIcon,
  FilmStripIcon,
  FlipHorizontalIcon,
  FlipVerticalIcon,
  FloppyDiskIcon,
  FrameCornersIcon,
  QuestionIcon,
  SlidersHorizontalIcon,
  StackSimpleIcon,
  TextAaIcon,
  TShirtIcon,
} from "@phosphor-icons/react";
import {
  NANO_BANANA_3_DECOMPOSE_MAX_LAYERS,
  quoteNanoBanana3DecomposeMicroUsd,
} from "@repo/shared";
import { useTranslation } from "react-i18next";
import { useMenuIsOpen } from "tldraw";
import { BerryOrbit } from "@/components/common/berryon-loader";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useCostLabel } from "@/lib/billing-display";
import { useBillingEnabled } from "@/lib/billing-mode";
import type { UpscaleChoice, UpscaleDropdownSection } from "./use-toolbar-upscale-utils";

interface ToolbarButtonBaseProps {
  compact: boolean;
  buttonClassName: string;
}

interface FloatingToolbarUpscaleButtonProps extends ToolbarButtonBaseProps {
  sections: UpscaleDropdownSection[];
  onUpscale: (choice: UpscaleChoice, approvedMicroUsd?: number) => void;
}

/** Primary `Upscale` control: grouped Nano Banana 3 Studio HD & SeedVR dropdown with live quotes. */
export function FloatingToolbarUpscaleButton({
  compact,
  buttonClassName,
  sections,
  onUpscale,
}: FloatingToolbarUpscaleButtonProps) {
  const { t } = useTranslation("canvas");
  const [open, onOpenChange] = useMenuIsOpen("berryon-media-upscale");
  const label = t("floatingToolbar.upscale");
  const trigger = (
    <DropdownMenuTrigger asChild>
      <button type="button" className={buttonClassName} aria-label={label}>
        <CornersOutIcon className="h-4 w-4" />
        {!compact && <span>{label}</span>}
        {!compact && <CaretDownIcon className="h-3 w-3" />}
      </button>
    </DropdownMenuTrigger>
  );
  return (
    <DropdownMenu modal={false} open={open} onOpenChange={onOpenChange}>
      {compact ? (
        <Tooltip>
          <TooltipTrigger asChild>{trigger}</TooltipTrigger>
          <TooltipContent side="top">{label}</TooltipContent>
        </Tooltip>
      ) : (
        trigger
      )}
      <DropdownMenuContent
        align="start"
        side="bottom"
        collisionPadding={8}
        className="z-[300] w-72 max-w-[calc(100vw-16px)] overscroll-contain"
      >
        {sections.map((section, sectionIndex) => (
          <div key={section.id}>
            {sectionIndex > 0 ? <DropdownMenuSeparator /> : null}
            <DropdownMenuLabel className="text-xs text-muted-foreground">
              {section.label}
            </DropdownMenuLabel>
            {section.options.map((option) => (
              <DropdownMenuItem
                key={option.value}
                disabled={option.disabled}
                onSelect={() => onUpscale(option.value, option.approvedMicroUsd)}
                className="flex-col items-stretch gap-0.5"
              >
                <span className="flex w-full justify-between gap-3">
                  <span>{option.label}</span>
                  {option.sublabel && (
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {option.sublabel}
                    </span>
                  )}
                </span>
                {(option.disabledReason || option.description) && (
                  <span className="text-xs text-muted-foreground">
                    {option.disabledReason || option.description}
                  </span>
                )}
              </DropdownMenuItem>
            ))}
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface FloatingToolbarSplitLayersButtonProps extends ToolbarButtonBaseProps {
  isDecomposing: boolean;
  onDecompose: (approvedMicroUsd?: number) => void;
}

/**
 * Primary `Split layers` control. Runs decompose in a single click; cloud mode
 * attaches a subtle `?` hover tooltip with the concise per-layer billing note.
 */
export function FloatingToolbarSplitLayersButton(props: FloatingToolbarSplitLayersButtonProps) {
  return useBillingEnabled() ? (
    <SplitLayersOneClickButton {...props} />
  ) : (
    <SplitLayersDirectButton {...props} />
  );
}

function SplitLayersDirectButton({
  compact,
  buttonClassName,
  isDecomposing,
  onDecompose,
}: FloatingToolbarSplitLayersButtonProps) {
  const { t } = useTranslation("canvas");
  const label = t("imageTools.splitLayers");
  const button = (
    <button
      type="button"
      className={buttonClassName}
      aria-label={label}
      aria-busy={isDecomposing}
      disabled={isDecomposing}
      onClick={() => onDecompose()}
    >
      {isDecomposing ? <BerryOrbit /> : <StackSimpleIcon className="h-4 w-4" />}
      {!compact && <span>{label}</span>}
    </button>
  );
  return compact ? (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  ) : (
    button
  );
}

function SplitLayersOneClickButton({
  compact,
  buttonClassName,
  isDecomposing,
  onDecompose,
}: FloatingToolbarSplitLayersButtonProps) {
  const { t } = useTranslation("canvas");
  const costLabel = useCostLabel();
  const label = t("imageTools.splitLayers");
  const approvedMicroUsd = quoteNanoBanana3DecomposeMicroUsd({}).microUsd;
  const perLayerCost = costLabel(quoteNanoBanana3DecomposeMicroUsd({ layerCount: 1 }).microUsd);
  return (
    <div className="inline-flex items-center">
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className={buttonClassName}
            aria-label={label}
            aria-busy={isDecomposing}
            disabled={isDecomposing}
            onClick={() => onDecompose(approvedMicroUsd)}
          >
            {isDecomposing ? <BerryOrbit /> : <StackSimpleIcon className="h-4 w-4" />}
            {!compact && <span>{label}</span>}
          </button>
        </TooltipTrigger>
        <TooltipContent side="top">
          {`${label} · ${perLayerCost}${t("floatingToolbar.decomposePerLayerUnit")} · ≤ ${costLabel(approvedMicroUsd)}`}
        </TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-split-layers-billing-help
            aria-label={t("floatingToolbar.decomposeBillingAria")}
            className="-ml-1.5 mr-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-muted-foreground/75 transition-colors hover:bg-accent/80 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <QuestionIcon className="h-3.5 w-3.5" />
          </button>
        </TooltipTrigger>
        <TooltipContent
          side="bottom"
          collisionPadding={8}
          className="z-[300] max-w-64 whitespace-normal text-xs leading-relaxed"
        >
          {t("floatingToolbar.decomposeBillingDescription", {
            perLayer: perLayerCost,
            maxLayers: NANO_BANANA_3_DECOMPOSE_MAX_LAYERS,
          })}
        </TooltipContent>
      </Tooltip>
    </div>
  );
}

interface FloatingToolbarMoreMenuProps extends ToolbarButtonBaseProps {
  handoffScope?: unknown;
  isVideo: boolean;
  isSaving: boolean;
  canSaveToAssets: boolean;
  onExpand: () => void;
  onEraser: () => void;
  onEditText: () => void;
  onVectorize: () => void;
  onCrop: () => void;
  onAdjust: () => void;
  onMotion: () => void;
  onFlipHorizontal: () => void;
  onFlipVertical: () => void;
  onRotate90: () => void;
  onMockup: () => void;
  onCompress: () => void;
  onPreview: () => void;
  onCopy: () => void;
  onSaveToAssets: () => void;
}

export function FloatingToolbarMoreMenu({
  handoffScope,
  isVideo,
  compact,
  buttonClassName,
  isSaving,
  canSaveToAssets,
  onExpand,
  onEraser,
  onEditText,
  onVectorize,
  onCrop,
  onAdjust,
  onMotion,
  onFlipHorizontal,
  onFlipVertical,
  onRotate90,
  onMockup,
  onCompress,
  onPreview,
  onCopy,
  onSaveToAssets,
}: FloatingToolbarMoreMenuProps) {
  const { t } = useTranslation("canvas");
  const billingEnabled = useBillingEnabled();
  const moreLabel = t("floatingToolbar.more");
  const [menuOpen, onMenuOpenChange] = useMenuIsOpen("berryon-media-more");
  const trigger = (
    <DropdownMenuTrigger asChild>
      <button
        type="button"
        className={buttonClassName}
        aria-label={moreLabel}
        data-canvas-toolbar-more
      >
        <DotsThreeIcon className="h-4 w-4" weight="bold" />
        {!compact && <span>{moreLabel}</span>}
      </button>
    </DropdownMenuTrigger>
  );

  return (
    <DropdownMenu
      modal={false}
      handoffScope={handoffScope}
      open={menuOpen}
      onOpenChange={onMenuOpenChange}
    >
      {compact ? (
        <Tooltip>
          <TooltipTrigger asChild>{trigger}</TooltipTrigger>
          <TooltipContent side="top">{moreLabel}</TooltipContent>
        </Tooltip>
      ) : (
        trigger
      )}
      <DropdownMenuContent
        align="end"
        side="bottom"
        collisionPadding={8}
        className="z-[300] w-64 max-w-[calc(100vw-16px)] max-h-[min(90dvh,var(--radix-dropdown-menu-content-available-height,90dvh))] overflow-y-auto overscroll-contain"
        onWheel={(event) => {
          if (event.deltaX) event.preventDefault();
          event.stopPropagation();
        }}
      >
        {!isVideo && (
          <>
            <DropdownMenuLabel className="text-xs text-muted-foreground">
              {t("floatingToolbar.aiTools")}
            </DropdownMenuLabel>
            <DropdownMenuItem onSelect={onExpand}>
              <FrameCornersIcon />
              {t("floatingToolbar.expand")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onEraser}>
              <EraserIcon />
              {t("imageTools.eraser")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onEditText}>
              <TextAaIcon />
              {t("imageTools.editText.title")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onMotion}>
              <FilmStripIcon />
              {t("imageTools.motion")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onMockup}>
              <TShirtIcon />
              {t("floatingToolbar.mockup")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onCrop}>
              <CropIcon />
              {t("floatingToolbar.crop")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onAdjust}>
              <SlidersHorizontalIcon />
              {t("imageTools.adjust.title")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onFlipHorizontal}>
              <FlipHorizontalIcon />
              <span className="flex-1">{t("imageTools.flipHorizontal")}</span>
              <span className="text-xs text-muted-foreground">⇧H</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onFlipVertical}>
              <FlipVerticalIcon />
              <span className="flex-1">{t("imageTools.flipVertical")}</span>
              <span className="text-xs text-muted-foreground">⇧V</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onRotate90}>
              <ArrowClockwiseIcon />
              {t("imageTools.rotate90")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs text-muted-foreground">
              {t("floatingToolbar.fileGroup")}
            </DropdownMenuLabel>
            <DropdownMenuItem onSelect={onCompress}>
              <ArrowsInSimpleIcon />
              <span className="flex-1">{t("floatingToolbar.compress")}</span>
              {billingEnabled && (
                <span className="text-xs text-muted-foreground">
                  {t("floatingToolbar.compressNoCredits")}
                </span>
              )}
            </DropdownMenuItem>
            <DropdownMenuItem data-testid="more-menu-vectorize" onSelectAfterClose={onVectorize}>
              <BezierCurveIcon />
              <span className="flex-1">{t("floatingToolbar.vectorize")}</span>
              {billingEnabled && (
                <span className="text-xs text-muted-foreground">
                  {t("floatingToolbar.compressNoCredits")}
                </span>
              )}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onPreview}>
              <ArrowsOutSimpleIcon />
              {t("imagePreview.open")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          {t("floatingToolbar.organize")}
        </DropdownMenuLabel>
        <DropdownMenuItem onSelect={onCopy}>
          <CopyIcon />
          {t("floatingToolbar.duplicate")}
        </DropdownMenuItem>
        {canSaveToAssets && (
          <DropdownMenuItem aria-busy={isSaving} disabled={isSaving} onSelect={onSaveToAssets}>
            {isSaving ? <BerryOrbit /> : <FloppyDiskIcon />}
            {t("floatingToolbar.saveToAssets")}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
