import { formatCount, formatCurrency } from "@/i18n/format";
import { cn } from "@/lib/utils";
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
  index: number;
  language: "zh-CN" | "en";
  checkoutPackageId: string | null;
  onPurchase: (pkg: CreditPackage) => void;
};

export function PackageCard({
  pkg,
  index,
  language,
  checkoutPackageId,
  onPurchase,
}: PackageCardProps) {
  const { t } = useTranslation(["common", "public"]);
  const featured = pkg.popular;
  const hasBonus = pkg.bonusPercent > 0;
  const isCheckingOut = checkoutPackageId === pkg.id;
  const isCheckoutBlocked = checkoutPackageId !== null && !isCheckingOut;
  const taglineKey = PACKAGE_TAGLINE_KEY[pkg.id];
  const tagline = t(`common:recharge.packageHelpers.${taglineKey}`);
  const imageHi = Math.floor(pkg.credits / STD_CREDITS_PER_IMAGE);
  const imageLo = Math.floor(pkg.credits / PREMIUM_CREDITS_PER_IMAGE);
  const displayName = t(`public:pricingPage.creditPackNames.${pkg.id}`);

  return (
    <article
      className={cn(
        "relative flex flex-col rounded-xl p-5 transition-colors",
        featured
          ? "border border-primary/45 bg-gradient-to-b from-muted/40 to-card shadow-[0_0_0_1px_hsl(var(--primary)/0.08),0_24px_48px_-16px_rgba(0,0,0,0.6)]"
          : "border border-border bg-muted/40 hover:border-border/80",
      )}
    >
      {hasBonus ? (
        <BonusStamp percent={pkg.bonusPercent} variant={featured ? "primary" : "outline"} />
      ) : null}

      <header>
        <p className="font-serif text-2xl italic leading-none text-muted-foreground">
          {String(index).padStart(2, "0")}
        </p>
        <h3 className={cn("mt-3 text-sm tracking-tight", featured ? "font-bold" : "font-semibold")}>
          {displayName}
          {featured ? (
            <span className="ml-1.5 text-[10px] font-bold uppercase tracking-widest text-primary">
              {t("common:recharge.recommendedTag")}
            </span>
          ) : null}
        </h3>
        <p className="mt-0.5 text-[11px] text-muted-foreground">{tagline}</p>
      </header>

      <div className="mt-6">
        <p
          className={cn(
            "font-bold tabular-nums tracking-tight leading-[0.94]",
            featured ? "text-5xl text-foreground" : "text-4xl",
          )}
        >
          {formatCount(pkg.credits, language)}
        </p>
        <p className="mt-1 text-[11px] text-muted-foreground">
          {t("common:recharge.packageHelpers.imageRange", {
            hi: imageHi,
            lo: imageLo,
          })}
        </p>
      </div>

      <div
        className={cn("mt-auto pt-6 border-t", featured ? "border-primary/25" : "border-border")}
      >
        <div className="flex min-h-12 flex-wrap items-end gap-x-2 gap-y-1">
          <span className="text-2xl font-bold tabular-nums tracking-tight">
            {formatCurrency(pkg.price, pkg.currency, language)}
          </span>
          <span className="pb-0.5 text-xs tabular-nums text-muted-foreground line-through">
            {formatCurrency(pkg.listPrice, pkg.currency, language)}
          </span>
        </div>
        <span className="mt-2 inline-flex rounded-full border border-primary/30 bg-primary/10 px-2 py-1 text-[10px] font-semibold text-primary">
          {t("public:pricingPage.badges.earlyBird", {
            percent: BERRYON_EARLY_BIRD_DISCOUNT_PERCENT,
          })}
        </span>
        <button
          type="button"
          disabled={isCheckoutBlocked || isCheckingOut}
          onClick={() => onPurchase(pkg)}
          className={cn(
            "mt-3 w-full rounded-md text-xs transition-colors",
            featured
              ? "bg-foreground py-2.5 font-semibold text-background"
              : "border border-border bg-transparent py-2 font-medium text-foreground",
            "disabled:cursor-wait disabled:opacity-70",
          )}
        >
          {isCheckingOut ? t("common:actions.processing") : t("common:recharge.buyNow")}
        </button>
      </div>
    </article>
  );
}

type BonusStampProps = {
  percent: number;
  variant: "primary" | "outline";
};

function BonusStamp({ percent, variant }: BonusStampProps) {
  const { t } = useTranslation("common");
  const isPrimary = variant === "primary";

  return (
    <div
      className={cn(
        "absolute -top-5 -right-5 z-10 flex h-[76px] w-[76px] flex-col items-center justify-center rounded-full text-center font-extrabold leading-none",
        isPrimary ? "rotate-[8deg]" : "-rotate-[7deg]",
        isPrimary
          ? [
              "bg-primary text-primary-foreground",
              "shadow-[0_0_0_3px_hsl(var(--background)),0_0_0_4px_hsl(var(--primary)/0.5),0_8px_24px_-4px_hsl(var(--primary)/0.45),0_4px_10px_-2px_hsl(var(--background)/0.6),inset_0_1px_0_rgba(255,255,255,0.45),inset_0_-2px_4px_rgba(0,0,0,0.08)]",
            ]
          : [
              "border-[1.5px] border-primary/60 bg-muted text-foreground",
              "shadow-[0_0_0_3px_hsl(var(--background)),0_6px_16px_-4px_hsl(var(--background)/0.5),inset_0_1px_0_hsl(var(--primary)/0.1)]",
            ],
      )}
    >
      <span className="text-[8px] font-extrabold uppercase tracking-[0.14em] opacity-85">
        {t("recharge.bonusLabel")}
      </span>
      <span
        className={cn(
          "my-0.5 text-lg font-extrabold tracking-tight",
          isPrimary ? "" : "text-primary",
        )}
      >
        +{percent}%
      </span>
      <span className="text-[8px] font-extrabold uppercase tracking-[0.14em] opacity-85">
        {t("recharge.bonusExtraLabel")}
      </span>
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-[5px] rounded-full border-[1.5px] border-dashed",
          isPrimary ? "border-primary-foreground/45" : "border-primary/35",
        )}
      />
    </div>
  );
}
