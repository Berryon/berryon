import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { formatCount, formatCurrency, formatDate } from "@/i18n/format";
import { api } from "@/lib/api";
import { CheckCircle, Clock, CreditCard, Lightning, XCircle } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

export function BillingTab() {
  const { t, i18n } = useTranslation(["public", "settings"]);
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";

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

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "completed":
        return (
          <Badge variant="default" className="gap-1">
            <CheckCircle className="h-3 w-3" />
            {t("settings:billing.orderStatuses.completed")}
          </Badge>
        );
      case "pending":
        return (
          <Badge variant="secondary" className="gap-1">
            <Clock className="h-3 w-3" />
            {t("settings:billing.orderStatuses.pending")}
          </Badge>
        );
      case "failed":
        return (
          <Badge variant="destructive" className="gap-1">
            <XCircle className="h-3 w-3" />
            {t("settings:billing.orderStatuses.failed")}
          </Badge>
        );
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-8 border-b border-border/70 pb-8 sm:grid-cols-3">
        <div className="space-y-3">
          <div className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">{t("settings:billing.plan")}</CardTitle>
            <CreditCard className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-2xl font-bold">{t("settings:billing.payAsYouGo")}</span>
            <Badge variant="secondary">{t("settings:billing.defaultMode")}</Badge>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("settings:billing.payAsYouGoDescription")}
          </p>
        </div>

        <div className="space-y-3 border-l border-border/70 pl-0 sm:pl-6">
          <div className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">
              {t("settings:billing.dailyTitle")}
            </CardTitle>
            <Lightning className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="text-2xl font-bold">
            {isLoadingUser
              ? "..."
              : t("settings:billing.dailyOutOf", {
                  used: formatCount(userData?.dailyBalance ?? 0, language),
                  total: formatCount(userData?.dailyGrantAmount ?? 0, language),
                })}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {resetCountdown
              ? t("settings:billing.resetsIn", {
                  hours: resetCountdown.hours,
                  minutes: resetCountdown.minutes,
                })
              : t("settings:billing.dailyHint")}
          </p>
        </div>

        <div className="space-y-3 border-l border-border/70 pl-0 sm:pl-6">
          <div className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">
              {t("settings:billing.permanentTitle")}
            </CardTitle>
            <CreditCard className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="text-2xl font-bold">
            {isLoadingUser ? "..." : formatCount(userData?.permanentBalance ?? 0, language)}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("settings:billing.permanentHint")}
          </p>
        </div>
      </div>

      <div>
        <h3 className="mb-4 text-lg font-semibold">{t("settings:billing.orderHistory")}</h3>
        {isLoadingOrders ? (
          <p className="text-muted-foreground">{t("settings:billing.loadingOrders")}</p>
        ) : ordersData?.orders.length === 0 ? (
          <Card className="rounded-none border-x-0 border-y border-border/70 bg-transparent">
            <CardContent className="py-8 text-center text-muted-foreground">
              {t("settings:billing.emptyOrders")}
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3">
            {ordersData?.orders.map((order) => (
              <Card
                key={order.id}
                className="rounded-none border-x-0 border-y border-border/70 bg-transparent"
              >
                <CardContent className="flex items-center justify-between py-4">
                  <div className="space-y-1">
                    <p className="font-medium">
                      {t("settings:billing.orderCredits", {
                        count: formatCount(order.credits, language),
                      })}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {formatCurrency(order.amount, order.currency, language)} &middot;{" "}
                      {formatDate(order.createdAt, language)}
                    </p>
                  </div>
                  {getStatusBadge(order.status)}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
