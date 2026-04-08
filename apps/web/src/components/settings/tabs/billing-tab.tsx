import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCount, formatCurrency, formatDate } from "@/i18n/format";
import { api } from "@/lib/api";
import { Check, CheckCircle, Clock, CreditCard, Lightning, XCircle } from "@phosphor-icons/react";
import { CREDIT_PACKAGES } from "@repo/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";

export function BillingTab() {
  const [selectedPackage, setSelectedPackage] = useState<string | null>(null);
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

  const { data: ordersData, isLoading: isLoadingOrders } = useQuery({
    queryKey: ["orders"],
    queryFn: async () => {
      const response = await api.api.orders.$get({ query: { page: "1", limit: "10" } });
      const json = await response.json();
      if (!json.success) throw new Error(json.error?.message || t("settings:billing.ordersFailed"));
      return json.data;
    },
  });

  const checkoutMutation = useMutation({
    mutationFn: async (packageId: string) => {
      const response = await api.api.checkout.$post({ json: { packageId } });
      const json = await response.json();
      if (!json.success)
        throw new Error(json.error?.message || t("settings:billing.checkoutFailed"));
      return json.data;
    },
    onSuccess: (data) => {
      if (data.checkoutUrl) window.location.href = data.checkoutUrl;
    },
  });

  const handlePurchase = (packageId: string) => {
    setSelectedPackage(packageId);
    checkoutMutation.mutate(packageId);
  };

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
      <div className="grid gap-8 border-b border-border/70 pb-8 sm:grid-cols-2">
        <div className="space-y-3">
          <div className="flex flex-row items-center justify-between space-y-0 pb-2">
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
          <div className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{t("settings:billing.credits")}</CardTitle>
            <Lightning className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="text-2xl font-bold">
            {isLoadingUser ? "..." : formatCount(userData?.credits ?? 0, language)}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("settings:billing.creditsAvailable")}
          </p>
        </div>
      </div>

      <div>
        <h3 className="mb-4 text-lg font-semibold">{t("settings:billing.purchaseCredits")}</h3>
        <div className="grid gap-4 md:grid-cols-3">
          {CREDIT_PACKAGES.map((pkg) => (
            <Card
              key={pkg.id}
              className={`relative cursor-pointer transition-all ${
                pkg.popular ? "border-primary" : "hover:border-primary"
              }`}
              onClick={() => !checkoutMutation.isPending && handlePurchase(pkg.id)}
            >
              {pkg.popular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <span className="border-b border-primary px-3 py-1 text-xs font-medium text-primary">
                    {t("settings:billing.bestValue")}
                  </span>
                </div>
              )}
              <CardHeader className="text-center">
                <CardTitle className="text-lg">
                  {t(`public:pricingPage.creditPackNames.${pkg.id}`)}
                </CardTitle>
                <CardDescription>
                  {t(`public:pricingPage.creditPackDescriptions.${pkg.id}`)}
                </CardDescription>
              </CardHeader>
              <CardContent className="text-center">
                <div className="mb-2 text-3xl font-bold">
                  {formatCurrency(pkg.price, pkg.currency, language)}
                </div>
                <div className="mb-4 text-sm text-muted-foreground">
                  {t("public:landingPricing.creditsLabel", {
                    count: formatCount(pkg.credits, language),
                  })}
                </div>
                <ul className="mb-6 space-y-2 text-left text-sm">
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-primary" />
                    <span>{t("settings:billing.instantDelivery")}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-primary" />
                    <span>{t("settings:billing.noExpiration")}</span>
                  </li>
                </ul>
                <Button
                  className="w-full"
                  variant={pkg.popular ? "default" : "outline"}
                  disabled={checkoutMutation.isPending}
                >
                  {checkoutMutation.isPending && selectedPackage === pkg.id ? (
                    <>
                      <CreditCard className="mr-2 h-4 w-4 animate-pulse" />
                      {t("settings:billing.processing")}
                    </>
                  ) : (
                    <>
                      <CreditCard className="mr-2 h-4 w-4" />
                      {t("settings:billing.purchase")}
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
        {checkoutMutation.isError && (
          <p className="mt-4 text-center text-sm text-destructive">
            {t("settings:billing.checkoutError")}
          </p>
        )}
      </div>

      <div className="border-t border-border/70 pt-6">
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
