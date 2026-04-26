import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatCount, formatCurrency } from "@/i18n/format";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useRechargeStore } from "@/stores/use-recharge-store";
import { Lightning } from "@phosphor-icons/react";
import { CREDIT_PACKAGES } from "@repo/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";

const FAQ_KEYS = [
  "expire",
  "payment",
  "delivery",
  "refund",
  "imageCost",
  "videoCost",
  "editCost",
  "modelPrice",
] as const;

export function RechargeDialog() {
  const { isOpen, reason, close } = useRechargeStore();
  const { t, i18n } = useTranslation(["common", "public"]);
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const location = useLocation();
  const isInsufficient = reason === "insufficient_credits";

  const { data: userData } = useQuery({
    queryKey: ["user", "me"],
    queryFn: async () => {
      const response = await api.api.user.me.$get();
      const json = await response.json();
      if (!json.success) throw new Error(json.error?.message);
      return json.data;
    },
  });

  const checkout = useMutation({
    mutationFn: async (packageId: string) => {
      // Pass returnPath if on canvas so Stripe redirects back here
      const isCanvas = location.pathname.startsWith("/canvas/");
      const response = await api.api.checkout.$post({
        json: {
          packageId,
          ...(isCanvas ? { returnPath: location.pathname } : {}),
        },
      });
      const json = await response.json();
      if (!json.success) throw new Error(json.error?.message || t("common:errors.checkoutFailed"));
      return json.data;
    },
    onSuccess: (data) => {
      window.location.href = data.checkoutUrl;
    },
  });

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && close()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto border-border/60 bg-card sm:max-w-lg">
        <DialogHeader className="text-center">
          <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-yellow-500/10">
            <Lightning className="h-5 w-5 text-yellow-500" weight="fill" />
          </div>
          <DialogTitle className="text-lg">
            {isInsufficient ? t("common:recharge.titleInsufficient") : t("common:recharge.title")}
          </DialogTitle>
          <DialogDescription>
            {isInsufficient
              ? t("common:recharge.subtitleInsufficient")
              : t("common:recharge.subtitle")}
          </DialogDescription>
          {userData?.credits != null && (
            <p className="mt-1 text-xs text-muted-foreground">
              {t("common:recharge.currentBalance", {
                count: formatCount(userData.credits, language),
              })}
            </p>
          )}
        </DialogHeader>

        {/* Credit packages */}
        <div className="mt-4 grid gap-3">
          {CREDIT_PACKAGES.map((pkg) => (
            <button
              key={pkg.id}
              type="button"
              disabled={checkout.isPending}
              onClick={() => checkout.mutate(pkg.id)}
              className={cn(
                "relative flex items-center justify-between rounded-lg border px-4 py-3 text-left transition-colors",
                "hover:bg-accent/50",
                pkg.popular
                  ? "border-primary bg-primary/[0.03]"
                  : "border-border/80 bg-background/50",
                checkout.isPending && "cursor-wait opacity-60",
              )}
            >
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold">
                    {t(`public:pricingPage.creditPackNames.${pkg.id}`)}
                  </span>
                  {pkg.popular && (
                    <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-medium text-primary-foreground">
                      {t("public:pricingPage.badges.mostPopular")}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                  <span>
                    {formatCount(pkg.credits, language)}{" "}
                    {t("public:landingPricing.creditsLabel", { count: "" }).trim()}
                  </span>
                  {pkg.bonusPercent > 0 && (
                    <>
                      <span>·</span>
                      <span className="font-medium text-foreground">
                        {t("public:pricingPage.badges.bonus", { percent: pkg.bonusPercent })}
                      </span>
                    </>
                  )}
                </div>
              </div>
              <div className="ml-4 text-right">
                <div className="text-base font-bold">
                  {formatCurrency(pkg.price, pkg.currency, language)}
                </div>
                <span className="text-[11px] text-muted-foreground">
                  {checkout.isPending
                    ? t("common:actions.processing")
                    : t("common:recharge.buyNow")}
                </span>
              </div>
            </button>
          ))}
        </div>

        {/* FAQ */}
        <div className="mt-5 border-t border-border/60 pt-4">
          <p className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {t("common:recharge.faqTitle")}
          </p>
          <Accordion type="single" collapsible className="w-full">
            {FAQ_KEYS.map((key) => (
              <AccordionItem key={key} value={key} className="border-border/40">
                <AccordionTrigger className="py-2.5 text-sm hover:no-underline">
                  {t(`common:recharge.faq.${key}Q`)}
                </AccordionTrigger>
                <AccordionContent className="pb-3 text-xs text-muted-foreground">
                  {t(`common:recharge.faq.${key}A`)}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </DialogContent>
    </Dialog>
  );
}
