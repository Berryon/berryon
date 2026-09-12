import type { BerryonSubscriptionPlan, SubscriptionBillingInterval } from "@repo/shared";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { ROUTES } from "@/lib/routes";
import { openRechargeDialog } from "@/stores/use-recharge-store";
import { useSubscriptionStore } from "@/stores/use-subscription-store";
import { trackCheckoutEvent } from "../../../marketing/lib/marketing-analytics";
import { PlanMatrix } from "./subscription-dialog-comparison";
import { SubscriptionFaq } from "./subscription-faq";
import { SubscriptionPlanChooser } from "./subscription-plan-chooser";
import {
  DEFAULT_PRO_CAPACITY_PLAN_ID,
  isProCapacityPlanId,
  type ProCapacityPlanId,
} from "./subscription-plan-presentation";

type PaidSubscriptionPlan = BerryonSubscriptionPlan;

export function SubscriptionDialog() {
  const { isOpen, close, preferredPlanId, preferredBillingInterval } = useSubscriptionStore();
  const { t } = useTranslation("common");
  const handleOpenRecharge = () => {
    close();
    openRechargeDialog();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && close()}>
      <DialogContent
        className="max-h-[94vh] w-[calc(100vw-1rem)] max-w-[1240px] overflow-hidden border-white/10 bg-[#050506] p-0 text-foreground shadow-[0_44px_140px_rgba(0,0,0,0.76)] sm:w-[min(98vw,1240px)] sm:max-w-[1240px]"
        style={{ zIndex: 600 }}
        srTitle={t("subscription.title")}
        srDescription={t("subscription.subtitle")}
      >
        <SubscriptionPricingContent
          preferredPlanId={preferredPlanId}
          preferredBillingInterval={preferredBillingInterval}
          onBeforeNavigate={close}
          onOpenRecharge={handleOpenRecharge}
        />
      </DialogContent>
    </Dialog>
  );
}

type SubscriptionPricingContentProps = {
  plansOnly?: boolean;
  preferredPlanId?: BerryonSubscriptionPlan["id"];
  preferredBillingInterval?: SubscriptionBillingInterval;
  onBeforeNavigate?: () => void;
  onOpenRecharge: () => void;
};

export function SubscriptionPricingContent({
  plansOnly = false,
  preferredPlanId = DEFAULT_PRO_CAPACITY_PLAN_ID,
  preferredBillingInterval = "monthly",
  onBeforeNavigate,
  onOpenRecharge,
}: SubscriptionPricingContentProps) {
  const { data: session } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation("common");
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const [billingInterval, setBillingInterval] =
    useState<SubscriptionBillingInterval>(preferredBillingInterval);
  const [selectedProPlanId, setSelectedProPlanId] = useState<ProCapacityPlanId>(
    isProCapacityPlanId(preferredPlanId) ? preferredPlanId : DEFAULT_PRO_CAPACITY_PLAN_ID,
  );
  const [checkoutPlanId, setCheckoutPlanId] = useState<string | null>(null);

  useEffect(() => {
    setBillingInterval(preferredBillingInterval);
    if (isProCapacityPlanId(preferredPlanId)) {
      setSelectedProPlanId(preferredPlanId);
    }
  }, [preferredBillingInterval, preferredPlanId]);

  const handleStartSubscription = async (plan: PaidSubscriptionPlan) => {
    if (checkoutPlanId) return;

    if (!session) {
      const loginReturnLocation =
        location.pathname === ROUTES.LOGIN
          ? { pathname: ROUTES.HOME, search: "", hash: "" }
          : location;
      onBeforeNavigate?.();
      navigate(ROUTES.LOGIN, { state: { from: loginReturnLocation } });
      return;
    }

    setCheckoutPlanId(plan.id);
    try {
      const returnPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      const response = await api.api.checkout.subscription.$post({
        json: {
          tier: plan.tier,
          interval: billingInterval,
          returnPath: returnPath.startsWith("/") ? returnPath : "/",
        },
      });
      const json = await response.json();
      if (!json.success) {
        throw new Error(json.error?.message || t("subscription.checkoutFailed"));
      }
      trackCheckoutEvent("checkout_started", {
        checkout_kind: "subscription",
        item_id: plan.id,
        billing_interval: billingInterval,
      });
      onBeforeNavigate?.();
      window.location.assign(json.data.checkoutUrl);
    } catch (error) {
      setCheckoutPlanId(null);
      toast.error(error instanceof Error ? error.message : t("subscription.checkoutFailed"));
    }
  };

  const planChooser = (
    <SubscriptionPlanChooser
      billingInterval={billingInterval}
      selectedProPlanId={selectedProPlanId}
      onBillingIntervalChange={setBillingInterval}
      onProPlanChange={setSelectedProPlanId}
      onPaidCta={handleStartSubscription}
      checkoutPlanId={checkoutPlanId}
    />
  );

  if (plansOnly) return planChooser;

  return (
    <div
      className="subscription-pricing dark overflow-hidden rounded-2xl border border-[var(--subscription-border,rgb(255_255_255/0.1))] bg-[var(--subscription-background,#050506)] text-foreground"
      style={{
        background:
          "var(--subscription-background, linear-gradient(180deg, rgba(255,255,255,0.035) 0%, rgba(255,255,255,0.012) 24%, rgba(5,5,6,1) 58%), #050506)",
      }}
    >
      <div className="space-y-8 px-5 pt-5 pb-6 sm:px-8 sm:pt-6 lg:px-10">
        <section aria-label={t("subscription.sections.plans.title")}>{planChooser}</section>
        <section className="space-y-4">
          <SectionHeading
            eyebrow={t("subscription.sections.planMatrix.eyebrow")}
            title={t("subscription.sections.planMatrix.title")}
            subtitle={t("subscription.sections.planMatrix.subtitle")}
          />
          <PlanMatrix language={language} billingInterval={billingInterval} />
        </section>
        <SubscriptionFaq />
      </div>

      <footer className="flex flex-col gap-3 border-t border-[var(--subscription-border,rgb(255_255_255/0.1))] bg-[var(--subscription-subtle,rgb(0_0_0/0.2))] px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10">
        <p className="text-xs leading-relaxed text-[color:var(--subscription-muted,hsl(var(--foreground)/0.5))]">
          {t("subscription.footerNote")}
        </p>
        <button
          type="button"
          onClick={onOpenRecharge}
          className="inline-flex min-h-9 items-center justify-center px-1 text-sm font-medium text-[color:var(--subscription-link,var(--color-blue-400))] underline decoration-[var(--subscription-link,color-mix(in_oklab,var(--color-blue-400)_55%,transparent))] underline-offset-4 transition-colors hover:text-[color:var(--subscription-link-hover,var(--color-blue-300))] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t("subscription.topUpCta")}
        </button>
      </footer>
    </div>
  );
}

function SectionHeading({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[color:var(--subscription-muted,rgb(255_255_255/0.45))]">
          {eyebrow}
        </div>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-foreground">{title}</h2>
      </div>
      <p className="max-w-xl text-sm leading-6 text-[color:var(--subscription-muted,hsl(var(--foreground)/0.6))]">
        {subtitle}
      </p>
    </div>
  );
}
