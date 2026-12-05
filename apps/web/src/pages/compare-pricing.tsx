import { ArrowUpRight, Check, Info, Scales } from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import { Link, type MetaFunction, useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { Button } from "@/components/ui/button";
import { MarketingSelect } from "@/components/ui/marketing-select";
import { getLocalizedPublicPath, getPublicLocale } from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { ROUTES } from "@/lib/routes";
import { comparePricingCopy } from "../../marketing/data/locales/compare-pricing";
import {
  AVAILABLE_UPSTREAM_SUPPLIERS,
  type BenchmarkBar,
  type BenchmarkBarTone,
  type ComparePricingBenchmark,
  formatUsd,
  getComparePricingBenchmarks,
  getComparePricingRows,
  type SupplierCategory,
  simulateTopUp,
  TOPUP_SIMULATOR_PRESETS,
  type UpstreamSupplier,
} from "./compare-pricing-data";

const PATH = "/compare-pricing";
const NUMBER_FORMAT = new Intl.NumberFormat("en-US");

const BAR_TONE_CLASS: Record<BenchmarkBarTone, string> = {
  selfHost: "bg-[#E64B22]",
  cloud: "bg-[#E64B22]/70",
  competitor: "bg-[#B8B4AC]",
  heavyAnnual: "bg-[#D6D4CF]",
  reference: "bg-[#D6D4CF]",
};

const BAR_VALUE_CLASS: Record<BenchmarkBarTone, string> = {
  selfHost: "text-[#E64B22]",
  cloud: "text-[#E64B22]",
  competitor: "text-[#2B2B2B]",
  heavyAnnual: "text-[#2B2B2B]",
  reference: "text-[#2B2B2B]",
};

function BenchmarkBarRow({ bar }: { bar: BenchmarkBar }) {
  return (
    <li>
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate font-medium text-[#2B2B2B] text-sm">{bar.label}</span>
        <span
          className={`shrink-0 font-semibold text-sm tabular-nums ${BAR_VALUE_CLASS[bar.tone]}`}
        >
          {bar.valueLabel}
        </span>
      </div>
      <div
        aria-hidden="true"
        className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#F6F5F2]"
      >
        <div
          className={`h-full rounded-full ${BAR_TONE_CLASS[bar.tone]}`}
          style={{ width: `${bar.widthPct}%` }}
        />
      </div>
      {bar.detail ? <p className="mt-1 text-[#2B2B2B]/60 text-xs">{bar.detail}</p> : null}
    </li>
  );
}

function BenchmarkCard({ card }: { card: ComparePricingBenchmark }) {
  return (
    <article
      className="flex flex-col rounded-2xl border border-[#D6D4CF] bg-white p-5 sm:p-6"
      data-testid={`benchmark-card-${card.id}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="font-semibold text-[#2B2B2B] text-base leading-6">{card.title}</h3>
        <span className="shrink-0 rounded-full bg-[#E64B22] px-2.5 py-1 font-medium text-white text-xs tabular-nums">
          {card.ratioTag}
        </span>
      </div>
      <ul className="mt-5 space-y-4">
        {card.bars.map((bar) => (
          <BenchmarkBarRow bar={bar} key={bar.id} />
        ))}
      </ul>
      {card.tradeoffNote ? (
        <p className="mt-5 flex items-start gap-2 rounded-lg bg-[#F6F5F2] px-3 py-2.5 text-[#2B2B2B]/80 text-xs leading-5">
          <Scales aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#E64B22]" />
          <span>{card.tradeoffNote}</span>
        </p>
      ) : null}
    </article>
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
  const [category, setCategory] = useState<"all" | SupplierCategory>("all");
  const [supplierFilter, setSupplierFilter] = useState<"all" | UpstreamSupplier>("all");
  const [presetUsd, setPresetUsd] = useState<(typeof TOPUP_SIMULATOR_PRESETS)[number]>(50);

  const simulation = useMemo(() => simulateTopUp(presetUsd), [presetUsd]);
  const catalogRows = useMemo(() => getComparePricingRows(locale), [locale]);
  const benchmarks = useMemo(() => getComparePricingBenchmarks(locale), [locale]);
  const filteredBenchmarks = useMemo(
    () => benchmarks.filter((card) => category === "all" || card.category === category),
    [benchmarks, category],
  );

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
    <div className="min-h-screen bg-[#FFFFFF] text-[#2B2B2B]">
      <PublicHeader locale={locale} />

      <section
        aria-label={copy.callout.ariaLabel}
        className="bg-[#18181B] text-white"
        data-testid="pricing-callout"
      >
        <div className="mx-auto grid w-full max-w-[1120px] gap-px px-4 py-5 sm:px-6 md:grid-cols-2 md:gap-8">
          {[copy.callout.selfHost, copy.callout.cloud].map((item) => (
            <div key={item.label}>
              <p className="font-medium text-[#E64B22] text-[11px] uppercase tracking-[0.18em]">
                {item.label}
              </p>
              <p className="mt-1.5 font-semibold text-base leading-6">{item.value}</p>
              <p className="mt-1 text-sm text-white/65 leading-6">{item.detail}</p>
            </div>
          ))}
        </div>
      </section>

      <main
        className="mx-auto w-full max-w-[1120px] px-4 pt-14 pb-24 sm:px-6"
        id="main-content"
        tabIndex={-1}
      >
        <header className="max-w-3xl">
          <p className="font-medium text-[#E64B22] text-[11px] uppercase tracking-[0.22em]">
            {copy.eyebrow}
          </p>
          <h1 className="mt-4 text-balance font-serif text-4xl text-[#2B2B2B] leading-[1.06] sm:text-5xl md:text-6xl">
            {copy.title}
          </h1>
          <p className="mt-5 text-pretty text-[#2B2B2B]/70 leading-7">{copy.subtitle}</p>
        </header>

        <section
          aria-label={copy.formulaAriaLabel}
          className="mt-8 flex flex-wrap gap-2.5"
          data-testid="pricing-formula-cards"
        >
          {copy.formulaCards.map((card) => (
            <p
              className="rounded-full border border-[#D6D4CF] bg-[#F6F5F2] px-4 py-2 text-sm"
              key={card.label}
              title={card.detail}
            >
              <span className="text-[#2B2B2B]/60">{card.label}: </span>
              <span className="font-semibold text-[#2B2B2B]">{card.value}</span>
            </p>
          ))}
        </section>

        <section aria-labelledby="benchmarks-title" className="mt-14">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <p className="font-medium text-[#E64B22] text-[11px] uppercase tracking-[0.2em]">
                {copy.benchmarks.eyebrow}
              </p>
              <h2
                className="mt-2 font-serif text-3xl text-[#2B2B2B] leading-tight"
                id="benchmarks-title"
              >
                {copy.benchmarks.title}
              </h2>
              <p className="mt-2 text-[#2B2B2B]/70 text-sm leading-6">
                {copy.benchmarks.description}
              </p>
            </div>
            <div className="inline-flex shrink-0 rounded-full border border-[#D6D4CF] bg-[#F6F5F2] p-1">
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
                      ? "bg-[#2B2B2B] text-white"
                      : "text-[#2B2B2B]/65 hover:text-[#2B2B2B]"
                  }`}
                  key={value}
                  onClick={() => setCategory(value)}
                  type="button"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <ul
            aria-label={copy.benchmarks.legend.selfHost}
            className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[#2B2B2B]/70 text-xs"
          >
            {(
              [
                ["selfHost", copy.benchmarks.legend.selfHost],
                ["cloud", copy.benchmarks.legend.cloud],
                ["competitor", copy.benchmarks.legend.competitor],
                ["heavyAnnual", copy.benchmarks.legend.heavyAnnual],
                ["reference", copy.benchmarks.legend.reference],
              ] as const
            ).map(([tone, label]) => (
              <li className="flex items-center gap-1.5" key={tone}>
                <span className={`h-2.5 w-2.5 rounded-full ${BAR_TONE_CLASS[tone]}`} />
                {label}
              </li>
            ))}
          </ul>

          <section
            aria-label={copy.benchmarks.ariaLabel}
            className="mt-6 grid gap-5 md:grid-cols-2"
            data-testid="benchmark-grid"
          >
            {filteredBenchmarks.length === 0 ? (
              <p className="text-[#2B2B2B]/60 text-sm">{copy.benchmarks.empty}</p>
            ) : (
              filteredBenchmarks.map((card) => <BenchmarkCard card={card} key={card.id} />)
            )}
          </section>
        </section>

        <section
          aria-labelledby="simulator-title"
          className="mt-16 rounded-2xl border border-[#D6D4CF] bg-[#F6F5F2] p-5 sm:p-7"
          data-testid="topup-simulator"
        >
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
            <div className="max-w-md">
              <p className="font-medium text-[#E64B22] text-[11px] uppercase tracking-[0.2em]">
                {copy.simulator.eyebrow}
              </p>
              <h2
                className="mt-2 font-serif text-2xl text-[#2B2B2B] sm:text-3xl"
                id="simulator-title"
              >
                {copy.simulator.title}
              </h2>
              <p className="mt-2 text-[#2B2B2B]/70 text-sm leading-6">
                {copy.simulator.description}
              </p>
              <div className="mt-5">
                <p className="mb-2 font-medium text-[#2B2B2B]/60 text-xs uppercase tracking-[0.14em]">
                  {copy.simulator.presetLabel}
                </p>
                <div className="inline-flex rounded-full border border-[#D6D4CF] bg-white p-1">
                  {TOPUP_SIMULATOR_PRESETS.map((amount) => (
                    <button
                      aria-pressed={presetUsd === amount}
                      className={`h-9 rounded-full px-4 font-medium text-sm transition-colors ${
                        presetUsd === amount
                          ? "bg-[#E64B22] text-white"
                          : "text-[#2B2B2B]/65 hover:text-[#2B2B2B]"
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

            <dl className="grid w-full max-w-xl grid-cols-1 gap-x-6 gap-y-4 rounded-xl border border-[#D6D4CF] bg-white p-5 sm:grid-cols-2">
              <div>
                <dt className="text-[#2B2B2B]/60 text-xs">{copy.simulator.creditValueLabel}</dt>
                <dd className="mt-1 font-semibold text-lg tabular-nums">
                  ${simulation.creditValueUsd.toFixed(2)}
                </dd>
              </div>
              <div>
                <dt className="text-[#2B2B2B]/60 text-xs">{copy.simulator.creditsGrantedLabel}</dt>
                <dd className="mt-1 font-semibold text-lg tabular-nums">
                  {NUMBER_FORMAT.format(simulation.creditsGranted)}
                </dd>
              </div>
              <div>
                <dt className="text-[#2B2B2B]/60 text-xs">{copy.simulator.percentageFeeLabel}</dt>
                <dd className="mt-1 font-medium text-sm tabular-nums">
                  +${simulation.percentageFeeUsd.toFixed(2)}
                </dd>
              </div>
              <div>
                <dt className="text-[#2B2B2B]/60 text-xs">{copy.simulator.fixedFeeLabel}</dt>
                <dd className="mt-1 font-medium text-sm tabular-nums">
                  +${simulation.fixedFeeUsd.toFixed(2)}
                </dd>
              </div>
              <div className="border-[#D6D4CF] border-t pt-3">
                <dt className="text-[#2B2B2B]/60 text-xs">{copy.simulator.totalChargeLabel}</dt>
                <dd className="mt-1 font-semibold text-xl tabular-nums">
                  ${simulation.totalChargeUsd.toFixed(2)}
                </dd>
              </div>
              <div className="border-[#D6D4CF] border-t pt-3">
                <dt className="text-[#2B2B2B]/60 text-xs">{copy.simulator.effectiveRateLabel}</dt>
                <dd className="mt-1 font-medium text-sm tabular-nums">
                  ${simulation.effectiveUsdPerCredit.toFixed(5)} {copy.simulator.perCreditSuffix}
                </dd>
              </div>
              <div className="border-[#D6D4CF] border-t pt-3 sm:col-span-2">
                <dt className="text-[#2B2B2B]/60 text-xs">{copy.simulator.selfHostLabel}</dt>
                <dd className="mt-1 flex items-center gap-1.5 font-medium text-[#E64B22] text-sm">
                  <Check className="h-4 w-4 shrink-0" weight="bold" />
                  {copy.simulator.selfHostValue}
                </dd>
              </div>
            </dl>
          </div>
        </section>

        <section aria-labelledby="comparison-table-title" className="mt-16">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <p className="font-medium text-[#E64B22] text-[11px] uppercase tracking-[0.2em]">
                {copy.table.eyebrow}
              </p>
              <h2
                className="mt-2 font-serif text-3xl text-[#2B2B2B] leading-tight"
                id="comparison-table-title"
              >
                {copy.table.title}
              </h2>
              <p className="mt-2 text-[#2B2B2B]/70 text-sm leading-6">{copy.table.description}</p>
            </div>

            <div className="w-full shrink-0 md:w-44">
              <MarketingSelect
                aria-label={copy.filters.supplierLabel}
                onValueChange={(value) => setSupplierFilter(value as "all" | UpstreamSupplier)}
                options={supplierOptions}
                value={supplierFilter}
              />
            </div>
          </div>

          <p className="mt-4 text-[#2B2B2B]/60 text-xs tabular-nums">
            {filteredRows.length} {copy.filters.countSuffix}
          </p>

          <div
            className="mt-4 overflow-x-auto rounded-2xl border border-[#D6D4CF] bg-white"
            data-testid="compare-pricing-table"
          >
            <table className="w-full min-w-[58rem] border-collapse text-left text-sm">
              <caption className="sr-only">{copy.table.caption}</caption>
              <thead>
                <tr className="border-[#D6D4CF] border-b bg-[#F6F5F2] text-[#2B2B2B]/60 text-xs uppercase tracking-[0.08em]">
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
                  <th className="px-4 py-3.5 font-medium text-[#2B2B2B]" scope="col">
                    {copy.table.headers.berryonCloud}
                  </th>
                  <th className="px-4 py-3.5 font-medium text-[#E64B22]" scope="col">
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
                    className="border-[#D6D4CF] border-b last:border-b-0 hover:bg-[#F6F5F2]/60"
                    key={row.id}
                  >
                    <td className="px-4 py-3.5 font-medium text-[#2B2B2B]">{row.model}</td>
                    <td className="px-4 py-3.5 text-[#2B2B2B]/65">{row.spec}</td>
                    <td className="px-4 py-3.5 text-[#2B2B2B]/65">{row.supplier}</td>
                    <td className="px-4 py-3.5 font-mono text-xs tabular-nums">
                      {formatUsd(row.supplierListUsd)}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs tabular-nums">
                      <div className="font-semibold">{formatUsd(row.berryonBilledUsd)}</div>
                      <div className="text-[#2B2B2B]/60">
                        {NUMBER_FORMAT.format(row.berryonCredits)}{" "}
                        {row.berryonCredits === 1
                          ? copy.table.creditSingular
                          : copy.table.creditPlural}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-medium text-[#E64B22] text-xs">
                      {copy.table.selfHostValue}
                    </td>
                    <td className="px-4 py-3.5 text-xs tabular-nums">
                      {row.lovartSummary ? (
                        <span>
                          {row.lovartSummary}{" "}
                          <span className="font-mono text-[#2B2B2B]/60">({row.lovartRatio})</span>
                        </span>
                      ) : (
                        <span className="text-[#2B2B2B]/60">{copy.table.notPublished}</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs tabular-nums">
                      {row.renoiseSummary ? (
                        <span>
                          {row.renoiseSummary}{" "}
                          <span className="font-mono text-[#2B2B2B]/60">({row.renoiseRatio})</span>
                        </span>
                      ) : (
                        <span className="text-[#2B2B2B]/60">{copy.table.notPublished}</span>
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
          className="mt-16 rounded-2xl border border-[#D6D4CF] bg-[#F6F5F2] p-6 sm:p-8"
          data-testid="where-competitors-win"
        >
          <div className="flex items-start gap-3">
            <Scales aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-[#E64B22]" />
            <div>
              <p className="font-medium text-[#E64B22] text-[11px] uppercase tracking-[0.2em]">
                {copy.competitorsWin.eyebrow}
              </p>
              <h2
                className="mt-2 font-serif text-2xl text-[#2B2B2B] sm:text-3xl"
                id="where-competitors-win-title"
              >
                {copy.competitorsWin.title}
              </h2>
              <p className="mt-3 max-w-3xl text-[#2B2B2B]/75 text-sm leading-7">
                {copy.competitorsWin.body}
              </p>
              <ul className="mt-5 space-y-2.5 text-sm leading-6">
                {copy.competitorsWin.points.map((point) => (
                  <li className="flex items-start gap-2.5 text-[#2B2B2B]/90" key={point}>
                    <Info aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-[#2B2B2B]/50" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="billing-paths-note-title"
          className="mt-6 rounded-2xl border border-[#D6D4CF] bg-white p-5 sm:p-6"
          data-testid="billing-paths-note"
        >
          <h2 className="font-semibold text-[#2B2B2B] text-sm" id="billing-paths-note-title">
            {copy.billingPathsNote.title}
          </h2>
          <p className="mt-1.5 max-w-4xl text-[#2B2B2B]/70 text-sm leading-6">
            {copy.billingPathsNote.body}
          </p>
        </section>

        <section className="mt-8 flex flex-wrap items-center gap-3">
          <Button
            asChild
            className="rounded-full bg-[#E64B22] text-white hover:bg-[#E64B22]/90"
            size="lg"
          >
            <Link to={ROUTES.HOME}>
              {copy.ctas.openCanvas}
              <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </Button>
          <Button asChild className="rounded-full" size="lg" variant="outline">
            <Link to={getLocalizedPublicPath("/pricing", locale)}>{copy.ctas.cloudPricing}</Link>
          </Button>
          <Button asChild className="rounded-full" size="lg" variant="outline">
            <a
              href="https://github.com/berryon-ai/berryon"
              rel="noopener noreferrer"
              target="_blank"
            >
              {copy.ctas.selfHostDocs}
              <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
            </a>
          </Button>
          <Button asChild className="rounded-full" size="lg" variant="ghost">
            <Link to={getLocalizedPublicPath("/enterprise", locale)}>{copy.ctas.enterprise}</Link>
          </Button>
        </section>

        <p className="mt-8 max-w-4xl text-[#2B2B2B]/60 text-xs leading-6">{copy.footnote}</p>
      </main>
      <PublicFooter locale={locale} />
    </div>
  );
}
