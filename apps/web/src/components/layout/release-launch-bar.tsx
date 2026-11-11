import { ArrowRight } from "@phosphor-icons/react";
import { lazy, Suspense, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useReleaseCampaignLaunch } from "@/hooks/use-release-campaign-launch";
import { getLocalizedPublicPath } from "@/lib/public-locale";
import { ACTIVE_RELEASE_CAMPAIGN, OPEN_RELEASE_CAMPAIGN_EVENT } from "@/lib/release-campaign";
import { captureException } from "@/lib/sentry";
import { releaseCampaignLaunchCopy } from "../../../marketing/data/locales/release-campaign";
import type { MarketingLocale } from "../../../marketing/lib/i18n";

const ModelIcon = lazy(() =>
  import("@/lib/model-icons")
    .then(({ getModelIcon }) => ({
      default: getModelIcon("seedream-5.5").Mono,
    }))
    .catch((error) => {
      captureException(error, { tags: { component: "ReleaseLaunchBar" } });
      return { default: () => null };
    }),
);

export function ReleaseLaunchBar({
  locale,
  fixed = false,
}: {
  locale?: MarketingLocale;
  fixed?: boolean;
}) {
  const active = useReleaseCampaignLaunch(30);
  const { t } = useTranslation("app");
  useEffect(() => {
    if (!fixed) return;
    document.documentElement.style.setProperty("--launch-bar-height", active ? "40px" : "0px");
    return () => {
      document.documentElement.style.removeProperty("--launch-bar-height");
    };
  }, [active, fixed]);
  if (!active) return null;
  const label = locale ? releaseCampaignLaunchCopy[locale].announcement : t("releaseCampaign.bar");
  const content = (
    <>
      <span className="inline-flex h-[18px] shrink-0 items-center rounded border border-marketing-accent-border bg-marketing-accent-soft px-1.5 font-mono font-semibold text-[10px] text-marketing-accent-strong tracking-wider">
        {locale ? releaseCampaignLaunchCopy[locale].newLabel : t("releaseCampaign.newLabel")}
      </span>
      <span className="flex min-w-0 items-center gap-2">
        <span aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-muted-foreground">
          <Suspense fallback={<span className="block h-[18px] w-[18px]" />}>
            <ModelIcon size={18} />
          </Suspense>
        </span>
        <span className="truncate text-[13px] font-medium tracking-tight">{label}</span>
      </span>
      <span aria-hidden="true" className="h-3 w-px shrink-0 bg-border" />
      <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground transition-colors group-hover:text-foreground">
        {locale ? releaseCampaignLaunchCopy[locale].learn : t("releaseCampaign.learn")}
        <ArrowRight
          aria-hidden
          className="h-3.5 w-3.5 transition-transform motion-safe:group-hover:translate-x-0.5"
        />
      </span>
    </>
  );
  const className =
    "group flex h-10 w-full items-center justify-center gap-3 border-b border-border bg-card px-3 text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";
  return (
    <aside
      className={fixed ? "fixed inset-x-0 z-50" : "relative"}
      style={fixed ? { top: "var(--impersonation-height, 0px)" } : undefined}
    >
      {locale ? (
        <a
          className={className}
          href={getLocalizedPublicPath(ACTIVE_RELEASE_CAMPAIGN.href, locale)}
        >
          {content}
        </a>
      ) : (
        <button
          type="button"
          className={className}
          onClick={() => window.dispatchEvent(new Event(OPEN_RELEASE_CAMPAIGN_EVENT))}
        >
          {content}
        </button>
      )}
    </aside>
  );
}
