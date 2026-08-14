import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useSession } from "@/lib/auth-client";
import {
  ACTIVE_RELEASE_CAMPAIGN,
  RELEASE_CAMPAIGN_PRESENT_DELAY_MS,
  getReleaseCampaignStorage,
  isReleaseCampaignContentReady,
  markReleaseCampaignSeen,
  shouldDismissReleaseCampaignAfterStorageChange,
  shouldShowReleaseCampaign,
} from "@/lib/release-campaign";
import { ArrowRightIcon, GiftIcon, XIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

const RELEASE_STEPS = ["discover", "edit", "free"] as const;

export function ReleaseCampaignDialog() {
  const { data: session, isPending } = useSession();
  const { t } = useTranslation("app");
  const [isEligible, setIsEligible] = useState(() => {
    if (typeof window === "undefined") return false;
    const storage = getReleaseCampaignStorage(window);
    if (!storage) return true;
    return shouldShowReleaseCampaign(storage, ACTIVE_RELEASE_CAMPAIGN.id);
  });
  const [isOpen, setIsOpen] = useState(false);

  const dismiss = useCallback(() => {
    if (typeof window !== "undefined") {
      const storage = getReleaseCampaignStorage(window);
      if (storage) markReleaseCampaignSeen(storage, ACTIVE_RELEASE_CAMPAIGN.id);
    }
    setIsOpen(false);
    setIsEligible(false);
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
        setIsEligible(false);
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  useEffect(() => {
    if (isPending || !session || !isEligible || isOpen) return;

    let firstFrame = 0;
    let secondFrame = 0;
    let revealTimer = 0;
    let revealScheduled = false;
    let heroReady = false;
    const hero = new Image();
    const observer = new MutationObserver(scheduleReveal);

    function scheduleReveal() {
      if (revealScheduled || !heroReady || !isReleaseCampaignContentReady(document)) return;

      revealScheduled = true;
      observer.disconnect();
      window.removeEventListener("load", scheduleReveal);
      firstFrame = window.requestAnimationFrame(() => {
        secondFrame = window.requestAnimationFrame(() => {
          revealTimer = window.setTimeout(() => {
            const storage = getReleaseCampaignStorage(window);
            if (!storage || shouldShowReleaseCampaign(storage, ACTIVE_RELEASE_CAMPAIGN.id)) {
              setIsOpen(true);
            }
          }, RELEASE_CAMPAIGN_PRESENT_DELAY_MS);
        });
      });
    }

    const markHeroReady = () => {
      heroReady = true;
      scheduleReveal();
    };
    hero.addEventListener("load", markHeroReady, { once: true });
    hero.addEventListener("error", markHeroReady, { once: true });
    hero.src = ACTIVE_RELEASE_CAMPAIGN.heroSrc;
    if (hero.complete) markHeroReady();

    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("load", scheduleReveal);
    scheduleReveal();

    return () => {
      observer.disconnect();
      window.removeEventListener("load", scheduleReveal);
      hero.removeEventListener("load", markHeroReady);
      hero.removeEventListener("error", markHeroReady);
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
      window.clearTimeout(revealTimer);
    };
  }, [isEligible, isOpen, isPending, session]);

  if (isPending || !session || !isEligible || !isOpen) return null;

  return (
    <Dialog open={isOpen} onOpenChange={(nextOpen) => !nextOpen && dismiss()}>
      <DialogContent
        hideCloseButton
        style={{ zIndex: 600 }}
        className="max-h-[calc(100vh-2rem)] gap-0 overflow-y-auto border-border bg-background p-0 shadow-[0_32px_96px_hsl(var(--background)/0.72)] sm:max-w-3xl sm:rounded-[28px]"
      >
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute right-4 top-4 z-10 rounded-full border border-border bg-background/90 text-muted-foreground shadow-sm backdrop-blur-md hover:bg-accent hover:text-foreground"
          onClick={dismiss}
          aria-label={t("releaseCampaign.dismiss")}
        >
          <XIcon className="h-4 w-4" aria-hidden="true" />
        </Button>

        <div className="relative aspect-[2/1] overflow-hidden bg-muted">
          <img
            src={ACTIVE_RELEASE_CAMPAIGN.heroSrc}
            alt=""
            className="h-full w-full object-cover"
          />
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-background to-transparent"
            aria-hidden="true"
          />
        </div>

        <div className="px-6 pb-6 pt-5 sm:px-9 sm:pb-8 sm:pt-6">
          <div className="mb-3 font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
            {t("releaseCampaign.eyebrow")}
          </div>
          <DialogTitle className="max-w-2xl text-balance text-3xl font-semibold leading-[1.08] tracking-[-0.035em]">
            {t("releaseCampaign.title")}
          </DialogTitle>
          <DialogDescription className="mt-3 max-w-2xl text-pretty text-base leading-6">
            {t("releaseCampaign.description")}
          </DialogDescription>

          <ol className="my-5 grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-3">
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

          <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-border/70 bg-muted/40 px-3.5 py-3 text-sm text-muted-foreground">
            <GiftIcon className="mt-0.5 h-4 w-4 shrink-0 text-foreground" aria-hidden="true" />
            <p className="leading-5">{t("releaseCampaign.billingNote")}</p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Button asChild className="sm:min-w-44">
              <Link to={ACTIVE_RELEASE_CAMPAIGN.ctaHref} onClick={dismiss}>
                {t("releaseCampaign.cta")}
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
