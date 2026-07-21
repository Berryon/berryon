import { PlanBadge } from "@/components/layout/plan-badge";
import { DevPlanStatePanel } from "@/components/settings/dev-plan-state-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { formatCount, formatCurrency, formatDate, formatDateOnly } from "@/i18n/format";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useRechargeStore } from "@/stores/use-recharge-store";
import { useSubscriptionStore } from "@/stores/use-subscription-store";
import {
  ArrowClockwise,
  ArrowSquareOut,
  CheckCircle,
  Clock,
  Lightning,
  XCircle,
} from "@phosphor-icons/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

const MIN_REFRESH_FEEDBACK_MS = 650;
const REFRESH_DONE_FEEDBACK_MS = 1400;

export function BillingTab() {
  const { t, i18n } = useTranslation(["public", "settings", "common"]);
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const openRecharge = useRechargeStore((s) => s.open);
  const openSubscription = useSubscriptionStore((s) => s.open);
  const queryClient = useQueryClient();
  const [refreshState, setRefreshState] = useState<"idle" | "refreshing" | "done">("idle");
  const [isOpeningPortal, setIsOpeningPortal] = useState(false);
  const refreshResetTimeoutRef = useRef<number | null>(null);
  const isRefreshing = refreshState === "refreshing";
  const isRefreshDone = refreshState === "done";

  const { data: userData, isLoading: isLoadingUser } = useQuery({
    queryKey: ["user", "me"],
    queryFn: async () => {
      const response = await api.api.user.me.$get();
      const json = await response.json();
      if (!json.success)
        throw new Error(json.error?.message || t("settings:billing.userDataFailed"));
      return json.data;
    },
  });

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    return () => {
      if (refreshResetTimeoutRef.current) {
        window.clearTimeout(refreshResetTimeoutRef.current);
      }
    };
  }, []);

  const resetCountdown = useMemo(() => {
    const tz = userData?.timezone ?? "UTC";
    try {
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: tz,
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).formatToParts(now);
      const h = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
      const m = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
      const minutesLeft = 24 * 60 - (h * 60 + m);
      return { hours: Math.floor(minutesLeft / 60), minutes: minutesLeft % 60 };
    } catch {
      return null;
    }
  }, [userData?.timezone, now]);

  const { data: ordersData, isLoading: isLoadingOrders } = useQuery({
    queryKey: ["orders"],
    queryFn: async () => {
      const response = await api.api.orders.$get({ query: { page: "1", limit: "10" } });
      const json = await response.json();
      if (!json.success) throw new Error(json.error?.message || t("settings:billing.ordersFailed"));
      return json.data;
    },
  });

  const dailyBalance = userData?.dailyBalance ?? 0;
  const subscriptionBalance = userData?.subscriptionBalance ?? 0;
  const permanentBalance = userData?.permanentBalance ?? 0;
  const totalAvailable = dailyBalance + subscriptionBalance + permanentBalance;
  const planTier = userData?.plan?.tier ?? "free";
  const subscriptionStatus = userData?.plan?.subscriptionStatus ?? "inactive";
  const subscriptionNextRefreshAt = userData?.plan?.nextRefreshAt ?? null;
  const hasSubscriptionBillingAccount = planTier !== "free";
  const exactPlanName = t(`common:subscription.plans.${planTier}.name`);
  const currentPlanLabel = t("settings:billing.activePlan", { tier: exactPlanName });
  const subscriptionStatusLabel = hasSubscriptionBillingAccount
    ? t(`settings:billing.subscriptionStatuses.${subscriptionStatus}`)
    : t("settings:billing.defaultMode");
  const hasOrders = (ordersData?.orders.length ?? 0) > 0;
  const canOpenBillingPortal = hasOrders || hasSubscriptionBillingAccount;
  let refreshStatusText = "";
  if (isRefreshing) {
    refreshStatusText = t("settings:billing.refreshingBalance");
  } else if (isRefreshDone) {
    refreshStatusText = t("settings:billing.balanceRefreshed");
  }

  const handleRefresh = async () => {
    if (isRefreshing) return;

    if (refreshResetTimeoutRef.current) {
      window.clearTimeout(refreshResetTimeoutRef.current);
    }

    setRefreshState("refreshing");
    try {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["user", "me"] }),
        queryClient.invalidateQueries({ queryKey: ["orders"] }),
        new Promise((resolve) => window.setTimeout(resolve, MIN_REFRESH_FEEDBACK_MS)),
      ]);
      setRefreshState("done");
      refreshResetTimeoutRef.current = window.setTimeout(() => {
        setRefreshState("idle");
      }, REFRESH_DONE_FEEDBACK_MS);
    } catch {
      setRefreshState("idle");
      toast.error(t("settings:billing.refreshFailed"));
    }
  };

  const handleOpenBillingPortal = async () => {
    setIsOpeningPortal(true);
    try {
      const response = await api.api.checkout.manage.$post();
      const json = await response.json();
      if (!json.success) {
        throw new Error(json.error?.message || t("settings:billing.billingPortalFailed"));
      }
      window.location.replace(json.data.portalUrl);
    } catch {
      setIsOpeningPortal(false);
      toast.error(t("settings:billing.billingPortalFailed"));
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "completed":
        return (
          <Badge variant="outline" className="gap-1 border-border/60 text-foreground">
            <CheckCircle className="h-3 w-3" weight="fill" />
            {t("settings:billing.orderStatuses.completed")}
          </Badge>
        );
      case "pending":
        return (
          <Badge variant="outline" className="gap-1 border-border/60 text-muted-foreground">
            <Clock className="h-3 w-3" />
            {t("settings:billing.orderStatuses.pending")}
          </Badge>
        );
      case "failed":
        return (
          <Badge variant="outline" className="gap-1 border-destructive/40 text-destructive">
            <XCircle className="h-3 w-3" />
            {t("settings:billing.orderStatuses.failed")}
          </Badge>
        );
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  return (
    <div className="space-y-8">
      {/* Hero balance card */}
      <div
        className={cn(
          "rounded-xl border border-border/60 bg-card/50 p-6 shadow-[0_1px_0_hsl(var(--background)/0.6)_inset] transition-[border-color,background-color,box-shadow] duration-300",
          isRefreshing &&
            "border-primary/35 bg-card/70 shadow-[0_0_0_1px_hsl(var(--primary)/0.12),0_20px_48px_hsl(var(--background)/0.32)]",
          isRefreshDone && "border-primary/25 bg-card/60",
        )}
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">
              <Lightning className="h-3.5 w-3.5 text-yellow-500" weight="fill" />
              {t("settings:billing.totalAvailable")}
            </div>
            <div className="flex items-baseline gap-3">
              <span className="text-5xl font-semibold tracking-tight tabular-nums">
                {isLoadingUser ? "—" : formatCount(totalAvailable, language)}
              </span>
              <span className="text-sm text-muted-foreground">
                {t("settings:billing.totalAvailableHint")}
              </span>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <TooltipProvider delayDuration={200}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={isRefreshing}
                    aria-label={t("settings:billing.refreshBalance")}
                    onClick={handleRefresh}
                    className={cn(
                      "transition-[background-color,color,transform] duration-200 active:scale-95",
                      isRefreshing && "bg-accent text-foreground",
                      isRefreshDone && "bg-primary text-primary-foreground",
                    )}
                  >
                    {isRefreshDone ? (
                      <CheckCircle className="h-4 w-4" weight="fill" />
                    ) : (
                      <ArrowClockwise
                        className={isRefreshing ? "h-4 w-4 animate-spin" : "h-4 w-4"}
                        weight="bold"
                      />
                    )}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t("settings:billing.refreshBalance")}</TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <div className="flex flex-col items-end gap-1">
              <Button
                type="button"
                onClick={() => openSubscription()}
                size="default"
                className="gap-2"
              >
                <Lightning className="h-4 w-4" weight="fill" />
                {t("settings:billing.upgradeToPro")}
              </Button>
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={() => openRecharge()}
                className="h-8 px-1 text-xs text-blue-400 underline decoration-blue-400/55 underline-offset-4 hover:text-blue-300"
              >
                {t("settings:billing.buyCredits")}
              </Button>
            </div>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
          <p className="text-muted-foreground">{t("settings:billing.refreshHint")}</p>
          <p className="min-h-4 text-muted-foreground" aria-live="polite">
            {refreshStatusText}
          </p>
        </div>

        {/* Breakdown */}
        <div className="mt-6 grid grid-cols-1 gap-4 border-t border-border/50 pt-5 sm:grid-cols-4">
          <div className="space-y-1">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">
              {t("settings:billing.currentPlan")}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {hasSubscriptionBillingAccount ? (
                <PlanBadge tier={planTier} className="shrink-0" />
              ) : null}
              <span className="text-sm font-medium">{currentPlanLabel}</span>
              <Badge
                variant="outline"
                className="whitespace-nowrap border-border/60 px-1.5 py-0 text-[10px] font-normal"
              >
                {subscriptionStatusLabel}
              </Badge>
            </div>
            {hasSubscriptionBillingAccount && userData?.plan?.currentPeriodEnd ? (
              <p className="text-xs text-muted-foreground">
                {t(
                  userData.plan.cancelAtPeriodEnd
                    ? "settings:billing.endsOn"
                    : "settings:billing.renewsOn",
                  {
                    date: formatDate(userData.plan.currentPeriodEnd, language),
                  },
                )}
              </p>
            ) : null}
          </div>

          <div className="space-y-1">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">
              {t("settings:billing.dailyTitle")}
            </div>
            <div className="text-sm font-medium text-foreground/70 tabular-nums">
              {isLoadingUser
                ? "—"
                : t("settings:billing.dailyOutOf", {
                    used: formatCount(dailyBalance, language),
                    total: formatCount(userData?.dailyGrantAmount ?? 0, language),
                  })}
            </div>
            <p className="text-xs text-muted-foreground">
              {resetCountdown
                ? t("settings:billing.resetsIn", {
                    hours: resetCountdown.hours,
                    minutes: resetCountdown.minutes,
                  })
                : t("settings:billing.dailyHint")}
            </p>
          </div>

          <div className="space-y-1">
            <div className="text-xs uppercase tracking-wider text-[#e8cf79]/70">
              {t("settings:billing.subscriptionTitle")}
            </div>
            <div className="text-sm font-semibold text-[#f2dc98] tabular-nums">
              {isLoadingUser ? "—" : formatCount(subscriptionBalance, language)}
            </div>
            <p className="text-xs text-muted-foreground">
              {subscriptionNextRefreshAt
                ? t("settings:billing.nextRefreshOn", {
                    date: formatDateOnly(subscriptionNextRefreshAt, language),
                  })
                : t("settings:billing.subscriptionHint")}
            </p>
          </div>

          <div className="space-y-1">
            <div className="text-xs uppercase tracking-wider text-blue-300/70">
              {t("settings:billing.permanentTitle")}
            </div>
            <div className="text-sm font-medium text-blue-200 tabular-nums">
              {isLoadingUser ? "—" : formatCount(permanentBalance, language)}
            </div>
            <p className="text-xs text-muted-foreground">{t("settings:billing.permanentHint")}</p>
          </div>
        </div>
      </div>

      <DevPlanStatePanel userData={userData} language={language} />

      {/* Order history */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            {t("settings:billing.orderHistory")}
          </h3>
          {canOpenBillingPortal ? (
            <TooltipProvider delayDuration={200}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isOpeningPortal}
                    onClick={handleOpenBillingPortal}
                    className="h-8 gap-1.5 rounded-lg px-2.5 text-xs"
                  >
                    <ArrowSquareOut className="h-3.5 w-3.5" weight="bold" />
                    {isOpeningPortal
                      ? t("settings:billing.openingStripePortal")
                      : t("settings:billing.stripePortal")}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t("settings:billing.stripePortalHint")}</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          ) : null}
        </div>

        {isLoadingOrders ? (
          <p className="py-6 text-sm text-muted-foreground">
            {t("settings:billing.loadingOrders")}
          </p>
        ) : ordersData?.orders.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border/60 bg-card/30 px-4 py-10 text-center text-sm text-muted-foreground">
            {t("settings:billing.emptyOrders")}
          </div>
        ) : (
          <div className="divide-y divide-border/50 overflow-hidden rounded-lg border border-border/60">
            {ordersData?.orders.map((order) => (
              <div
                key={order.id}
                className="flex items-center justify-between gap-4 bg-card/30 px-4 py-3 transition-colors hover:bg-card/60"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="flex items-center gap-2 text-sm font-medium">
                    <Lightning className="h-3.5 w-3.5 text-yellow-500" weight="fill" />
                    <span className="tabular-nums">
                      {t("settings:billing.orderCredits", {
                        count: formatCount(order.credits, language),
                      })}
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatDate(order.createdAt, language)}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-sm font-medium tabular-nums">
                    {formatCurrency(order.amount, order.currency, language)}
                  </span>
                  {getStatusBadge(order.status)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
