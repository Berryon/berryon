import {
  CaretDownIcon,
  CheckIcon,
  PaletteIcon,
  PencilSimpleIcon,
  PlusIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import type { BrandBrief, BrandColor } from "@repo/shared";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { toast } from "sonner";
import { BrandKitDrawer } from "@/components/canvas/brand-kit-drawer";
import { BerryOrbit } from "@/components/common/berryon-loader";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  useMenuHandoff,
} from "@/components/ui/dropdown-menu";
import {
  useBindBrandKit,
  useBrandBrief,
  useBrandKits,
  useUnbindBrandKit,
} from "@/hooks/use-brand-brief";
import type { BrandBindingStatus } from "@/lib/brand-brief";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";

type ReadyBrandBrief = BrandBrief & { status: "ready" };

interface BrandKitChipProps {
  projectId: string;
  brandBrief: ReadyBrandBrief | null;
  brandBindingStatus: BrandBindingStatus;
}

function BrandSwatch({ colors }: { colors: BrandColor[] }) {
  const visibleColors = colors.slice(0, 3);

  return (
    <span className="flex h-4 w-4 shrink-0 overflow-hidden rounded-full border border-border/80 bg-muted">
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

export function BrandKitChip({ projectId, brandBrief, brandBindingStatus }: BrandKitChipProps) {
  const { t } = useTranslation("canvas");
  const handoff = useMenuHandoff(projectId);
  const [menuOpen, setMenuOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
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

  if (brandBindingStatus === "checking" && !brandBrief) return null;

  let triggerIcon = <PaletteIcon className="h-3.5 w-3.5 shrink-0" />;
  let triggerLabel = t("brandSetup.projectPicker.short");
  if (brandBrief) {
    triggerIcon = <BrandSwatch colors={brandBrief.visualDirection.primaryColors} />;
    triggerLabel = brandBrief.identity.name;
  }
  if (brandBindingStatus === "error") {
    triggerIcon = <WarningCircleIcon className="h-3.5 w-3.5 shrink-0" />;
    triggerLabel = t("brandSetup.projectPicker.unavailable");
  }

  const handleBind = async (brandKitId: string, brandName: string) => {
    if (brandKitId === currentBrandKitId) return;
    try {
      await bindBrandKit.mutateAsync({ projectId, brandKitId });
      toast.success(t("brandSetup.projectPicker.bound", { brandName }));
    } catch {
      toast.error(t("brandSetup.projectPicker.bindFailed"));
    }
  };

  const handleUnbind = async () => {
    try {
      await unbindBrandKit.mutateAsync({ projectId });
      toast.success(t("brandSetup.projectPicker.unbound"));
    } catch {
      toast.error(t("brandSetup.projectPicker.unbindFailed"));
    }
  };

  let kitItems: ReactNode = (
    <DropdownMenuItem disabled>{t("brandSetup.projectPicker.empty")}</DropdownMenuItem>
  );
  if (brandKits.length > 0) {
    kitItems = brandKits.map((brandKit) => {
      const selected = brandKit.id === currentBrandKitId;
      return (
        <DropdownMenuItem
          key={brandKit.id}
          disabled={isMutating}
          onSelect={() => void handleBind(brandKit.id, brandKit.name)}
          className={cn(selected && "bg-accent text-accent-foreground")}
        >
          <BrandSwatch colors={brandKit.primaryColors} />
          <span className="min-w-0 flex-1 truncate">{brandKit.name}</span>
          {selected ? <CheckIcon className="h-3.5 w-3.5" /> : null}
        </DropdownMenuItem>
      );
    });
  }
  if (isLoading) {
    kitItems = (
      <DropdownMenuItem disabled>
        <BerryOrbit />
        {t("brandSetup.projectPicker.loading")}
      </DropdownMenuItem>
    );
  }
  if (isBrandKitListError) {
    kitItems = (
      <DropdownMenuItem onSelect={() => void refetchBrandKits()}>
        <WarningCircleIcon />
        {t("brandSetup.projectPicker.retry")}
      </DropdownMenuItem>
    );
  }

  let chipStateClass = "text-muted-foreground hover:bg-accent/85 hover:text-foreground";
  if (brandBrief) chipStateClass = "text-foreground hover:bg-accent/85";
  if (brandBindingStatus === "error") chipStateClass = "text-destructive hover:bg-destructive/10";

  return (
    <>
      <DropdownMenu
        open={menuOpen}
        onOpenChange={(open) => {
          handoff.onOpenChange(open);
          setMenuOpen(open);
        }}
      >
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            disabled={isMutating}
            aria-label={t("brandSetup.projectPicker.menu")}
            title={triggerLabel}
            className={cn(
              "inline-flex h-8 max-w-[180px] min-w-0 shrink items-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50",
              chipStateClass,
            )}
          >
            {triggerIcon}
            <span className="min-w-0 truncate">{triggerLabel}</span>
            <CaretDownIcon className="h-3 w-3 shrink-0" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          onCloseAutoFocus={handoff.onCloseAutoFocus}
          side="top"
          align="start"
          sideOffset={8}
          className="z-320 max-h-[min(420px,var(--radix-dropdown-menu-content-available-height))] w-72 overflow-y-auto"
        >
          <DropdownMenuLabel className="px-3 py-2">
            <span className="block text-xs font-semibold">
              {t("brandSetup.projectPicker.title")}
            </span>
            <span className="mt-0.5 block text-[11px] font-normal leading-4 text-muted-foreground">
              {brandBrief
                ? t("brandSetup.projectPicker.current", {
                    brandName: brandBrief.identity.name,
                  })
                : t("brandSetup.projectPicker.description")}
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />

          {brandBindingStatus === "error" ? (
            <>
              <DropdownMenuItem onSelect={() => void refetch()}>
                <WarningCircleIcon />
                {t("brandSetup.projectPicker.retry")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          ) : null}

          {kitItems}
          <DropdownMenuSeparator />

          {brandBrief?.brandKitId ? (
            <DropdownMenuItem onSelect={handoff.onSelect(() => setDrawerOpen(true))}>
              <PencilSimpleIcon />
              {t("brandSetup.projectPicker.edit")}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem asChild>
            <Link to={`${ROUTES.BRAND_KIT_NEW}?projectId=${encodeURIComponent(projectId)}`}>
              <PlusIcon />
              {t("brandSetup.projectPicker.create")}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to={ROUTES.BRAND_KITS}>
              <PaletteIcon />
              {t("brandSetup.projectPicker.manage")}
            </Link>
          </DropdownMenuItem>
          {brandBrief ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={isMutating}
                className="text-destructive focus:text-destructive"
                onSelect={() => void handleUnbind()}
              >
                <WarningCircleIcon />
                {t("brandSetup.projectPicker.stop")}
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      {brandBrief?.brandKitId ? (
        <BrandKitDrawer brief={brandBrief} open={drawerOpen} onOpenChange={setDrawerOpen} />
      ) : null}
    </>
  );
}
