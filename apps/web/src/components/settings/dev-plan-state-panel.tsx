import { PlanBadge } from "@/components/layout/plan-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCount } from "@/i18n/format";
import { adminQueryKeys } from "@/lib/admin-query-cache";
import { api } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { CheckCircle, Flask, Lightning, WarningCircle } from "@phosphor-icons/react";
import {
  DAILY_GRANT_CREDITS,
  type DevPlanBalancePreset,
  type DevPlanScenario,
  PLAN_TIERS,
  type PlanTier,
  type SubscriptionBillingInterval,
  type SubscriptionStatus,
  getPlanEntitlements,
} from "@repo/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

const PLAN_OPTIONS = PLAN_TIERS;
const SCENARIO_OPTIONS = ["active", "canceling", "past_due"] as const;
const BALANCE_OPTIONS = ["empty", "half", "full"] as const;
const BILLING_INTERVAL_OPTIONS = ["monthly", "annual"] as const;

type BillingUserData = {
  credits: number;
  dailyBalance: number;
  subscriptionBalance: number;
  permanentBalance: number;
  plan: {
    tier: PlanTier;
    effectiveTier: PlanTier;
    subscriptionStatus: SubscriptionStatus;
    billingInterval: SubscriptionBillingInterval | null;
    cancelAtPeriodEnd: boolean;
  };
};

function getScenarioFromUser(userData: BillingUserData | undefined): DevPlanScenario {
  if (userData?.plan.subscriptionStatus === "past_due") return "past_due";
  if (userData?.plan.cancelAtPeriodEnd) return "canceling";
  return "active";
}

function getPresetBalance(max: number, preset: DevPlanBalancePreset) {
  switch (preset) {
    case "empty":
      return 0;
    case "half":
      return Math.floor(max / 2);
    case "full":
      return max;
  }
}

function getPreviewSubscriptionBalance(
  tier: PlanTier,
  scenario: DevPlanScenario,
  preset: DevPlanBalancePreset,
) {
  if (tier === "free" || scenario === "past_due") return 0;
  return getPresetBalance(getPlanEntitlements(tier).monthlyCredits, preset);
}

export function DevPlanStatePanel({
  userData,
  language,
}: {
  userData?: BillingUserData;
  language: "zh-CN" | "en";
}) {
  const { t } = useTranslation(["settings", "common"]);
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const userId = session?.user.id;
  const isDevEnvironment = import.meta.env.DEV || import.meta.env.MODE === "test";
  const [tier, setTier] = useState<PlanTier>(userData?.plan.tier ?? "free");
  const [scenario, setScenario] = useState<DevPlanScenario>(getScenarioFromUser(userData));
  const [balancePreset, setBalancePreset] = useState<DevPlanBalancePreset>("full");
  const [billingInterval, setBillingInterval] = useState<SubscriptionBillingInterval>(
    userData?.plan.billingInterval ?? "monthly",
  );

  const { data: adminCheck, isLoading: isLoadingAdmin } = useQuery({
    queryKey: adminQueryKeys.check(userId),
    enabled: isDevEnvironment && Boolean(userId),
    retry: false,
    queryFn: async () => {
      const res = await api.api.admin.check.$get();
      const json = await res.json();
      if (!json.success) return { isAdmin: false };
      return json.data;
    },
  });

  useEffect(() => {
    if (!userData) return;
    setTier(userData.plan.tier);
    setScenario(getScenarioFromUser(userData));
    setBillingInterval(userData.plan.billingInterval ?? "monthly");
  }, [userData]);

  const mutation = useMutation({
    mutationFn: async () => {
      const res = await api.api.dev["plan-state"].$post({
        json: {
          tier,
          scenario,
          balancePreset,
          billingInterval,
        },
      });
      const json = await res.json();
      if (!json.success) throw new Error(t("settings:billing.devPlanPanel.applyFailed"));
      return json.data;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["user", "me"] }),
        queryClient.invalidateQueries({ queryKey: ["orders"] }),
      ]);
      toast.success(t("settings:billing.devPlanPanel.applySuccess"));
    },
    onError: () => {
      toast.error(t("settings:billing.devPlanPanel.applyFailed"));
    },
  });

  const isPaidTier = tier !== "free";
  const previewDailyBalance = getPresetBalance(DAILY_GRANT_CREDITS, balancePreset);
  const previewSubscriptionBalance = getPreviewSubscriptionBalance(tier, scenario, balancePreset);
  const previewTotal = previewDailyBalance + previewSubscriptionBalance;
  const currentSummary = useMemo(() => {
    if (!userData) return t("settings:billing.devPlanPanel.noUser");
    return t("settings:billing.devPlanPanel.currentSummary", {
      plan: userData.plan.tier.toUpperCase(),
      status: t(`settings:billing.subscriptionStatuses.${userData.plan.subscriptionStatus}`),
      credits: formatCount(userData.credits, language),
    });
  }, [language, t, userData]);

  if (!isDevEnvironment || isLoadingAdmin || !adminCheck?.isAdmin) return null;

  return (
    <section
      data-testid="dev-plan-state-panel"
      className="rounded-xl border border-border/60 bg-card/35 p-4 shadow-[0_1px_0_hsl(var(--background)/0.5)_inset]"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <Flask className="h-3.5 w-3.5 text-primary" weight="fill" />
            {t("settings:billing.devPlanPanel.eyebrow")}
          </div>
          <h3 className="text-sm font-semibold text-foreground">
            {t("settings:billing.devPlanPanel.title")}
          </h3>
          <p className="max-w-2xl text-xs leading-5 text-muted-foreground">
            {t("settings:billing.devPlanPanel.description")}
          </p>
        </div>
        <Badge variant="outline" className="gap-1.5 border-primary/25 text-primary">
          <WarningCircle className="h-3.5 w-3.5" />
          {t("settings:billing.devPlanPanel.localOnly")}
        </Badge>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_220px]">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t("settings:billing.devPlanPanel.plan")}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {PLAN_OPTIONS.map((option) => (
                <Button
                  key={option}
                  type="button"
                  variant={tier === option ? "default" : "outline"}
                  aria-pressed={tier === option}
                  data-testid={`dev-plan-tier-${option}`}
                  className="h-9 justify-start gap-2 rounded-lg px-2.5 text-xs"
                  onClick={() => {
                    setTier(option);
                    if (option === "free") setScenario("active");
                  }}
                >
                  <PlanBadge tier={option} />
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t("settings:billing.devPlanPanel.state")}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {SCENARIO_OPTIONS.map((option) => (
                <Button
                  key={option}
                  type="button"
                  variant={scenario === option ? "default" : "outline"}
                  aria-pressed={scenario === option}
                  data-testid={`dev-plan-scenario-${option}`}
                  disabled={!isPaidTier}
                  className="h-9 rounded-lg px-2 text-xs"
                  onClick={() => setScenario(option)}
                >
                  {t(`settings:billing.devPlanPanel.scenarios.${option}`)}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t("settings:billing.devPlanPanel.balance")}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {BALANCE_OPTIONS.map((option) => (
                <Button
                  key={option}
                  type="button"
                  variant={balancePreset === option ? "default" : "outline"}
                  aria-pressed={balancePreset === option}
                  data-testid={`dev-plan-balance-${option}`}
                  className="h-9 rounded-lg px-2 text-xs"
                  onClick={() => setBalancePreset(option)}
                >
                  {t(`settings:billing.devPlanPanel.balances.${option}`)}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t("settings:billing.devPlanPanel.interval")}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {BILLING_INTERVAL_OPTIONS.map((option) => (
                <Button
                  key={option}
                  type="button"
                  variant={billingInterval === option ? "default" : "outline"}
                  aria-pressed={billingInterval === option}
                  data-testid={`dev-plan-interval-${option}`}
                  disabled={!isPaidTier}
                  className="h-9 rounded-lg px-2 text-xs"
                  onClick={() => setBillingInterval(option)}
                >
                  {t(`common:subscription.billing.${option}`)}
                </Button>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-border/60 bg-background/35 p-3">
          <div className="space-y-3">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                {t("settings:billing.devPlanPanel.current")}
              </p>
              <p className="mt-1 text-xs font-medium text-foreground">{currentSummary}</p>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-md bg-muted/50 p-2">
                <p className="text-muted-foreground">
                  {t("settings:billing.devPlanPanel.previewDaily")}
                </p>
                <p className="mt-1 font-semibold tabular-nums">
                  {formatCount(previewDailyBalance, language)}
                </p>
              </div>
              <div className="rounded-md bg-muted/50 p-2">
                <p className="text-muted-foreground">
                  {t("settings:billing.devPlanPanel.previewSubscription")}
                </p>
                <p className="mt-1 font-semibold tabular-nums">
                  {formatCount(previewSubscriptionBalance, language)}
                </p>
              </div>
            </div>
            <Button
              type="button"
              data-testid="dev-plan-apply"
              onClick={() => mutation.mutate()}
              disabled={mutation.isPending}
              className={cn(
                "h-9 w-full gap-2 rounded-lg text-xs",
                mutation.isPending && "opacity-80",
              )}
            >
              {mutation.isPending ? (
                <Lightning className="h-3.5 w-3.5 animate-pulse" weight="fill" />
              ) : (
                <CheckCircle className="h-3.5 w-3.5" weight="fill" />
              )}
              {mutation.isPending
                ? t("settings:billing.devPlanPanel.applying")
                : t("settings:billing.devPlanPanel.apply", {
                    credits: formatCount(previewTotal, language),
                  })}
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
