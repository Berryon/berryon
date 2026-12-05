import {
  ArrowsInSimpleIcon,
  CaretLeftIcon,
  CopyIcon,
  CornersOutIcon,
  DotsThreeIcon,
  FloppyDiskIcon,
  FrameCornersIcon,
  SelectionForegroundIcon,
  StackSimpleIcon,
} from "@phosphor-icons/react";
import { LAYERIZE_USER_CREDIT_CAP, quoteFixedOperationCredits } from "@repo/shared";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMenuIsOpen } from "tldraw";
import { BerryOrbit } from "@/components/common/berryon-loader";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useLayerizeOffer } from "./decompose-cost-help";
import type { DropdownOption } from "./toolbar-dropdown-button";

interface FloatingToolbarMoreMenuProps {
  isVideo: boolean;
  compact: boolean;
  buttonClassName: string;
  upscaleOptions: DropdownOption<"x2" | "x4">[];
  isDecomposing: boolean;
  isRemovingBackground: boolean;
  isSaving: boolean;
  canSaveToAssets: boolean;
  onExpand: () => void;
  onUpscale: (factor: "x2" | "x4") => void;
  onRemoveBackground: () => void;
  onDecompose: () => void;
  onCompress: () => void;
  onCopy: () => void;
  onSaveToAssets: () => void;
}

type DetailView = "upscale" | "decompose";

export function FloatingToolbarMoreMenu({
  isVideo,
  compact,
  buttonClassName,
  upscaleOptions,
  isDecomposing,
  isRemovingBackground,
  isSaving,
  canSaveToAssets,
  onExpand,
  onUpscale,
  onRemoveBackground,
  onDecompose,
  onCompress,
  onCopy,
  onSaveToAssets,
}: FloatingToolbarMoreMenuProps) {
  const { t } = useTranslation("canvas");
  const {
    data: layerizeOffer,
    isPending: isOfferPending,
    isError: isOfferError,
    refetch: refetchOffer,
  } = useLayerizeOffer();
  const offer = isOfferError ? undefined : layerizeOffer;
  const complimentaryAvailable = offer?.complimentaryAvailable === true;
  const moreLabel = t("floatingToolbar.more");
  const [isNarrow, setIsNarrow] = useState(false);
  const [detailView, setDetailView] = useState<DetailView | null>(null);
  const [menuOpen, onMenuOpenChange] = useMenuIsOpen("berryon-media-more", (open) => {
    if (!open) setDetailView(null);
  });
  const backRef = useRef<HTMLDivElement>(null);
  const upscaleRef = useRef<HTMLDivElement>(null);
  const decomposeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 1023px)");
    const update = () => setIsNarrow(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  const showDetail = (view: DetailView) => {
    setDetailView(view);
    requestAnimationFrame(() => backRef.current?.focus());
  };
  const showRoot = () => {
    const previousView = detailView;
    setDetailView(null);
    requestAnimationFrame(() => {
      if (previousView === "upscale") upscaleRef.current?.focus();
      if (previousView === "decompose") decomposeRef.current?.focus();
    });
  };

  const upscaleItems = upscaleOptions.map((option) => (
    <DropdownMenuItem
      key={option.value}
      disabled={option.disabled}
      onSelect={() => onUpscale(option.value)}
      className="flex-col items-stretch gap-0.5"
    >
      <span className="flex w-full justify-between gap-3">
        <span>{option.label}</span>
        {option.sublabel && (
          <span className="text-xs text-muted-foreground">{option.sublabel}</span>
        )}
      </span>
      {(option.disabledReason || option.description) && (
        <span className="text-xs text-muted-foreground">
          {option.disabledReason || option.description}
        </span>
      )}
    </DropdownMenuItem>
  ));
  const decomposeItems = (
    <>
      {!offer && (
        <div className="px-2 py-1 text-xs text-muted-foreground">
          {t(
            isOfferError ? "floatingToolbar.billingUnavailable" : "floatingToolbar.billingLoading",
          )}
        </div>
      )}
      {complimentaryAvailable && (
        <div className="px-2 py-1 text-xs text-muted-foreground">
          <p className="font-medium text-foreground">
            {t("floatingToolbar.decomposeBillingFreeTitle")}
          </p>
          <p className="mt-1">{t("floatingToolbar.decomposeBillingFreeDescription")}</p>
        </div>
      )}
      {offer && (
        <div className="px-2 py-1 text-xs text-muted-foreground">
          <p className="font-medium text-foreground">
            {t(
              complimentaryAvailable
                ? "floatingToolbar.decomposeBillingLaterTitle"
                : "floatingToolbar.decomposeBillingTitle",
            )}
          </p>
          <p className="mt-1">
            {t("floatingToolbar.decomposeBillingDescription", {
              count: LAYERIZE_USER_CREDIT_CAP,
            })}
          </p>
        </div>
      )}
      <DropdownMenuSeparator />
      {isOfferError && (
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault();
            void refetchOffer();
          }}
        >
          {t("floatingToolbar.retryBilling")}
        </DropdownMenuItem>
      )}
      <DropdownMenuItem disabled={isDecomposing || !offer} onSelect={onDecompose}>
        <StackSimpleIcon />
        {t("floatingToolbar.startDecompose")}
      </DropdownMenuItem>
    </>
  );
  const decomposeTriggerContent = (
    <>
      {isDecomposing ? <BerryOrbit /> : <StackSimpleIcon />}
      <span className="flex-1">{t("floatingToolbar.decompose")}</span>
      {offer && (
        <span className="text-xs text-muted-foreground">
          {t(
            complimentaryAvailable
              ? "floatingToolbar.decomposeFreeLabel"
              : "floatingToolbar.decomposePaidLabel",
          )}
        </span>
      )}
      {!offer && isOfferPending && (
        <span className="text-xs text-muted-foreground">{t("floatingToolbar.billingLoading")}</span>
      )}
    </>
  );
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
        {detailView ? (
          <>
            <DropdownMenuItem
              ref={backRef}
              onSelect={(event) => {
                event.preventDefault();
                showRoot();
              }}
            >
              <CaretLeftIcon />
              {t("floatingToolbar.back")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs text-muted-foreground">
              {t(
                detailView === "upscale" ? "floatingToolbar.upscale" : "floatingToolbar.decompose",
              )}
            </DropdownMenuLabel>
            {detailView === "upscale" ? upscaleItems : decomposeItems}
          </>
        ) : (
          <>
            {!isVideo && (
              <>
                <DropdownMenuLabel className="text-xs text-muted-foreground">
                  {t("floatingToolbar.aiTools")}
                </DropdownMenuLabel>
                <DropdownMenuItem onSelect={onExpand}>
                  <FrameCornersIcon />
                  {t("floatingToolbar.expand")}
                </DropdownMenuItem>
                {isNarrow ? (
                  <DropdownMenuItem
                    ref={upscaleRef}
                    onSelect={(event) => {
                      event.preventDefault();
                      showDetail("upscale");
                    }}
                  >
                    <CornersOutIcon />
                    {t("floatingToolbar.upscale")}
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger ref={upscaleRef}>
                      <CornersOutIcon />
                      {t("floatingToolbar.upscale")}
                    </DropdownMenuSubTrigger>
                    <DropdownMenuPortal>
                      <DropdownMenuSubContent className="z-[310] w-72 max-w-[calc(100vw-16px)] max-h-[min(90dvh,var(--radix-dropdown-menu-content-available-height,90dvh))] overflow-y-auto overscroll-contain">
                        {upscaleItems}
                      </DropdownMenuSubContent>
                    </DropdownMenuPortal>
                  </DropdownMenuSub>
                )}
                <DropdownMenuItem
                  disabled={isRemovingBackground}
                  aria-busy={isRemovingBackground}
                  onSelect={onRemoveBackground}
                >
                  {isRemovingBackground ? <BerryOrbit /> : <SelectionForegroundIcon />}
                  <span className="flex-1">{t("floatingToolbar.removeBackground")}</span>
                  <span className="text-xs text-muted-foreground">
                    {t("floatingToolbar.removeBackgroundCost", {
                      count: quoteFixedOperationCredits("background-remove").finalCredits,
                    })}
                  </span>
                </DropdownMenuItem>
                {isNarrow ? (
                  <DropdownMenuItem
                    ref={decomposeRef}
                    aria-busy={isDecomposing}
                    disabled={isDecomposing}
                    onSelect={(event) => {
                      event.preventDefault();
                      showDetail("decompose");
                    }}
                  >
                    {decomposeTriggerContent}
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger
                      ref={decomposeRef}
                      aria-busy={isDecomposing}
                      disabled={isDecomposing}
                    >
                      {decomposeTriggerContent}
                    </DropdownMenuSubTrigger>
                    <DropdownMenuPortal>
                      <DropdownMenuSubContent className="z-[310] w-80 max-w-[calc(100vw-16px)] max-h-[min(90dvh,var(--radix-dropdown-menu-content-available-height,90dvh))] overflow-y-auto overscroll-contain p-2">
                        {decomposeItems}
                      </DropdownMenuSubContent>
                    </DropdownMenuPortal>
                  </DropdownMenuSub>
                )}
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
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
