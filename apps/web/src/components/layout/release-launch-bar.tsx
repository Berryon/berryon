import { ArrowRight } from "@phosphor-icons/react";
import { type ComponentType, useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router";
import { RELEASE_BAR_SLIDE_MS } from "@/components/layout/release-bar-rotation";
import { env } from "@/env";
import { useReleaseBarRotation } from "@/hooks/use-release-bar-rotation";
import { useActiveReleaseCampaigns } from "@/hooks/use-release-campaign-launch";
import { getDocumentLanguage, getLocalizedPublicPath } from "@/lib/public-locale";
import { OPEN_RELEASE_CAMPAIGN_EVENT, type ReleaseCampaign } from "@/lib/release-campaign";
import { captureException } from "@/lib/sentry";
import { cn } from "@/lib/utils";
import { releaseCampaignLaunchCopy } from "../../../marketing/data/locales/release-campaign";
import type { MarketingLocale } from "../../../marketing/lib/i18n";

type ModelIconComponent = ComponentType<{ size?: number | string; className?: string }>;
type CampaignIconState = { Icon: ModelIconComponent } | null;

/** Moving focus between two controls inside the bar must not count as leaving it. */
function focusStaysInside(container: Element, next: EventTarget | null): boolean {
  if (typeof Node === "undefined" || !(next instanceof Node)) return false;
  return container.contains(next);
}

/** The bar swaps vertically: the current slide rises from below while the old one is pushed up. */
function slidePosition(slideIndex: number, index: number, previousIndex: number | null) {
  if (slideIndex === index) return "current";
  if (slideIndex === previousIndex) return "leaving";
  return "waiting";
}

/** Loads the provider icon only when a slide needs it, so a missing icon cannot blank the bar. */
function CampaignIcon({ modelId }: { modelId: string }) {
  const [icon, setIcon] = useState<CampaignIconState>(null);

  useEffect(() => {
    let cancelled = false;
    import("@/lib/model-icons")
      .then(({ getModelIcon }) => {
        if (!cancelled) setIcon({ Icon: getModelIcon(modelId).Mono });
      })
      .catch((error) => {
        captureException(error, { tags: { component: "ReleaseLaunchBar" } });
      });
    return () => {
      cancelled = true;
    };
  }, [modelId]);

  if (!icon) return <span className="block h-[18px] w-[18px]" />;
  const { Icon } = icon;
  return <Icon size={18} />;
}
export function ReleaseLaunchBarView({
  campaigns,
  locale,
  fixed = false,
  onOpenDialog,
  allowDialog = false,
}: {
  campaigns: ReleaseCampaign[];
  locale: MarketingLocale;
  fixed?: boolean;
  onOpenDialog: () => void;
  allowDialog?: boolean;
}) {
  const [paused, setPaused] = useState(false);
  const { index, select } = useReleaseBarRotation({ count: campaigns.length, paused });
  const [previousIndex, setPreviousIndex] = useState<number | null>(null);
  const [lastIndex, setLastIndex] = useState(index);

  // Derive the outgoing slide during render, so it starts from the on-screen position instead of
  // jumping to the hidden slot first.
  if (lastIndex !== index) {
    setPreviousIndex(lastIndex);
    setLastIndex(index);
  }

  useEffect(() => {
    if (previousIndex === null) return;
    const timer = setTimeout(() => setPreviousIndex(null), RELEASE_BAR_SLIDE_MS);
    return () => clearTimeout(timer);
  }, [previousIndex]);

  if (campaigns.length === 0) return null;

  const active = campaigns[index] ?? campaigns[0];
  const copy = releaseCampaignLaunchCopy[locale];
  const opensDialog = allowDialog && active.target === "dialog";

  return (
    <aside
      className={fixed ? "fixed inset-x-0 z-50" : "relative"}
      style={fixed ? { top: "var(--impersonation-height, 0px)" } : undefined}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!focusStaysInside(event.currentTarget, event.relatedTarget)) setPaused(false);
      }}
    >
      <div className="flex h-10 w-full items-center gap-3 border-b border-border bg-card text-foreground">
        <a
          href={getLocalizedPublicPath(active.href, locale)}
          target={opensDialog ? undefined : "_blank"}
          rel={opensDialog ? undefined : "noopener noreferrer"}
          onClick={(event) => {
            if (!opensDialog) return;
            event.preventDefault();
            onOpenDialog();
          }}
          className="group relative flex h-10 min-w-0 flex-1 items-center justify-center overflow-hidden rounded-md transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <span aria-live="off" className="absolute inset-0">
            {campaigns.map((campaign, slideIndex) => {
              const position = slidePosition(slideIndex, index, previousIndex);
              return (
                <span
                  key={campaign.id}
                  aria-hidden={position !== "current"}
                  inert={position !== "current"}
                  className={cn(
                    "absolute inset-0 flex items-center justify-center gap-3 px-3",
                    position === "current" &&
                      "translate-y-0 opacity-100 transition-[translate,opacity] duration-500 ease-out motion-reduce:transition-none",
                    position === "leaving" &&
                      "-translate-y-full pointer-events-none opacity-100 transition-[translate,opacity] duration-500 ease-out motion-reduce:transition-none",
                    position === "waiting" && "translate-y-full pointer-events-none opacity-0",
                  )}
                >
                  <span className="inline-flex h-[18px] shrink-0 items-center rounded border border-marketing-accent-border bg-marketing-accent-soft px-1.5 font-mono font-semibold text-[10px] text-marketing-accent-strong tracking-wider">
                    {copy.newLabel}
                  </span>
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-[18px] w-[18px] shrink-0 text-muted-foreground"
                    >
                      <CampaignIcon modelId={campaign.modelId} />
                    </span>
                    <span className="truncate text-[13px] font-medium tracking-tight">
                      {campaign.label[locale]}
                    </span>
                  </span>
                  <span aria-hidden="true" className="h-3 w-px shrink-0 bg-border" />
                  <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground transition-colors group-hover:text-foreground">
                    {copy.learn}
                    <ArrowRight
                      aria-hidden
                      className="h-3.5 w-3.5 transition-transform motion-safe:group-hover:translate-x-0.5"
                    />
                  </span>
                </span>
              );
            })}
          </span>
        </a>
        {campaigns.length > 1 ? (
          <span className="flex shrink-0 items-center gap-1 pr-3">
            {campaigns.map((campaign, slideIndex) => (
              <button
                key={campaign.id}
                type="button"
                aria-label={`${slideIndex + 1} / ${campaigns.length}`}
                aria-current={slideIndex === index ? "true" : undefined}
                onClick={() => select(slideIndex)}
                className={cn(
                  "h-1 w-3 rounded-full transition-colors",
                  slideIndex === index ? "bg-foreground/70" : "bg-border hover:bg-foreground/40",
                )}
              />
            ))}
          </span>
        ) : null}
      </div>
    </aside>
  );
}

function useLaunchBarHeight(fixed: boolean, count: number) {
  useEffect(() => {
    if (!fixed) return;
    document.documentElement.style.setProperty("--launch-bar-height", count > 0 ? "40px" : "0px");
    return () => {
      document.documentElement.style.removeProperty("--launch-bar-height");
    };
  }, [count, fixed]);
}

/** Resolves the locale from the router; only mounted when no explicit locale was given. */
function RouterReleaseLaunchBar({ fixed, allowDialog }: { fixed: boolean; allowDialog: boolean }) {
  const { i18n } = useTranslation();
  const location = useLocation();
  const locale = getDocumentLanguage(location.pathname, i18n.resolvedLanguage ?? "en");
  return <ResolvedReleaseLaunchBar locale={locale} fixed={fixed} allowDialog={allowDialog} />;
}

function ResolvedReleaseLaunchBar({
  locale,
  fixed,
  allowDialog,
}: {
  locale: MarketingLocale;
  fixed: boolean;
  allowDialog: boolean;
}) {
  const campaigns = useActiveReleaseCampaigns();
  useLaunchBarHeight(fixed, campaigns.length);

  const openDialog = useCallback(() => {
    window.dispatchEvent(new Event(OPEN_RELEASE_CAMPAIGN_EVENT));
  }, []);

  return (
    <ReleaseLaunchBarView
      campaigns={campaigns}
      locale={locale}
      fixed={fixed}
      onOpenDialog={openDialog}
      allowDialog={allowDialog}
    />
  );
}

export function ReleaseLaunchBar({
  locale,
  fixed = false,
  allowDialog = false,
  selfHostMode = env.VITE_SELF_HOST_MODE,
}: {
  locale?: MarketingLocale;
  fixed?: boolean;
  allowDialog?: boolean;
  selfHostMode?: boolean;
}) {
  if (selfHostMode) return null;
  // Public surfaces pass the locale they already resolved, so the bar must not require a
  // router or i18n provider just to render.
  if (locale)
    return <ResolvedReleaseLaunchBar locale={locale} fixed={fixed} allowDialog={allowDialog} />;
  return <RouterReleaseLaunchBar fixed={fixed} allowDialog={allowDialog} />;
}
