import {
  ArrowRightIcon,
  DotsThreeIcon,
  PaletteIcon,
  PencilSimpleIcon,
  PlusCircleIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { type BrandKitSummary, getBrandFont } from "@repo/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { Skeleton } from "@/components/common/berryon-loader";
import { AppContentShell } from "@/components/layout/app-content-shell";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { env } from "@/env";
import { useBrandKits, useDeleteBrandKit } from "@/hooks/use-brand-brief";
import { formatDate } from "@/i18n/format";
import { withOccurrenceKeys } from "@/lib/list-keys";
import { getBrandKitRoute, ROUTES } from "@/lib/routes";
import { BRAND_KIT_EXAMPLE_ID, brandKitExampleAsset } from "./model";

const EXAMPLE_COLORS = ["#171719", "#EEEAE1", "#2146C7", "#761532", "#D66A59"];

function ExampleBrandKitCard() {
  const { t } = useTranslation("brandKits");

  return (
    <Link
      to={`${ROUTES.BRAND_KIT_NEW}?template=${BRAND_KIT_EXAMPLE_ID}`}
      className="group overflow-hidden rounded-lg border border-border bg-card/70 shadow-xs transition-colors hover:border-border/90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
      aria-label={t("example.open")}
    >
      <div className="relative aspect-2/1 overflow-hidden bg-muted">
        <img
          src={brandKitExampleAsset("brand-world-hero.webp")}
          alt=""
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.015]"
        />
        <span className="absolute left-3 top-3 rounded-full border border-border bg-background/90 px-2.5 py-1 text-[10px] font-semibold text-foreground shadow-xs backdrop-blur-md">
          {t("example.badge")}
        </span>
      </div>

      <div className="p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-foreground">ORBITA BOOKS</h2>
          <ArrowRightIcon
            className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </div>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">{t("example.description")}</p>
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-border/70 pt-3">
          <span className="text-[11px] text-muted-foreground">Noto Sans SC</span>
          <span className="flex -space-x-1" aria-hidden="true">
            {EXAMPLE_COLORS.map((color) => (
              <span
                key={color}
                className="h-4 w-4 rounded-full border border-background"
                style={{ backgroundColor: color }}
              />
            ))}
          </span>
        </div>
      </div>
    </Link>
  );
}

function BrandKitCard({
  brandKit,
  onDelete,
}: {
  brandKit: BrandKitSummary;
  onDelete: (brandKit: BrandKitSummary) => void;
}) {
  const { t, i18n } = useTranslation("brandKits");
  const navigate = useNavigate();
  const fontName = getBrandFont(brandKit.primaryFontId)?.familyName;
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const detailRoute = getBrandKitRoute(brandKit.id);
  const colors = brandKit.primaryColors.slice(0, 4);

  return (
    <article className="group overflow-hidden rounded-lg border border-border bg-card/70 shadow-xs transition-colors hover:border-border/90">
      <button
        type="button"
        className="block w-full text-left focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        onClick={() => navigate(detailRoute)}
      >
        <div className="flex h-28 bg-muted/70" aria-hidden="true">
          {colors.length > 0 ? (
            withOccurrenceKeys(colors, (color) => color.hex).map(({ item: color, key }) => (
              <span
                key={key}
                className="min-w-0 flex-1 transition-[flex-grow] duration-200 group-hover:flex-[1.08]"
                style={{ backgroundColor: color.hex }}
              />
            ))
          ) : (
            <span className="flex flex-1 items-center justify-center">
              <PaletteIcon className="h-8 w-8 text-muted-foreground" />
            </span>
          )}
        </div>
      </button>

      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <button
            type="button"
            className="min-w-0 flex-1 text-left focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => navigate(detailRoute)}
          >
            <h2 className="truncate text-sm font-semibold text-foreground">{brandKit.name}</h2>
            <p className="mt-1 truncate text-xs text-muted-foreground">
              {fontName ?? t("card.noFont")}
            </p>
          </button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0 rounded-lg"
                aria-label={t("card.menu", { name: brandKit.name })}
              >
                <DotsThreeIcon className="h-4 w-4" weight="bold" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => navigate(detailRoute)}>
                <PencilSimpleIcon className="h-4 w-4" />
                {t("card.edit")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onDelete(brandKit)} className="text-destructive">
                <TrashIcon className="h-4 w-4" />
                {t("card.delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 border-t border-border/70 pt-3 text-[11px] text-muted-foreground">
          <span>{t("card.projectCount", { count: brandKit.projectCount })}</span>
          <span>{t("card.updated", { date: formatDate(brandKit.updatedAt, language) })}</span>
        </div>
      </div>
    </article>
  );
}

export function BrandKitsPage() {
  const { t } = useTranslation("brandKits");
  const { data: brandKits = [], isLoading, isError, refetch } = useBrandKits();
  const deleteBrandKit = useDeleteBrandKit();
  const [pendingDelete, setPendingDelete] = useState<BrandKitSummary | null>(null);

  const handleDelete = async () => {
    if (!pendingDelete) return;
    try {
      await deleteBrandKit.mutateAsync({ brandKitId: pendingDelete.id });
      setPendingDelete(null);
    } catch {
      // Keep the dialog open so the user can retry.
    }
  };

  return (
    <AppContentShell maxWidth="wide">
      <header className="flex flex-wrap items-end justify-between gap-5 border-b border-border/70 pb-6">
        <div className="max-w-2xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            {t("page.eyebrow")}
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground">
            {t("page.title")}
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{t("page.description")}</p>
        </div>
        <Button asChild className="h-9 rounded-full px-4">
          <Link to={ROUTES.BRAND_KIT_NEW}>
            <PlusCircleIcon className="h-4 w-4" />
            {t("page.create")}
          </Link>
        </Button>
      </header>

      <main className="py-6">
        {isLoading ? (
          <section
            aria-busy="true"
            aria-label={t("page.loading")}
            className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4"
          >
            {["first", "second", "third"].map((id) => (
              <div key={id} className="overflow-hidden rounded-lg border border-border">
                <Skeleton className="h-28" />
                <div className="space-y-2 p-4">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              </div>
            ))}
          </section>
        ) : isError ? (
          <div className="flex min-h-80 flex-col items-center justify-center text-center">
            <p className="text-sm font-medium text-foreground">{t("page.loadError")}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-4 rounded-full"
              onClick={() => void refetch()}
            >
              {t("page.retry")}
            </Button>
          </div>
        ) : brandKits.length > 0 ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
            {brandKits.map((brandKit) => (
              <BrandKitCard key={brandKit.id} brandKit={brandKit} onDelete={setPendingDelete} />
            ))}
          </div>
        ) : (
          <div className="mx-auto max-w-4xl">
            <div className="mb-4 max-w-xl">
              <p className="text-sm font-medium text-foreground">{t("example.heading")}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {t("example.subheading")}
              </p>
            </div>
            <div className="grid gap-4 md:grid-cols-[minmax(0,1.35fr)_minmax(240px,0.65fr)]">
              <ExampleBrandKitCard />
              <div className="flex min-h-72 flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card/40 px-6 py-10 text-center">
                <span className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-muted/60">
                  <PaletteIcon className="h-5 w-5 text-muted-foreground" />
                </span>
                <p className="mt-4 text-sm font-medium text-foreground">{t("page.emptyTitle")}</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  {t(env.VITE_DESKTOP_MODE ? "page.emptyFormDescription" : "page.emptyDescription")}
                </p>
                <Button asChild size="sm" className="mt-4 h-9 rounded-full px-4">
                  <Link to={ROUTES.BRAND_KIT_NEW}>
                    <PlusCircleIcon className="h-4 w-4" />
                    {t("page.create")}
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        )}
      </main>

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("delete.title", { name: pendingDelete?.name ?? "" })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("delete.description", { count: pendingDelete?.projectCount ?? 0 })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("delete.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteBrandKit.isPending}
              onClick={(event) => {
                event.preventDefault();
                void handleDelete();
              }}
            >
              {t("delete.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppContentShell>
  );
}
