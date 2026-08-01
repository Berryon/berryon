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
import { ArrowRightIcon, ChatCircleDotsIcon, PaletteIcon, XIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

const RELEASE_STEPS = ["create", "bind", "brief"] as const;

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
      if (storage) markReleaseCampaignSeen(storage, ACTIVE_RELEASE_CAMPAIGN.id);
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
    <Dialog open={isOpen} onOpenChange={(nextOpen) => !nextOpen && dismiss()}>
      <DialogContent
        hideCloseButton
        style={{ zIndex: 600 }}
        className="max-h-[calc(100vh-2rem)] gap-0 overflow-y-auto border-border bg-background p-0 shadow-[0_32px_96px_hsl(var(--background)/0.72)] sm:max-w-2xl sm:rounded-[28px]"
      >
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute right-4 top-4 z-10 rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
          onClick={dismiss}
          aria-label={t("releaseCampaign.dismiss")}
        >
          <XIcon className="h-4 w-4" aria-hidden="true" />
        </Button>

        <div className="px-6 pb-6 pt-7 sm:px-9 sm:pb-8 sm:pt-9">
          <div className="mb-3 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
            {t("releaseCampaign.eyebrow")}
          </div>
          <DialogTitle className="max-w-xl text-balance text-3xl font-semibold leading-[1.08] tracking-[-0.035em]">
            {t("releaseCampaign.title")}
          </DialogTitle>
          <DialogDescription className="mt-3 max-w-xl text-pretty text-base leading-6">
            {t("releaseCampaign.description")}
          </DialogDescription>

          <ol className="my-6 grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-3">
            {RELEASE_STEPS.map((step, index) => (
              <li key={step} className="bg-card p-4">
                <span className="font-mono text-[10px] text-muted-foreground">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <h3 className="mt-2 text-sm font-medium text-foreground">
                  {t(`releaseCampaign.steps.${step}.title`)}
                </h3>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  {t(`releaseCampaign.steps.${step}.description`)}
                </p>
              </li>
            ))}
          </ol>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex gap-3 rounded-2xl border border-border bg-card p-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground">
                <PaletteIcon className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-sm font-medium text-foreground">
                  {t("releaseCampaign.features.brandKits.title")}
                </h3>
                <p className="mt-1 text-sm leading-5 text-muted-foreground">
                  {t("releaseCampaign.features.brandKits.description")}
                </p>
              </div>
            </div>
            <div className="flex gap-3 rounded-2xl border border-border bg-card p-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground">
                <ChatCircleDotsIcon className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-sm font-medium text-foreground">
                  {t("releaseCampaign.features.agentChat.title")}
                </h3>
                <p className="mt-1 text-sm leading-5 text-muted-foreground">
                  {t("releaseCampaign.features.agentChat.description")}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Button asChild className="sm:min-w-44">
              <Link to={ACTIVE_RELEASE_CAMPAIGN.ctaHref} onClick={dismiss}>
                {t("releaseCampaign.openBrandKits")}
                <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button variant="secondary" className="sm:min-w-32" onClick={dismiss}>
              {t("releaseCampaign.gotIt")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
