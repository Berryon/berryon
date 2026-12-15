import { XIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { env } from "@/env";
import { useSession } from "@/lib/auth-client";
import { loadCdnImage } from "@/lib/cdn-image";
import {
  ACTIVE_RELEASE_CAMPAIGN,
  getReleaseCampaignStorage,
  isDialogCampaignActive,
  isReleaseCampaignContentReady,
  markReleaseCampaignSeen,
  OPEN_RELEASE_CAMPAIGN_EVENT,
  RELEASE_CAMPAIGN_PRESENT_DELAY_MS,
  shouldDismissReleaseCampaignAfterStorageChange,
  shouldShowReleaseCampaign,
} from "@/lib/release-campaign";
import { ReleaseCampaignCarousel } from "./release-campaign-carousel";

const RELEASE_STEPS = ["rounds", "text", "price"] as const;

export function ReleaseCampaignDialog({
  blocked = false,
  selfHostMode = env.VITE_SELF_HOST_MODE,
}: {
  blocked?: boolean;
  selfHostMode?: boolean;
}) {
  if (selfHostMode) return null;
  return <ReleaseCampaignDialogInner blocked={blocked} />;
}

function ReleaseCampaignDialogInner({ blocked = false }: { blocked?: boolean }) {
  const { data: session, isPending } = useSession();
  const { t } = useTranslation("app");
  const [isEligible, setIsEligible] = useState(() => {
    if (typeof window === "undefined") return false;
    // An expired launch never pops up on its own; the bar can still open it while it runs.
    if (!isDialogCampaignActive()) return false;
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
    const open = () => {
      if (blocked) return;
      setIsEligible(true);
      setIsOpen(true);
    };
    window.addEventListener(OPEN_RELEASE_CAMPAIGN_EVENT, open);
    return () => window.removeEventListener(OPEN_RELEASE_CAMPAIGN_EVENT, open);
  }, [blocked]);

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
    if (blocked || isPending || !session || !isEligible || isOpen) return;

    let firstFrame = 0;
    let secondFrame = 0;
    let revealTimer = 0;
    let revealScheduled = false;
    let heroReady = false;
    const releaseImages = [
      ACTIVE_RELEASE_CAMPAIGN.beforeSrc,
      ACTIVE_RELEASE_CAMPAIGN.afterSrc,
      ACTIVE_RELEASE_CAMPAIGN.modelSrc,
    ].map((src) => loadCdnImage(src));
    const pendingImages = new Set(releaseImages);
    const imageReadyHandlers = new Map<HTMLImageElement, () => void>();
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

    const markImageReady = (image: HTMLImageElement) => {
      if (!pendingImages.delete(image)) return;
      if (pendingImages.size === 0) {
        heroReady = true;
        scheduleReveal();
      }
    };
    for (const image of releaseImages) {
      const handleReady = () => markImageReady(image);
      imageReadyHandlers.set(image, handleReady);
      image.addEventListener("load", handleReady, { once: true });
      image.addEventListener("error", handleReady, { once: true });
      if (image.complete) handleReady();
    }

    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("load", scheduleReveal);
    scheduleReveal();

    return () => {
      observer.disconnect();
      window.removeEventListener("load", scheduleReveal);
      for (const image of releaseImages) {
        const handleReady = imageReadyHandlers.get(image);
        if (!handleReady) continue;
        image.removeEventListener("load", handleReady);
        image.removeEventListener("error", handleReady);
      }
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
      window.clearTimeout(revealTimer);
    };
  }, [blocked, isEligible, isOpen, isPending, session]);

  if (blocked || isPending || !session || !isEligible || !isOpen) return null;

  return (
    <Dialog open={isOpen} onOpenChange={(nextOpen) => !nextOpen && dismiss()}>
      <DialogContent
        hideCloseButton
        style={{ zIndex: 600 }}
        className="max-h-[calc(100vh-2rem)] gap-0 overflow-y-auto border-border bg-background p-0 shadow-[0_32px_96px_hsl(var(--background)/0.72)] sm:max-w-4xl sm:rounded-[28px]"
      >
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute right-4 top-4 z-10 rounded-full border border-border bg-background/90 text-muted-foreground shadow-xs backdrop-blur-md hover:bg-accent hover:text-foreground"
          onClick={dismiss}
          aria-label={t("releaseCampaign.dismiss")}
        >
          <XIcon className="h-4 w-4" aria-hidden="true" />
        </Button>

        <ReleaseCampaignCarousel
          label={t("releaseCampaign.carousel.label")}
          previousLabel={t("releaseCampaign.carousel.previous")}
          nextLabel={t("releaseCampaign.carousel.next")}
          goToSlideLabel={(slideNumber) =>
            t("releaseCampaign.carousel.goToSlide", { number: slideNumber })
          }
          entryLabel={t("releaseCampaign.entryGuide.title")}
          beforeLabel={t("releaseCampaign.beforeLabel")}
          afterLabel={t("releaseCampaign.afterLabel")}
          modelLabel={t("releaseCampaign.modelLabel")}
          modelName={t("releaseCampaign.bar")}
          entryImageAlt={t("releaseCampaign.entryGuide.imageAlt")}
        />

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

          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <Button asChild>
              <a href={ACTIVE_RELEASE_CAMPAIGN.href} onClick={dismiss}>
                {t("releaseCampaign.try")}
              </a>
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
