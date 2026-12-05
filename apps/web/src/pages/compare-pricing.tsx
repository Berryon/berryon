import { ArrowUpRight, Check, Info, Scales } from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import { Link, type MetaFunction, useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";
import { MarketingSelect } from "@/components/ui/marketing-select";
import { getLocalizedPublicPath, getPublicLocale } from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { comparePricingCopy } from "../../marketing/data/locales/compare-pricing";
import {
  AVAILABLE_UPSTREAM_SUPPLIERS,
  formatUsd,
  getComparePricingRows,
  type SupplierCategory,
  simulateTopUp,
  TOPUP_SIMULATOR_PRESETS,
  type UpstreamSupplier,
} from "./compare-pricing-data";

const PATH = "/compare-pricing";
const NUMBER_FORMAT = new Intl.NumberFormat("en-US");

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
  const [category, setCategory] = useState<"all" | SupplierCategory>("all");
  const [supplierFilter, setSupplierFilter] = useState<"all" | UpstreamSupplier>("all");
  const [presetUsd, setPresetUsd] = useState<(typeof TOPUP_SIMULATOR_PRESETS)[number]>(50);

  const simulation = useMemo(() => simulateTopUp(presetUsd), [presetUsd]);
  const catalogRows = useMemo(() => getComparePricingRows(locale), [locale]);

  const filteredRows = useMemo(
    () =>
      catalogRows.filter((row) => {
        if (category !== "all" && row.category !== category) return false;
        if (supplierFilter !== "all" && row.supplier !== supplierFilter) return false;
        return true;
      }),
    [catalogRows, category, supplierFilter],
  );

  const supplierOptions = useMemo(
    () => [
      { label: copy.filters.supplierAll, value: "all" },
      ...AVAILABLE_UPSTREAM_SUPPLIERS.map((supplier) => ({ label: supplier, value: supplier })),
    ],
    [copy.filters.supplierAll],
  );

  return (
    <div className="min-h-screen text-foreground">
      <PublicHeader locale={locale} />
      <main
        className="mx-auto w-full max-w-6xl px-4 pt-12 pb-24 sm:px-6"
        id="main-content"
        tabIndex={-1}
      >
        <header className="max-w-4xl">
          <p className="font-medium text-[11px] text-marketing-accent-strong uppercase tracking-[0.22em]">
            {copy.eyebrow}
          </p>
          <h1 className="mt-4 text-balance font-serif text-4xl leading-[1.06] sm:text-5xl md:text-6xl">
            {copy.title}
          </h1>
          <p className="mt-5 max-w-3xl text-pretty text-muted-foreground leading-7">
            {copy.subtitle}
          </p>
        </header>

        <section
          aria-label={copy.formulaAriaLabel}
          className="mt-10 grid gap-4 md:grid-cols-3"
          data-testid="pricing-formula-cards"
        >
          {copy.formulaCards.map((card) => (
            <article className="rounded-2xl border border-border bg-card p-6" key={card.label}>
              <p className="font-medium text-muted-foreground text-xs uppercase tracking-[0.14em]">
                {card.label}
              </p>
              <p className="mt-3 font-semibold text-xl tracking-tight text-foreground">
                {card.value}
              </p>
              <p className="mt-2 text-muted-foreground text-sm leading-6">{card.detail}</p>
            </article>
          ))}
        </section>

        <section
          aria-labelledby="simulator-title"
          className="mt-12 rounded-2xl border border-border bg-card p-6 sm:p-8"
          data-testid="topup-simulator"
        >
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
            <div className="max-w-xl">
              <p className="font-medium text-[11px] text-marketing-accent-strong uppercase tracking-[0.2em]">
                {copy.simulator.eyebrow}
              </p>
              <h2 className="mt-2 font-serif text-2xl sm:text-3xl" id="simulator-title">
                {copy.simulator.title}
              </h2>
              <p className="mt-2 text-muted-foreground text-sm leading-6">
                {copy.simulator.description}
              </p>
              <div className="mt-5">
                <p className="mb-2 font-medium text-xs text-muted-foreground uppercase tracking-[0.14em]">
                  {copy.simulator.presetLabel}
                </p>
                <div className="inline-flex rounded-full border border-border bg-background p-1">
                  {TOPUP_SIMULATOR_PRESETS.map((amount) => (
                    <button
                      aria-pressed={presetUsd === amount}
                      className={`h-9 rounded-full px-4 font-medium text-sm transition-colors ${
                        presetUsd === amount
                          ? "bg-foreground text-background"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                      key={amount}
                      onClick={() => setPresetUsd(amount)}
                      type="button"
                    >
                      ${amount}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <dl className="grid w-full max-w-xl grid-cols-1 gap-3 rounded-xl border border-border bg-background p-5 sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground text-xs">{copy.simulator.creditValueLabel}</dt>
                <dd className="mt-1 font-semibold text-lg tabular-nums">
                  ${simulation.creditValueUsd.toFixed(2)}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">
                  {copy.simulator.creditsGrantedLabel}
                </dt>
                <dd className="mt-1 font-semibold text-lg tabular-nums">
                  {NUMBER_FORMAT.format(simulation.creditsGranted)}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">
                  {copy.simulator.percentageFeeLabel}
                </dt>
                <dd className="mt-1 font-medium text-sm tabular-nums">
                  +${simulation.percentageFeeUsd.toFixed(2)}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">{copy.simulator.fixedFeeLabel}</dt>
                <dd className="mt-1 font-medium text-sm tabular-nums">
                  +${simulation.fixedFeeUsd.toFixed(2)}
                </dd>
              </div>
              <div className="border-border border-t pt-3">
                <dt className="text-muted-foreground text-xs">{copy.simulator.totalChargeLabel}</dt>
                <dd className="mt-1 font-semibold text-xl tabular-nums text-foreground">
                  ${simulation.totalChargeUsd.toFixed(2)}
                </dd>
              </div>
              <div className="border-border border-t pt-3">
                <dt className="text-muted-foreground text-xs">
                  {copy.simulator.effectiveRateLabel}
                </dt>
                <dd className="mt-1 font-medium text-sm tabular-nums">
                  ${simulation.effectiveUsdPerCredit.toFixed(5)} {copy.simulator.perCreditSuffix}
                </dd>
              </div>
              <div className="border-border border-t pt-3 sm:col-span-2">
                <dt className="text-muted-foreground text-xs">{copy.simulator.selfHostLabel}</dt>
                <dd className="mt-1 flex items-center gap-1.5 font-medium text-sm text-marketing-accent-strong">
                  <Check className="h-4 w-4 shrink-0" weight="bold" />
                  {copy.simulator.selfHostValue}
                </dd>
              </div>
            </dl>
          </div>
        </section>

        <section aria-labelledby="comparison-table-title" className="mt-14">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <p className="font-medium text-[11px] text-marketing-accent-strong uppercase tracking-[0.2em]">
                {copy.table.eyebrow}
              </p>
              <h2 className="mt-2 font-serif text-3xl leading-tight" id="comparison-table-title">
                {copy.table.title}
              </h2>
              <p className="mt-2 text-muted-foreground text-sm leading-6">
                {copy.table.description}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex rounded-full border border-border bg-muted/50 p-1">
                {(
                  [
                    ["all", copy.filters.all],
                    ["image", copy.filters.image],
                    ["video", copy.filters.video],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    aria-pressed={category === value}
                    className={`h-9 rounded-full px-4 font-medium text-sm transition-colors ${
                      category === value
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                    key={value}
                    onClick={() => setCategory(value)}
                    type="button"
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="w-44">
                <MarketingSelect
                  aria-label={copy.filters.supplierLabel}
                  onValueChange={(value) => setSupplierFilter(value as "all" | UpstreamSupplier)}
                  options={supplierOptions}
                  value={supplierFilter}
                />
              </div>
            </div>
          </div>

          <p className="mt-4 text-muted-foreground text-xs tabular-nums">
            {filteredRows.length} {copy.filters.countSuffix}
          </p>

          <div
            className="mt-4 overflow-x-auto rounded-2xl border border-border bg-card"
            data-testid="compare-pricing-table"
          >
            <table className="w-full min-w-[58rem] border-collapse text-left text-sm">
              <caption className="sr-only">{copy.table.caption}</caption>
              <thead>
                <tr className="border-border border-b bg-muted/35 text-muted-foreground text-xs uppercase tracking-[0.08em]">
                  <th className="px-4 py-3.5 font-medium" scope="col">
                    {copy.table.headers.model}
                  </th>
                  <th className="px-4 py-3.5 font-medium" scope="col">
                    {copy.table.headers.spec}
                  </th>
                  <th className="px-4 py-3.5 font-medium" scope="col">
                    {copy.table.headers.supplier}
                  </th>
                  <th className="px-4 py-3.5 font-medium" scope="col">
                    {copy.table.headers.supplierList}
                  </th>
                  <th className="px-4 py-3.5 font-medium text-foreground" scope="col">
                    {copy.table.headers.berryonCloud}
                  </th>
                  <th className="px-4 py-3.5 font-medium" scope="col">
                    {copy.table.headers.berryonSelfHost}
                  </th>
                  <th className="px-4 py-3.5 font-medium" scope="col">
                    {copy.table.headers.lovart}
                  </th>
                  <th className="px-4 py-3.5 font-medium" scope="col">
                    {copy.table.headers.renoise}
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row) => (
                  <tr
                    className="border-border border-b last:border-b-0 hover:bg-muted/20"
                    key={row.id}
                  >
                    <td className="px-4 py-3.5 font-medium text-foreground">{row.model}</td>
                    <td className="px-4 py-3.5 text-muted-foreground">{row.spec}</td>
                    <td className="px-4 py-3.5 text-muted-foreground">{row.supplier}</td>
                    <td className="px-4 py-3.5 font-mono text-xs tabular-nums">
                      {formatUsd(row.supplierListUsd)}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-foreground tabular-nums">
                      <div className="font-semibold">{formatUsd(row.berryonBilledUsd)}</div>
                      <div className="text-muted-foreground">
                        {NUMBER_FORMAT.format(row.berryonCredits)}{" "}
                        {row.berryonCredits === 1
                          ? copy.table.creditSingular
                          : copy.table.creditPlural}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-medium text-marketing-accent-strong text-xs">
                      {copy.table.selfHostValue}
                    </td>
                    <td className="px-4 py-3.5 text-xs tabular-nums">
                      {row.lovartSummary ? (
                        <span
                          className={
                            row.competitorCanBeatPayg ? "text-foreground" : "text-muted-foreground"
                          }
                        >
                          {row.lovartSummary}{" "}
                          <span className="font-mono text-muted-foreground">
                            ({row.lovartRatio})
                          </span>
                        </span>
                      ) : (
                        <span className="text-muted-foreground">{copy.table.notPublished}</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs tabular-nums">
                      {row.renoiseSummary ? (
                        <span
                          className={
                            row.competitorCanBeatPayg ? "text-foreground" : "text-muted-foreground"
                          }
                        >
                          {row.renoiseSummary}{" "}
                          <span className="font-mono text-muted-foreground">
                            ({row.renoiseRatio})
                          </span>
                        </span>
                      ) : (
                        <span className="text-muted-foreground">{copy.table.notPublished}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section
          aria-labelledby="where-competitors-win-title"
          className="mt-14 rounded-2xl border border-marketing-accent-border bg-card p-6 sm:p-8"
          data-testid="where-competitors-win"
        >
          <div className="flex items-start gap-3">
            <Scales
              aria-hidden="true"
              className="mt-0.5 h-5 w-5 shrink-0 text-marketing-accent-strong"
            />
            <div>
              <p className="font-medium text-[11px] text-marketing-accent-strong uppercase tracking-[0.2em]">
                {copy.competitorsWin.eyebrow}
              </p>
              <h2 className="mt-2 font-serif text-2xl sm:text-3xl" id="where-competitors-win-title">
                {copy.competitorsWin.title}
              </h2>
              <p className="mt-3 max-w-3xl text-muted-foreground text-sm leading-7">
                {copy.competitorsWin.body}
              </p>
              <ul className="mt-5 space-y-2.5 text-sm leading-6">
                {copy.competitorsWin.points.map((point) => (
                  <li className="flex items-start gap-2.5 text-foreground/90" key={point}>
                    <Info
                      aria-hidden="true"
                      className="mt-1 h-4 w-4 shrink-0 text-muted-foreground"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="billing-paths-note-title"
          className="mt-8 rounded-2xl border border-border bg-muted/30 p-5 sm:p-6"
          data-testid="billing-paths-note"
        >
          <h2 className="font-semibold text-sm text-foreground" id="billing-paths-note-title">
            {copy.billingPathsNote.title}
          </h2>
          <p className="mt-1.5 max-w-4xl text-muted-foreground text-sm leading-6">
            {copy.billingPathsNote.body}
          </p>
        </section>

        <section className="mt-8 flex flex-wrap items-center gap-3">
          <Button asChild className="rounded-full" size="lg">
            <Link to={getLocalizedPublicPath("/pricing", locale)}>
              {copy.ctas.cloudPricing}
              <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </Button>
          <Button asChild className="rounded-full" size="lg" variant="outline">
            <Link to={getLocalizedPublicPath("/enterprise", locale)}>{copy.ctas.enterprise}</Link>
          </Button>
          <Button asChild className="rounded-full" size="lg" variant="ghost">
            <a
              href="https://github.com/berryon-ai/berryon"
              rel="noopener noreferrer"
              target="_blank"
            >
              {copy.ctas.selfHostDocs}
              <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
            </a>
          </Button>
        </section>

        <p className="mt-8 max-w-4xl text-muted-foreground text-xs leading-6">{copy.footnote}</p>
      </main>
      <PublicFooter locale={locale} />
    </div>
  );
}
