import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  useBindBrandKit,
  useBrandBrief,
  useBrandKits,
  useUnbindBrandKit,
} from "@/hooks/use-brand-brief";
import type { BrandBindingStatus } from "@/lib/brand-brief";
import { ROUTES, getBrandKitRoute } from "@/lib/routes";
import { cn } from "@/lib/utils";
import {
  CaretDownIcon,
  CheckIcon,
  PaletteIcon,
  PlusIcon,
  SpinnerGapIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { type BrandBrief, type BrandColor, getBrandFont } from "@repo/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { toast } from "sonner";

type ReadyBrandBrief = BrandBrief & { status: "ready" };

interface BrandKitPillProps {
  projectId: string;
  brandBrief: ReadyBrandBrief | null;
  brandBindingStatus: BrandBindingStatus;
}

function BrandSwatch({ colors }: { colors: BrandColor[] }) {
  const visibleColors = colors.slice(0, 3);

  return (
    <span className="flex h-5 w-5 shrink-0 overflow-hidden rounded-full border border-border/80 bg-muted">
      {visibleColors.length > 0 ? (
        visibleColors.map((color, index) => (
          <span
            key={`${color.hex}-${index}`}
            className="min-w-0 flex-1"
            style={{ backgroundColor: color.hex }}
          />
        ))
      ) : (
        <span className="flex flex-1 items-center justify-center">
          <PaletteIcon className="h-3 w-3 text-muted-foreground" />
        </span>
      )}
    </span>
  );
}

export function BrandKitPill({ projectId, brandBrief, brandBindingStatus }: BrandKitPillProps) {
  const { t } = useTranslation("canvas");
  const [open, setOpen] = useState(false);
  const {
    data: brandKits = [],
    isError: isBrandKitListError,
    isLoading,
    refetch: refetchBrandKits,
  } = useBrandKits();
  const { refetch } = useBrandBrief(projectId);
  const bindBrandKit = useBindBrandKit();
  const unbindBrandKit = useUnbindBrandKit();
  const isMutating = bindBrandKit.isPending || unbindBrandKit.isPending;
  const currentBrandKitId = brandBrief?.brandKitId;
  const currentColors = brandBrief?.visualDirection.primaryColors ?? [];
  const currentFont = brandBrief
    ? getBrandFont(brandBrief.visualDirection.typography.primaryFontId)?.familyName
    : undefined;

  if (brandBindingStatus === "checking" && !brandBrief) return null;

  let triggerIcon = <PlusIcon className="h-3.5 w-3.5 shrink-0" />;
  let triggerLabel = t("brandSetup.projectPicker.use");
  if (brandBrief) {
    triggerIcon = <BrandSwatch colors={currentColors} />;
    triggerLabel = t("brandSetup.projectPicker.active", {
      brandName: brandBrief.identity.name,
    });
  }
  if (brandBindingStatus === "error") {
    triggerIcon = <WarningCircleIcon className="h-4 w-4 shrink-0" />;
    triggerLabel = t("brandSetup.projectPicker.unavailable");
  }

  const handleBind = async (brandKitId: string, brandName: string) => {
    if (brandKitId === currentBrandKitId) {
      setOpen(false);
      return;
    }
    try {
      await bindBrandKit.mutateAsync({ projectId, brandKitId });
      toast.success(t("brandSetup.projectPicker.bound", { brandName }));
      setOpen(false);
    } catch {
      toast.error(t("brandSetup.projectPicker.bindFailed"));
    }
  };

  const handleUnbind = async () => {
    try {
      await unbindBrandKit.mutateAsync({ projectId });
      toast.success(t("brandSetup.projectPicker.unbound"));
      setOpen(false);
    } catch {
      toast.error(t("brandSetup.projectPicker.unbindFailed"));
    }
  };

  let kitListContent = (
    <div className="rounded-md border border-dashed border-border px-3 py-7 text-center">
      <p className="text-xs font-medium text-foreground">{t("brandSetup.projectPicker.empty")}</p>
    </div>
  );
  if (brandKits.length > 0) {
    kitListContent = (
      <div className="space-y-1">
        {brandKits.map((brandKit) => {
          const selected = brandKit.id === currentBrandKitId;
          return (
            <button
              key={brandKit.id}
              type="button"
              disabled={isMutating}
              aria-pressed={selected}
              onClick={() => void handleBind(brandKit.id, brandKit.name)}
              className={cn(
                "flex w-full items-center gap-2 rounded-md px-2 py-2 text-left transition-colors hover:bg-accent/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                selected && "bg-accent text-accent-foreground",
              )}
            >
              <BrandSwatch colors={brandKit.primaryColors} />
              <span className="min-w-0 flex-1 truncate text-xs font-medium">{brandKit.name}</span>
              {selected ? <CheckIcon className="h-3.5 w-3.5 shrink-0" /> : null}
            </button>
          );
        })}
      </div>
    );
  }
  if (isLoading) {
    kitListContent = (
      <div className="flex h-20 items-center justify-center gap-2 text-xs text-muted-foreground">
        <SpinnerGapIcon className="h-3.5 w-3.5 animate-spin" />
        {t("brandSetup.projectPicker.loading")}
      </div>
    );
  }
  if (isBrandKitListError) {
    kitListContent = (
      <div className="m-1 rounded-md border border-destructive/25 bg-destructive/[0.06] p-3">
        <p className="text-xs text-destructive">{t("brandSetup.projectPicker.listError")}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-3 h-8 rounded-full text-xs"
          onClick={() => void refetchBrandKits()}
        >
          {t("brandSetup.projectPicker.retry")}
        </Button>
      </div>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={cn(
            "h-9 max-w-[220px] rounded-full bg-popover/80 px-3 text-xs backdrop-blur-md transition-[border-color,background-color,box-shadow]",
            brandBrief
              ? "border-foreground/20 text-foreground shadow-[inset_0_1px_0_hsl(var(--background)/0.9),0_4px_14px_hsl(var(--background)/0.18)] hover:border-foreground/30 hover:bg-accent/85"
              : "border-border/75 text-muted-foreground hover:bg-accent/85 hover:text-foreground",
            brandBindingStatus === "error" && "border-destructive/40 text-destructive",
          )}
        >
          {triggerIcon}
          <span className="min-w-0 truncate font-medium">{triggerLabel}</span>
          <CaretDownIcon className="h-3 w-3 shrink-0" />
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        sideOffset={8}
        className="z-[320] w-80 rounded-lg border-border/80 p-2 shadow-lg"
      >
        <div className="px-2 py-1.5">
          <p className="text-xs font-semibold text-foreground">
            {t("brandSetup.projectPicker.title")}
          </p>
          <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">
            {brandBrief
              ? t("brandSetup.projectPicker.current", { brandName: brandBrief.identity.name })
              : t("brandSetup.projectPicker.description")}
          </p>
          {currentFont ? (
            <p className="mt-1 truncate text-[11px] text-muted-foreground">{currentFont}</p>
          ) : null}
        </div>

        {brandBindingStatus === "error" ? (
          <div className="m-1 rounded-md border border-destructive/25 bg-destructive/[0.06] p-3">
            <p className="text-xs text-destructive">
              {t("brandSetup.projectPicker.errorDescription")}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3 h-8 rounded-full text-xs"
              onClick={() => void refetch()}
            >
              {t("brandSetup.projectPicker.retry")}
            </Button>
          </div>
        ) : (
          <div className="mt-1 max-h-64 overflow-y-auto pr-1">{kitListContent}</div>
        )}

        <div className="mt-2 space-y-1 border-t border-border/70 pt-2">
          {brandBrief?.brandKitId ? (
            <Button asChild variant="ghost" size="sm" className="h-8 w-full rounded-md text-xs">
              <Link
                to={`${getBrandKitRoute(brandBrief.brandKitId)}?projectId=${encodeURIComponent(projectId)}`}
              >
                {t("brandSetup.projectPicker.edit")}
              </Link>
            </Button>
          ) : null}
          <Button asChild variant="ghost" size="sm" className="h-8 w-full rounded-md text-xs">
            <Link to={`${ROUTES.BRAND_KIT_NEW}?projectId=${encodeURIComponent(projectId)}`}>
              {t("brandSetup.projectPicker.create")}
            </Link>
          </Button>
          <Button asChild variant="ghost" size="sm" className="h-8 w-full rounded-md text-xs">
            <Link to={ROUTES.BRAND_KITS}>{t("brandSetup.projectPicker.manage")}</Link>
          </Button>
          {brandBrief ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 w-full rounded-md text-xs text-destructive hover:text-destructive"
              disabled={isMutating}
              onClick={() => void handleUnbind()}
            >
              {t("brandSetup.projectPicker.stop")}
            </Button>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
