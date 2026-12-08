import { ArrowUpRight, GithubLogo } from "@phosphor-icons/react";
import { type ReactNode, useMemo, useState } from "react";
import { Link, type MetaFunction, useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { getPublicLocale } from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import {
  type ComparePricingCopy,
  comparePricingCopy,
  SELF_HOST_GUIDE_URL,
  SELF_HOST_REPO_URL,
} from "../../marketing/data/locales/compare-pricing";
import {
  type CompareCategory,
  type CompareGroup,
  type CompareProvider,
  type CompareRow,
  formatUnitUsd,
  getComparePricingGroups,
} from "./compare-pricing-data";

const PATH = "/compare-pricing";

const PROVIDER_NAMES: Record<CompareProvider, string> = {
  berryon: "Berryon",
  lovart: "Lovart",
  renoise: "Renoise",
};

function ProviderMark({ provider }: { provider: CompareProvider }) {
  if (provider === "berryon") {
    return (
      <img
        alt=""
        className="size-7 shrink-0 object-contain"
        height={28}
        src="/assets/logo.webp"
        width={28}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-foreground/[0.07] font-semibold text-[13px] text-foreground/55"
    >
      {PROVIDER_NAMES[provider].charAt(0)}
    </span>
  );
}

/**
 * A bar only means something next to another bar, so a group with Berryon alone
 * shows the price without one.
 */
function PriceRow({ row, showBar, unit }: { row: CompareRow; showBar: boolean; unit: string }) {
  const own = row.provider === "berryon";
  return (
    <li
      className={cn(
        "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2",
        showBar && "sm:grid-cols-[7.5rem_minmax(0,1fr)_9.5rem]",
      )}
      data-provider={row.provider}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <ProviderMark provider={row.provider} />
        <span
          className={cn(
            "truncate text-[15px]",
            own ? "font-semibold text-foreground" : "font-medium text-foreground/60",
          )}
        >
          {PROVIDER_NAMES[row.provider]}
        </span>
      </span>
      {showBar ? (
        <span
          aria-hidden="true"
          className="col-span-2 row-start-2 block h-2.5 overflow-hidden rounded-full bg-foreground/[0.05] sm:col-span-1 sm:row-start-auto"
        >
          <span
            className={cn(
              "block h-full rounded-full",
              own ? "bg-marketing-accent" : "bg-foreground/20",
            )}
            style={{ width: `${row.widthPct}%` }}
          />
        </span>
      ) : null}
      <span className="flex items-baseline justify-end gap-1.5 whitespace-nowrap">
        <span
          className={cn(
            "text-2xl tabular-nums tracking-tight",
            own ? "font-bold text-marketing-accent-strong" : "font-semibold text-foreground/55",
          )}
        >
          {formatUnitUsd(row.unitUsd)}
        </span>
        <span className="text-muted-foreground text-xs">{unit}</span>
      </span>
    </li>
  );
}

function GroupCard({ group, units }: { group: CompareGroup; units: ComparePricingCopy["units"] }) {
  return (
    <article
      className="rounded-2xl border border-foreground/10 bg-card p-5 sm:p-6"
      data-testid={`compare-group-${group.id}`}
    >
      <h3 className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <span className="font-semibold text-[22px] text-foreground tracking-tight sm:text-2xl">
          {group.model}
        </span>
        <span className="text-muted-foreground text-sm">{group.spec}</span>
      </h3>
      <ul className="mt-4 space-y-4 sm:mt-5">
        {group.rows.map((row) => (
          <PriceRow
            key={row.provider}
            row={row}
            showBar={group.rows.length > 1}
            unit={units[group.unit]}
          />
        ))}
      </ul>
    </article>
  );
}

function BottomSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-foreground/10 border-t py-8 md:grid md:grid-cols-[16rem_1fr] md:gap-10">
      <h2 className="font-semibold text-foreground text-lg">{title}</h2>
      <div className="mt-3 max-w-2xl text-pretty text-[15px] text-muted-foreground leading-7 md:mt-0">
        {children}
      </div>
    </section>
  );
}

export const handle = { indexable: true };

export const meta: MetaFunction = (args) => {
  const locale = getPublicLocale(args.location.pathname) === "zh-CN" ? "zh-CN" : "en";
  const copy = comparePricingCopy[locale];
  return createPublicPageMeta({
    availableLocales: ["en", "zh-CN"],
    canonicalPath: PATH,
    description: copy.seoDescription,
    title: copy.seoTitle,
  })(args);
};

export default function ComparePricingPage() {
  const { pathname } = useLocation();
  const locale = getPublicLocale(pathname) === "zh-CN" ? "zh-CN" : "en";
  const copy = comparePricingCopy[locale];
  const [category, setCategory] = useState<CompareCategory>("image");
  const groups = useMemo(() => getComparePricingGroups(locale), [locale]);
  const visibleGroups = groups.filter((group) => group.category === category);
  const tabs: readonly [CompareCategory, string][] = [
    ["image", copy.tabs.image],
    ["video", copy.tabs.video],
  ];

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader locale={locale} />

      <main
        className="mx-auto w-full max-w-[1120px] px-4 pt-4 pb-20 sm:px-6 sm:pt-6"
        id="main-content"
        tabIndex={-1}
      >
        <section
          aria-label={copy.banner.eyebrow}
          className="rounded-3xl bg-foreground px-5 py-5 text-background sm:px-8 sm:py-7"
          data-testid="compare-pricing-banner"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between lg:gap-10">
            <div className="max-w-2xl">
              <p className="font-medium text-[11px] text-marketing-accent-border uppercase tracking-[0.18em]">
                {copy.banner.eyebrow}
              </p>
              <p className="mt-2 break-keep text-balance font-semibold text-lg leading-snug tracking-tight sm:text-2xl">
                {copy.banner.headline}
              </p>
              <p className="mt-1.5 text-pretty text-[13px] text-background/65 leading-5 sm:mt-2 sm:text-sm sm:leading-6">
                {copy.banner.line}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2.5">
              <a
                className="inline-flex h-10 items-center gap-2 rounded-full bg-background px-4 font-medium text-foreground text-sm transition-opacity hover:opacity-90 sm:h-11 sm:px-5"
                href={SELF_HOST_REPO_URL}
                rel="noopener noreferrer"
                target="_blank"
              >
                <GithubLogo aria-hidden="true" className="size-4" weight="fill" />
                {copy.banner.selfHostCta}
              </a>
              <Link
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-background/25 px-4 font-medium text-background text-sm transition-colors hover:border-background/50 sm:h-11 sm:px-5"
                to={ROUTES.HOME}
              >
                {copy.banner.cloudCta}
                <ArrowUpRight aria-hidden="true" className="size-4" />
              </Link>
            </div>
          </div>
        </section>

        <header className="mt-6 sm:mt-10">
          <h1 className="break-keep text-balance font-semibold text-[28px] leading-tight tracking-tight sm:text-4xl md:text-[44px]">
            {copy.title}
          </h1>
          <p className="mt-2 text-pretty text-muted-foreground text-sm leading-6 sm:mt-3 sm:text-base">
            {copy.subtitle}
          </p>
        </header>

        <div
          aria-label={copy.tabs.ariaLabel}
          className="mt-4 inline-flex rounded-full border border-foreground/10 bg-card p-1 sm:mt-7"
          role="tablist"
        >
          {tabs.map(([value, label]) => (
            <button
              aria-controls="compare-pricing-groups"
              aria-selected={category === value}
              className={cn(
                "h-9 rounded-full px-5 font-medium text-sm transition-colors",
                category === value
                  ? "bg-foreground text-background"
                  : "text-foreground/60 hover:text-foreground",
              )}
              id={`compare-pricing-tab-${value}`}
              key={value}
              onClick={() => setCategory(value)}
              role="tab"
              type="button"
            >
              {label}
            </button>
          ))}
        </div>

        <section
          aria-labelledby={`compare-pricing-tab-${category}`}
          className="mt-4 grid items-start gap-4 sm:mt-6 lg:grid-cols-2 lg:gap-5"
          data-testid="compare-pricing-groups"
          id="compare-pricing-groups"
          role="tabpanel"
        >
          {visibleGroups.map((group) => (
            <GroupCard group={group} key={group.id} units={copy.units} />
          ))}
        </section>

        <div className="mt-16 border-foreground/10 border-b">
          <BottomSection title={copy.billing.title}>
            <ul className="list-disc space-y-2 pl-5 marker:text-foreground/30">
              {copy.billing.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </BottomSection>
          <BottomSection title={copy.selfHost.title}>
            <p>{copy.selfHost.body}</p>
            <a
              className="mt-3 inline-flex items-center gap-1.5 font-medium text-foreground underline decoration-marketing-accent underline-offset-4"
              href={SELF_HOST_GUIDE_URL}
              rel="noopener noreferrer"
              target="_blank"
            >
              {copy.selfHost.link}
              <ArrowUpRight aria-hidden="true" className="size-3.5" />
            </a>
          </BottomSection>
          <BottomSection title={copy.method.title}>
            <p>{copy.method.body}</p>
          </BottomSection>
        </div>
      </main>
      <PublicFooter locale={locale} />
    </div>
  );
}
