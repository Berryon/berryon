import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useSession } from "@/lib/auth-client";
import {
  ACTIVE_RELEASE_CAMPAIGN,
  getReleaseCampaignStorage,
  markReleaseCampaignSeen,
  shouldDismissReleaseCampaignAfterStorageChange,
  shouldShowReleaseCampaign,
} from "@/lib/release-campaign";
import { ArrowRightIcon, ArrowsClockwiseIcon, SparkleIcon, XIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

export function ReleaseCampaignDialog() {
  const { data: session, isPending } = useSession();
  const { t } = useTranslation("app");
  const [isOpen, setIsOpen] = useState(() => {
    if (typeof window === "undefined") return false;
    const storage = getReleaseCampaignStorage(window);
    if (!storage) return true;
    return shouldShowReleaseCampaign(storage, ACTIVE_RELEASE_CAMPAIGN.id);
  });

  const dismiss = useCallback(() => {
    if (typeof window !== "undefined") {
      const storage = getReleaseCampaignStorage(window);
      if (storage) {
        markReleaseCampaignSeen(storage, ACTIVE_RELEASE_CAMPAIGN.id);
      }
    }
    setIsOpen(false);
  }, []);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      const storage = getReleaseCampaignStorage(window);
      if (
        storage &&
        shouldDismissReleaseCampaignAfterStorageChange(
          event.key,
          storage,
          ACTIVE_RELEASE_CAMPAIGN.id,
        )
      ) {
        setIsOpen(false);
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  if (isPending || !session || !isOpen) return null;

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) dismiss();
      }}
    >
      <DialogContent
        hideCloseButton
        style={{ zIndex: 600 }}
        className="max-h-[calc(100vh-2rem)] gap-0 overflow-y-auto border-border bg-background p-0 shadow-[0_32px_96px_hsl(var(--background)/0.72)] sm:max-w-3xl sm:rounded-[28px]"
      >
        <div className="grid h-52 grid-cols-[1.45fr_0.8fr] gap-px overflow-hidden border-border/70 border-b bg-border sm:h-64">
          <figure className="group relative min-h-0 min-w-0 overflow-hidden bg-muted">
            <CdnImage
              src={ACTIVE_RELEASE_CAMPAIGN.artwork.midjourneyV82}
              alt={t("releaseCampaign.artwork.midjourneyV82Alt")}
              className="h-full min-h-0 w-full object-cover object-[center_68%] transition-transform duration-700 ease-out group-hover:scale-[1.025]"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-background/90 via-background/35 to-transparent px-4 pb-3 pt-10">
              <figcaption className="font-mono text-[10px] text-foreground uppercase tracking-[0.14em]">
                {t("releaseCampaign.artwork.midjourneyV82Caption")}
              </figcaption>
            </div>
          </figure>
          <div className="grid h-full min-h-0 min-w-0 grid-rows-2 gap-px bg-border">
            <figure className="group relative min-h-0 overflow-hidden bg-muted">
              <CdnImage
                src={ACTIVE_RELEASE_CAMPAIGN.artwork.midjourneyV81}
                alt={t("releaseCampaign.artwork.midjourneyV81Alt")}
                className="h-full min-h-0 w-full object-cover object-[center_58%] transition-transform duration-700 ease-out group-hover:scale-[1.035]"
              />
              <figcaption className="absolute bottom-2 left-2 rounded-md bg-background/80 px-2 py-1 font-mono text-[9px] text-foreground uppercase tracking-[0.12em] backdrop-blur-md">
                {t("releaseCampaign.artwork.midjourneyV81Caption")}
              </figcaption>
            </figure>
            <figure className="group relative min-h-0 overflow-hidden bg-muted">
              <CdnImage
                src={ACTIVE_RELEASE_CAMPAIGN.artwork.midjourneyV7}
                alt={t("releaseCampaign.artwork.midjourneyV7Alt")}
                className="h-full min-h-0 w-full object-cover object-[center_58%] transition-transform duration-700 ease-out group-hover:scale-[1.035]"
              />
              <figcaption className="absolute bottom-2 left-2 rounded-md bg-background/80 px-2 py-1 font-mono text-[9px] text-foreground uppercase tracking-[0.12em] backdrop-blur-md">
                {t("releaseCampaign.artwork.midjourneyV7Caption")}
              </figcaption>
            </figure>
          </div>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute right-4 top-4 z-10 rounded-full bg-background/70 text-muted-foreground shadow-sm backdrop-blur-md hover:bg-background hover:text-foreground"
          onClick={dismiss}
          aria-label={t("releaseCampaign.dismiss")}
        >
          <XIcon className="h-4 w-4" aria-hidden="true" />
        </Button>

        <div className="relative px-6 pb-6 pt-6 sm:px-9 sm:pb-8 sm:pt-7">
          <div className="mb-3 font-mono text-[11px] text-muted-foreground uppercase tracking-[0.18em]">
            {t("releaseCampaign.eyebrow")}
          </div>
          <DialogTitle className="max-w-2xl text-balance font-semibold text-3xl leading-[1.08] tracking-[-0.035em]">
            {t("releaseCampaign.title")}
          </DialogTitle>
          <DialogDescription className="mt-3 max-w-lg text-pretty text-base leading-6">
            {t("releaseCampaign.description")}
          </DialogDescription>

          <div className="my-6 grid gap-3 sm:grid-cols-2">
            <div className="flex gap-3 rounded-2xl border border-border bg-card p-4 shadow-[inset_0_1px_0_hsl(var(--foreground)/0.04)]">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground">
                <ArrowsClockwiseIcon className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-medium text-foreground text-sm">
                  {t("releaseCampaign.features.remix.title")}
                </h3>
                <p className="mt-1 text-muted-foreground text-sm leading-5">
                  {t("releaseCampaign.features.remix.description")}
                </p>
              </div>
            </div>
            <div className="flex gap-3 rounded-2xl border border-border bg-card p-4 shadow-[inset_0_1px_0_hsl(var(--foreground)/0.04)]">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground">
                <SparkleIcon className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-medium text-foreground text-sm">
                  {t("releaseCampaign.features.midjourney.title")}
                </h3>
                <p className="mt-1 text-muted-foreground text-sm leading-5">
                  {t("releaseCampaign.features.midjourney.description")}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Button className="sm:min-w-32" onClick={dismiss}>
              {t("releaseCampaign.gotIt")}
            </Button>
            <Button asChild variant="secondary" className="sm:min-w-44">
              <a
                href={ACTIVE_RELEASE_CAMPAIGN.guideHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={dismiss}
              >
                {t("releaseCampaign.viewGuide")}
                <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
              </a>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
