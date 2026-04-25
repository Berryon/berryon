import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCount, formatCurrency, formatDate } from "@/i18n/format";
import { api } from "@/lib/api";
import { useRechargeStore } from "@/stores/use-recharge-store";
import { CheckCircle, Clock, Lightning, Plus, XCircle } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

export function BillingTab() {
  const { t, i18n } = useTranslation(["public", "settings"]);
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const openRecharge = useRechargeStore((s) => s.open);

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
  const permanentBalance = userData?.permanentBalance ?? 0;
  const totalAvailable = dailyBalance + permanentBalance;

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
      <div className="rounded-xl border border-border/60 bg-card/50 p-6 shadow-[0_1px_0_hsl(var(--background)/0.6)_inset]">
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
          <Button onClick={() => openRecharge()} size="default" className="gap-2">
            <Plus className="h-4 w-4" weight="bold" />
            {t("settings:billing.buyCredits")}
          </Button>
        </div>

        {/* Breakdown */}
        <div className="mt-6 grid grid-cols-1 gap-4 border-t border-border/50 pt-5 sm:grid-cols-3">
          <div className="space-y-1">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">
              {t("settings:billing.currentPlan")}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium">{t("settings:billing.payAsYouGo")}</span>
              <Badge
                variant="outline"
                className="border-border/60 px-1.5 py-0 text-[10px] font-normal"
              >
                {t("settings:billing.defaultMode")}
              </Badge>
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">
              {t("settings:billing.dailyTitle")}
            </div>
            <div className="text-sm font-medium tabular-nums">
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
            <div className="text-xs uppercase tracking-wider text-muted-foreground">
              {t("settings:billing.permanentTitle")}
            </div>
            <div className="text-sm font-medium tabular-nums">
              {isLoadingUser ? "—" : formatCount(permanentBalance, language)}
            </div>
            <p className="text-xs text-muted-foreground">{t("settings:billing.permanentHint")}</p>
          </div>
        </div>
      </div>

      {/* Order history */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            {t("settings:billing.orderHistory")}
          </h3>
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
