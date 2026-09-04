import { formatCount, formatCurrency } from "@/i18n/format";
import { BERRYON_EARLY_BIRD_DISCOUNT_PERCENT, type CreditPackage } from "@repo/shared";
import { useTranslation } from "react-i18next";

const STD_CREDITS_PER_IMAGE = 8;
const PREMIUM_CREDITS_PER_IMAGE = 16;

const PACKAGE_TAGLINE_KEY: Record<CreditPackage["id"], string> = {
  starter: "starterTagline",
  professional: "standardTagline",
  enterprise: "powerTagline",
};

type PackageCardProps = {
  pkg: CreditPackage;
  language: "zh-CN" | "en";
  checkoutPackageId: string | null;
  onPurchase: (pkg: CreditPackage) => void;
};

export function PackageCard({ pkg, language, checkoutPackageId, onPurchase }: PackageCardProps) {
  const { t } = useTranslation(["common", "public"]);
  const hasBonus = pkg.bonusPercent > 0;
  const isCheckingOut = checkoutPackageId === pkg.id;
  const isCheckoutBlocked = checkoutPackageId !== null && !isCheckingOut;
  const taglineKey = PACKAGE_TAGLINE_KEY[pkg.id];
  const tagline = t(`common:recharge.packageHelpers.${taglineKey}`);
  const imageHi = Math.floor(pkg.credits / STD_CREDITS_PER_IMAGE);
  const imageLo = Math.floor(pkg.credits / PREMIUM_CREDITS_PER_IMAGE);
  const displayName = t(`public:pricingPage.creditPackNames.${pkg.id}`);
  const pricePerHundredCredits = (pkg.price / pkg.credits) * 100;

  return (
    <article className="flex flex-col rounded-xl border border-border/60 bg-muted/20 p-4 transition-colors hover:bg-muted/30">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold tracking-tight text-foreground/85">{displayName}</h3>
          <p className="mt-0.5 text-[11px] text-muted-foreground">{tagline}</p>
        </div>
        {hasBonus ? (
          <span className="shrink-0 rounded-full border border-border/70 bg-background/60 px-2 py-1 text-[10px] font-medium text-muted-foreground">
            +{pkg.bonusPercent}% {t("common:recharge.bonusExtraLabel")}
          </span>
        ) : null}
      </header>

      <div className="mt-5">
        <p className="text-3xl font-semibold leading-none text-foreground/85 tabular-nums tracking-tight">
          {formatCount(pkg.credits, language)}
        </p>
        <p className="mt-1 text-[11px] text-muted-foreground">
          {t("common:recharge.packageHelpers.imageRange", {
            hi: imageHi,
            lo: imageLo,
          })}
        </p>
      </div>

      <div className="mt-auto border-t border-border/60 pt-5">
        <div className="flex flex-wrap items-end gap-x-2 gap-y-1">
          <span className="text-2xl font-semibold text-foreground/90 tabular-nums tracking-tight">
            {formatCurrency(pkg.price, pkg.currency, language)}
          </span>
          <span className="pb-0.5 text-xs text-muted-foreground line-through tabular-nums">
            {formatCurrency(pkg.listPrice, pkg.currency, language)}
          </span>
        </div>
        <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">
          {t("common:recharge.packageHelpers.unitPrice", {
            price: formatCurrency(pricePerHundredCredits, pkg.currency, language),
          })}
        </p>
        <p className="mt-2 text-[10px] text-muted-foreground/70">
          {t("public:pricingPage.badges.earlyBird", {
            percent: BERRYON_EARLY_BIRD_DISCOUNT_PERCENT,
          })}
        </p>
        <button
          type="button"
          disabled={isCheckoutBlocked || isCheckingOut}
          onClick={() => onPurchase(pkg)}
          className="mt-3 w-full rounded-md border border-border/70 bg-background/40 py-2 text-xs font-medium text-foreground/80 transition-colors hover:border-border hover:bg-background/70 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait disabled:opacity-70"
        >
          {isCheckingOut ? t("common:actions.processing") : t("common:recharge.buyNow")}
        </button>
      </div>
    </article>
  );
}
