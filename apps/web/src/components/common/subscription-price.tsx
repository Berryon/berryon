import { formatCount } from "@/i18n/format";

export type SubscriptionPriceLanguage = "zh-CN" | "en";

export function formatPlanPrice(priceUsd: number, language: SubscriptionPriceLanguage) {
  return `$${formatCount(priceUsd, language)}`;
}

function getGlyphWidth(glyph: string) {
  if (glyph === ",") return "w-[0.34em]";
  return "w-[0.62em]";
}

function RollingPriceGlyphs({ value }: { value: string }) {
  return (
    <span className="inline-flex overflow-hidden align-baseline tabular-nums" aria-hidden>
      {Array.from(value).map((glyph, index) => (
        <span
          key={`${value}-${index}-${glyph}`}
          className={`inline-block overflow-hidden leading-none ${getGlyphWidth(glyph)}`}
        >
          <span className="berryon-price-roll-char block text-center">{glyph}</span>
        </span>
      ))}
    </span>
  );
}

export function PriceAmount({
  priceUsd,
  language,
}: {
  priceUsd: number;
  language: SubscriptionPriceLanguage;
}) {
  const value = formatCount(priceUsd, language);
  const label = `$${value}`;

  return (
    <span className="inline-flex items-baseline font-semibold leading-none tracking-tight">
      <span className="sr-only">{label}</span>
      <span aria-hidden>$</span>
      <RollingPriceGlyphs value={value} />
    </span>
  );
}
