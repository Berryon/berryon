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
        className="max-h-[calc(100vh-2rem)] gap-0 overflow-y-auto border-border bg-background p-0 shadow-[0_32px_96px_hsl(var(--background)/0.72)] sm:max-w-2xl sm:rounded-[28px]"
      >
        <div className="relative h-44 overflow-hidden border-border/70 border-b bg-muted">
          <div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,hsl(var(--foreground)/0.09)_1px,transparent_1px)] opacity-60 [background-size:28px_28px]"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-x-12 -top-44 h-80 rounded-full bg-[conic-gradient(from_210deg_at_50%_50%,hsl(var(--foreground)/0.16),transparent_24%,hsl(var(--muted-foreground)/0.14),transparent_58%,hsl(var(--foreground)/0.12))] blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_110%,hsl(var(--foreground)/0.15),transparent_48%)]"
            aria-hidden="true"
          />
          <div className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
            <div className="relative flex h-24 w-44 items-center justify-center">
              <div className="absolute left-4 flex h-20 w-20 -rotate-6 items-center justify-center rounded-[24px] border border-border/80 bg-background/70 shadow-xl backdrop-blur-md">
                <ArrowsClockwiseIcon className="h-9 w-9 text-foreground" weight="thin" />
              </div>
              <div className="absolute right-4 flex h-20 w-20 rotate-6 items-center justify-center rounded-full border border-border/80 bg-card/75 shadow-xl backdrop-blur-md">
                <SparkleIcon className="h-9 w-9 text-foreground" weight="thin" />
              </div>
            </div>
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

        <div className="relative px-6 pb-6 pt-7 sm:px-9 sm:pb-9 sm:pt-8">
          <div className="mb-3 font-mono text-[11px] text-muted-foreground uppercase tracking-[0.18em]">
            {t("releaseCampaign.eyebrow")}
          </div>
          <DialogTitle className="max-w-xl text-balance font-semibold text-3xl leading-[1.08] tracking-[-0.035em] sm:text-4xl">
            {t("releaseCampaign.title")}
          </DialogTitle>
          <DialogDescription className="mt-3 max-w-lg text-pretty text-base leading-6">
            {t("releaseCampaign.description")}
          </DialogDescription>

          <div className="my-7 grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-border bg-card p-4 shadow-[inset_0_1px_0_hsl(var(--foreground)/0.04)]">
              <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-xl bg-muted text-foreground">
                <ArrowsClockwiseIcon className="h-4 w-4" aria-hidden="true" />
              </div>
              <h3 className="font-medium text-foreground text-sm">
                {t("releaseCampaign.features.remix.title")}
              </h3>
              <p className="mt-1.5 text-muted-foreground text-sm leading-5">
                {t("releaseCampaign.features.remix.description")}
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-card p-4 shadow-[inset_0_1px_0_hsl(var(--foreground)/0.04)]">
              <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-xl bg-muted text-foreground">
                <SparkleIcon className="h-4 w-4" aria-hidden="true" />
              </div>
              <h3 className="font-medium text-foreground text-sm">
                {t("releaseCampaign.features.midjourney.title")}
              </h3>
              <p className="mt-1.5 text-muted-foreground text-sm leading-5">
                {t("releaseCampaign.features.midjourney.description")}
              </p>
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
