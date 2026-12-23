import { LockKeyIcon } from "@phosphor-icons/react";
import {
  BERRYON_MAX_TOPUP_USD,
  BERRYON_MIN_TOPUP_USD,
  calculateTopUpChargeUsd,
  formatBalanceUsd,
  isValidTopUpAmountUsd,
} from "@repo/shared";
import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import { Skeleton } from "@/components/common/berryon-loader";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useUserMe } from "@/hooks/use-user-me";
import { api } from "@/lib/api";
import { getCurrentUserId, useSession } from "@/lib/auth-client";
import { getCheckoutReturnPath } from "@/lib/checkout-return";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import {
  type FirstCreationDialogAction,
  trackCheckoutEvent,
  trackFirstCreationEvent,
} from "@/site/lib/marketing-analytics";
import { useRechargeStore } from "@/stores/use-recharge-store";
import { readPricingDraft, rechargeLoginReturn } from "./recharge-login";

const FAQ_KEYS = ["paymentMethods", "refund", "expire", "failure", "delivery", "pricing"] as const;

export const TOPUP_PRESETS_USD = [10, 25, 50, 100] as const;

function getRechargeCopy(reason?: string) {
  if (reason === "first_creation") {
    return { title: "recharge.titleFirstPurchase", subtitle: "recharge.subtitleFirstPurchase" };
  }
  if (reason === "insufficient_balance") {
    return { title: "recharge.titleInsufficient", subtitle: "recharge.subtitleInsufficient" };
  }
  return { title: "recharge.title", subtitle: "recharge.subtitle" };
}

function formatUsd(value: number) {
  return `$${value.toFixed(2)}`;
}

function formatMinUsd(value: number) {
  return Number.isInteger(value) ? `$${value}` : formatUsd(value);
}

function matchPresetUsd(amountUsd: number): number | null {
  return TOPUP_PRESETS_USD.find((preset) => preset === amountUsd) ?? null;
}

export function RechargeDialog() {
  const { isOpen, reason, close, firstCreationAnalytics } = useRechargeStore();
  const { t } = useTranslation("common");
  const copy = getRechargeCopy(reason);
  const trackAction = (action: FirstCreationDialogAction) => {
    const context = useRechargeStore
      .getState()
      .recordFirstCreationAction(action, getCurrentUserId(), firstCreationAnalytics);
    if (context) trackFirstCreationEvent(action, context);
  };
  const handleDismiss = () => {
    trackAction("dismiss");
    close();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleDismiss()}>
      <DialogContent
        onOpenAutoFocus={() => trackAction("shown")}
        style={{ zIndex: 600 }}
        className={cn(
          "max-h-[92vh] overflow-y-auto border-border/60 bg-card p-0 sm:max-w-3xl",
          "[background:radial-gradient(120%_60%_at_50%_-10%,hsl(var(--primary)/0.04),transparent_70%),hsl(var(--card))]",
        )}
        srTitle={t(copy.title)}
        srDescription={t(copy.subtitle)}
      >
        <RechargePricingContent
          reason={reason}
          onBeforeNavigate={close}
          onTopUpChoice={() => trackAction("credits")}
        />
      </DialogContent>
    </Dialog>
  );
}

type RechargePricingContentProps = {
  isActive?: boolean;
  reason?: string;
  onBeforeNavigate?: () => void;
  onTopUpChoice?: () => void;
};

export function RechargePricingContent({
  isActive = true,
  reason,
  onBeforeNavigate,
  onTopUpChoice,
}: RechargePricingContentProps) {
  const { t } = useTranslation(["common", "public"]);
  const { data: session } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const amountInputId = useId();
  const customHintId = useId();
  const [selectedPreset, setSelectedPreset] = useState<number | null>(TOPUP_PRESETS_USD[0]);
  const [customAmountText, setCustomAmountText] = useState("");
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const isAuthenticated = Boolean(session);
  const copy = getRechargeCopy(reason);
  const trimmedCustomAmount = customAmountText.trim();
  const isCustomActive = trimmedCustomAmount !== "";
  const customAmountUsd = isCustomActive ? Number(trimmedCustomAmount) : Number.NaN;
  const customInvalid = isCustomActive && !isValidTopUpAmountUsd(customAmountUsd);
  const activeAmountUsd = isCustomActive ? customAmountUsd : selectedPreset;
  const amountValid = activeAmountUsd !== null && isValidTopUpAmountUsd(activeAmountUsd);
  const charge = amountValid ? calculateTopUpChargeUsd(activeAmountUsd) : null;

  const { data: userData, isPending: balancePending } = useUserMe({ enabled: isActive });

  useEffect(() => {
    if (!isActive) setIsCheckingOut(false);
  }, [isActive]);

  // Pricing is prerendered. Restore only after hydration, then remove the transient
  // parameter before the user reviews the amount and clicks to start checkout.
  useEffect(() => {
    const draft = readPricingDraft(location);
    if (!draft) return;
    if (draft.amountText) {
      const matchedPreset = matchPresetUsd(Number(draft.amountText));
      if (matchedPreset !== null) {
        setSelectedPreset(matchedPreset);
        setCustomAmountText("");
      } else {
        setSelectedPreset(null);
        setCustomAmountText(draft.amountText);
      }
    }
    navigate(draft.cleanLocation, {
      replace: true,
      state: location.state,
      preventScrollReset: true,
    });
  }, [location, navigate]);

  const handleSelectPreset = (preset: number) => {
    setSelectedPreset(preset);
    setCustomAmountText("");
  };

  const handleCustomAmountChange = (value: string) => {
    setCustomAmountText(value);
    if (value.trim() !== "") {
      setSelectedPreset(null);
    }
  };

  const handleCheckout = async () => {
    if (isCheckingOut || !charge) return;
    onTopUpChoice?.();

    if (!session) {
      const loginReturnLocation = rechargeLoginReturn(location, charge.balanceUsd);
      onBeforeNavigate?.();
      navigate(ROUTES.LOGIN, { state: { from: loginReturnLocation } });
      return;
    }

    setIsCheckingOut(true);
    try {
      const response = await api.api.checkout.$post({
        json: {
          amountUsd: charge.balanceUsd,
          returnPath: getCheckoutReturnPath(window.location),
        },
      });
      const json = await response.json();
      if (!json.success) {
        throw new Error(json.error?.message || t("common:errors.checkoutFailed"));
      }
      trackCheckoutEvent("checkout_started", {
        checkout_kind: "balance_topup",
        item_id: "balance_topup",
        value: charge.balanceUsd,
      });
      window.location.assign(json.data.checkoutUrl);
    } catch (error) {
      setIsCheckingOut(false);
      toast.error(error instanceof Error ? error.message : t("common:errors.checkoutFailed"));
    }
  };

  return (
    <div>
      <header className="space-y-0 px-7 pt-7 pb-5 sm:px-8">
        <div className="flex items-start justify-between gap-6">
          <div>
            <p className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">
              {t("common:recharge.eyebrow")}
            </p>
            <h2 className="mt-2 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
              {t(`common:${copy.title}`)}
            </h2>
            <p className="mt-3 max-w-lg text-sm leading-6 text-muted-foreground">
              {t(`common:${copy.subtitle}`)}
            </p>
          </div>
          {isAuthenticated && (
            <div className="min-w-20 shrink-0 text-right">
              <p className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">
                {t("common:recharge.balanceLabel")}
              </p>
              <p className="mt-2 text-3xl font-bold tabular-nums tracking-tight text-primary">
                {balancePending && (
                  <Skeleton
                    as="span"
                    aria-hidden="false"
                    role="status"
                    aria-label={t("common:status.loading")}
                    aria-busy="true"
                    className="inline-block h-9 w-20 rounded align-top"
                  />
                )}
                {!balancePending &&
                  (userData?.balanceMicroUsd == null
                    ? "—"
                    : formatBalanceUsd(userData.balanceMicroUsd))}
              </p>
            </div>
          )}
        </div>
      </header>

      <section className="px-7 pt-2 sm:px-8">
        <h2 className="text-sm font-semibold text-foreground/85">
          {t("common:recharge.amountTitle")}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          {t("common:recharge.amountDescription")}
        </p>
        <fieldset
          className="m-0 mt-3 grid min-w-0 grid-cols-2 gap-2.5 border-0 p-0 sm:grid-cols-4"
          aria-label={t("common:recharge.presetsLabel")}
        >
          {TOPUP_PRESETS_USD.map((preset) => {
            const isSelected = !isCustomActive && selectedPreset === preset;
            return (
              <button
                key={preset}
                type="button"
                aria-pressed={isSelected}
                onClick={() => handleSelectPreset(preset)}
                className={cn(
                  "flex h-14 items-center justify-center rounded-xl border px-4 text-base font-semibold tabular-nums transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                  isSelected
                    ? "border-primary bg-primary/10 text-foreground ring-1 ring-primary/30"
                    : "border-border bg-background/60 text-foreground/85 hover:bg-muted/60",
                )}
              >
                {formatUsd(preset)}
              </button>
            );
          })}
        </fieldset>

        <div className="mt-4">
          <label htmlFor={amountInputId} className="block text-xs font-medium text-foreground/85">
            {t("common:recharge.customAmountLabel")}
          </label>
          <div className="relative mt-2 max-w-xs">
            <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm text-muted-foreground">
              $
            </span>
            <input
              id={amountInputId}
              type="number"
              inputMode="decimal"
              min={BERRYON_MIN_TOPUP_USD}
              max={BERRYON_MAX_TOPUP_USD}
              step="0.01"
              placeholder={t("common:recharge.customAmountPlaceholder")}
              value={customAmountText}
              onChange={(event) => handleCustomAmountChange(event.target.value)}
              aria-describedby={customHintId}
              aria-invalid={customInvalid}
              className={cn(
                "h-10 w-full rounded-lg border bg-background pr-3 pl-7 text-sm tabular-nums transition-colors placeholder:text-muted-foreground/70 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive",
                isCustomActive && !customInvalid
                  ? "border-primary ring-1 ring-primary/30"
                  : "border-border",
              )}
            />
          </div>
          {customInvalid ? (
            <p id={customHintId} className="mt-1.5 text-xs text-destructive" role="alert">
              {t("common:recharge.amountInvalid", {
                min: formatUsd(BERRYON_MIN_TOPUP_USD),
                max: formatUsd(BERRYON_MAX_TOPUP_USD),
              })}
            </p>
          ) : (
            <p id={customHintId} className="mt-1.5 text-xs text-muted-foreground">
              {t("common:recharge.customAmountHint", {
                min: formatMinUsd(BERRYON_MIN_TOPUP_USD),
              })}
            </p>
          )}
        </div>

        {charge ? (
          <p className="mt-4 rounded-xl border border-border bg-muted/25 px-5 py-3 text-sm text-muted-foreground">
            {t("common:recharge.noFeeNote", { total: formatUsd(charge.totalChargeUsd) })}
          </p>
        ) : null}

        <button
          type="button"
          onClick={() => void handleCheckout()}
          disabled={!charge || isCheckingOut}
          className="mt-4 inline-flex h-11 w-full items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
        >
          {isCheckingOut
            ? t("common:recharge.redirecting")
            : charge
              ? t("common:recharge.payCta", { total: formatUsd(charge.totalChargeUsd) })
              : t("common:recharge.payCtaDisabled")}
        </button>
      </section>

      <RechargeTrustStrip />

      <section className="mx-7 mt-5 mb-7 rounded-xl border border-border sm:mx-8">
        <header className="flex items-center justify-between px-5 py-3">
          <p className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
            {t("common:recharge.faqTitle")}
          </p>
          <p className="text-[10px] text-muted-foreground/70">
            {t("common:recharge.faqExpandHint")}
          </p>
        </header>
        <div className="border-t border-border">
          <Accordion type="single" collapsible className="w-full">
            {FAQ_KEYS.map((key) => (
              <AccordionItem
                key={key}
                value={key}
                className="border-b border-border last:border-b-0"
              >
                <AccordionTrigger className="px-5 py-3 text-xs hover:no-underline data-[state=open]:bg-muted/30">
                  {t(`common:recharge.faq.${key}Q`)}
                </AccordionTrigger>
                <AccordionContent className="max-w-2xl px-5 pb-3 text-xs leading-relaxed text-muted-foreground">
                  {t(`common:recharge.faq.${key}A`)}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>
    </div>
  );
}

function RechargeTrustStrip() {
  const { t } = useTranslation("common");

  return (
    <section className="mx-7 mt-5 overflow-hidden rounded-xl border border-border bg-muted/25 sm:mx-8">
      <div className="grid gap-0 sm:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0 border-b border-border px-5 py-4 sm:border-r sm:border-b-0">
          <p className="text-[11px] font-medium text-foreground">
            {t("common:recharge.scopeLabel")}
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
            {t("common:recharge.scopeText")}
          </p>
        </div>

        <div className="flex items-center gap-3 px-5 py-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-background">
            <LockKeyIcon size={17} weight="bold" aria-hidden />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <StripeWordmark className="h-4 w-auto text-foreground" />
              <span className="text-[11px] font-medium text-foreground">
                {t("common:recharge.securePaymentLabel")}
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              {t("common:recharge.securePaymentText")}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function StripeWordmark({ className }: { className?: string }) {
  return (
    <svg viewBox="54 36 360.02 149.84" className={className} role="img" aria-label="Stripe">
      <path
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M414,113.4c0-25.6-12.4-45.8-36.1-45.8c-23.8,0-38.2,20.2-38.2,45.6c0,30.1,17,45.3,41.4,45.3c11.9,0,20.9-2.7,27.7-6.5v-20c-6.8,3.4-14.6,5.5-24.5,5.5c-9.7,0-18.3-3.4-19.4-15.2h48.9C413.8,121,414,115.8,414,113.4z M364.6,103.9c0-11.3,6.9-16,13.2-16c6.1,0,12.6,4.7,12.6,16H364.6z M301.1,67.6c-9.8,0-16.1,4.6-19.6,7.8l-1.3-6.2h-22v116.6l25-5.3l0.1-28.3c3.6,2.6,8.9,6.3,17.7,6.3c17.9,0,34.2-14.4,34.2-46.1C335.1,83.4,318.6,67.6,301.1,67.6z M295.1,136.5c-5.9,0-9.4-2.1-11.8-4.7l-0.1-37.1c2.6-2.9,6.2-4.9,11.9-4.9c9.1,0,15.4,10.2,15.4,23.3C310.5,126.5,304.3,136.5,295.1,136.5z M223.8,61.7l25.1-5.4V36l-25.1,5.3V61.7z M223.8,69.3h25.1v87.5h-25.1V69.3z M196.9,76.7l-1.6-7.4h-21.6v87.5h25V97.5c5.9-7.7,15.9-6.3,19-5.2v-23C214.5,68.1,202.8,65.9,196.9,76.7z M146.9,47.6l-24.4,5.2l-0.1,80.1c0,14.8,11.1,25.7,25.9,25.7c8.2,0,14.2-1.5,17.5-3.3V135c-3.2,1.3-19,5.9-19-8.9V90.6h19V69.3h-19L146.9,47.6z M79.3,94.7c0-3.9,3.2-5.4,8.5-5.4c7.6,0,17.2,2.3,24.8,6.4V72.2c-8.3-3.3-16.5-4.6-24.8-4.6C67.5,67.6,54,78.2,54,95.9c0,27.6,38,23.2,38,35.1c0,4.6-4,6.1-9.6,6.1c-8.3,0-18.9-3.4-27.3-8v23.8c9.3,4,18.7,5.7,27.3,5.7c20.8,0,35.1-10.3,35.1-28.2C117.4,100.6,79.3,105.9,79.3,94.7z"
      />
    </svg>
  );
}
