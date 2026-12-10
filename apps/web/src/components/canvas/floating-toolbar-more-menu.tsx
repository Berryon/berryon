import {
  ArrowClockwiseIcon,
  ArrowsInSimpleIcon,
  ArrowsOutSimpleIcon,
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
import { env } from "@/env";
import { useCostLabel } from "@/lib/billing-display";
import type { UpscaleChoice, UpscaleDropdownSection } from "./use-toolbar-upscale-utils";

interface ToolbarButtonBaseProps {
  compact: boolean;
  buttonClassName: string;
}

interface FloatingToolbarUpscaleButtonProps extends ToolbarButtonBaseProps {
  sections: UpscaleDropdownSection[];
  onUpscale: (choice: UpscaleChoice) => void;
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
                onSelect={() => onUpscale(option.value)}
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
  onDecompose: () => void;
}

/**
 * Primary `Split layers` control. Self-host has no complimentary offer or credit
 * ledger, so it runs the decompose in one click; cloud shows the billing note first.
 */
export function FloatingToolbarSplitLayersButton(props: FloatingToolbarSplitLayersButtonProps) {
  return env.VITE_SELF_HOST_MODE ? (
    <SplitLayersDirectButton {...props} />
  ) : (
    <SplitLayersOfferMenu {...props} />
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
      onClick={onDecompose}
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

function SplitLayersOfferMenu({
  compact,
  buttonClassName,
  isDecomposing,
  onDecompose,
}: FloatingToolbarSplitLayersButtonProps) {
  const { t } = useTranslation("canvas");
  const costLabel = useCostLabel();
  const [open, onOpenChange] = useMenuIsOpen("berryon-media-split-layers");
  const label = t("imageTools.splitLayers");
  const trigger = (
    <DropdownMenuTrigger asChild>
      <button
        type="button"
        className={buttonClassName}
        aria-label={label}
        aria-busy={isDecomposing}
        disabled={isDecomposing}
      >
        {isDecomposing ? <BerryOrbit /> : <StackSimpleIcon className="h-4 w-4" />}
        {!compact && <span>{label}</span>}
        {!compact && !isDecomposing && <CaretDownIcon className="h-3 w-3" />}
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
        className="z-[300] w-80 max-w-[calc(100vw-16px)] overscroll-contain p-2"
      >
        <div className="px-2 py-1 text-xs text-muted-foreground">
          <p className="font-medium text-foreground">
            {t("floatingToolbar.decomposeBillingTitle")}
          </p>
          <p className="mt-1">
            {t("floatingToolbar.decomposeBillingDescription", {
              perLayer: costLabel(quoteNanoBanana3DecomposeMicroUsd({ layerCount: 1 }).microUsd),
              reserved: costLabel(quoteNanoBanana3DecomposeMicroUsd({}).microUsd),
              maxLayers: NANO_BANANA_3_DECOMPOSE_MAX_LAYERS,
            })}
          </p>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={isDecomposing} onSelect={onDecompose}>
          <StackSimpleIcon />
          {t("floatingToolbar.startDecompose")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface FloatingToolbarMoreMenuProps extends ToolbarButtonBaseProps {
  isVideo: boolean;
  isSaving: boolean;
  canSaveToAssets: boolean;
  onExpand: () => void;
  onEraser: () => void;
  onEditText: () => void;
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
  isVideo,
  compact,
  buttonClassName,
  isSaving,
  canSaveToAssets,
  onExpand,
  onEraser,
  onEditText,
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
    <DropdownMenu modal={false} open={menuOpen} onOpenChange={onMenuOpenChange}>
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
              <span className="text-xs text-muted-foreground">
                {t("floatingToolbar.compressNoCredits")}
              </span>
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
