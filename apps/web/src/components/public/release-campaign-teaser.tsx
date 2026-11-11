import { ArrowRight } from "@phosphor-icons/react";
import { CdnImage } from "@/components/common/cdn-image";
import { useReleaseCampaignLaunch } from "@/hooks/use-release-campaign-launch";
import { getLocalizedPublicPath } from "@/lib/public-locale";
import { ACTIVE_RELEASE_CAMPAIGN } from "@/lib/release-campaign";
import { releaseCampaignLaunchCopy } from "../../../marketing/data/locales/release-campaign";
import type { MarketingLocale } from "../../../marketing/lib/i18n";

export function ReleaseCampaignTeaser({ locale }: { locale: MarketingLocale }) {
  const active = useReleaseCampaignLaunch(14);
  if (!active) return null;
  const copy = releaseCampaignLaunchCopy[locale];
  return (
    <a
      href={getLocalizedPublicPath(ACTIVE_RELEASE_CAMPAIGN.href, locale)}
      className="group relative z-10 mx-auto mt-6 flex max-w-2xl flex-col items-start gap-4 rounded-xl border border-border bg-background p-3 text-left transition-colors hover:bg-muted/50 sm:flex-row sm:items-center sm:p-4"
    >
      <div className="grid w-44 shrink-0 grid-cols-2 gap-1 overflow-hidden rounded-lg">
        <CdnImage
          src={ACTIVE_RELEASE_CAMPAIGN.beforeSrc}
          alt={copy.before}
          className="aspect-square w-full object-cover"
        />
        <CdnImage
          src={ACTIVE_RELEASE_CAMPAIGN.afterSrc}
          alt={copy.after}
          className="aspect-square w-full object-cover"
        />
      </div>
      <div>
        <h2 className="font-serif text-xl">{copy.title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{copy.description}</p>
        <span className="mt-2 inline-flex items-center gap-1 text-sm font-medium">
          {copy.action}
          <ArrowRight aria-hidden className="transition-transform group-hover:translate-x-1" />
        </span>
      </div>
    </a>
  );
}
