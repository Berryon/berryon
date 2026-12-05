import { QueryClientProvider } from "@tanstack/react-query";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { useLocation } from "react-router";
import { getPublicLocale } from "@/lib/public-locale";
import { queryClient } from "@/lib/query-client";
import { common } from "@/locales/en/common";
import { publicMessages } from "@/locales/en/public";
import { common as zhCommon } from "@/locales/zh-CN/common";
import { publicMessages as zhPublicMessages } from "@/locales/zh-CN/public";
import { useRechargeStore } from "@/stores/use-recharge-store";
import { useSubscriptionStore } from "@/stores/use-subscription-store";
import { CheckoutReturnHandler } from "./checkout-return-handler";
import { RechargeDialog } from "./recharge-dialog";
import { SubscriptionDialog } from "./subscription-dialog";

const paymentI18n = { en: createInstance(), "zh-CN": createInstance() };
for (const language of ["en", "zh-CN"] as const) {
  await paymentI18n[language].init({
    defaultNS: "common",
    fallbackLng: "en",
    interpolation: { escapeValue: false },
    lng: language,
    resources: {
      en: { common, public: publicMessages },
      "zh-CN": { common: zhCommon, public: zhPublicMessages },
    },
  });
}

export function PublicPaymentDialogs() {
  const { pathname } = useLocation();
  const language = getPublicLocale(pathname) === "zh-CN" ? "zh-CN" : "en";
  const rechargeOpen = useRechargeStore((state) => state.isOpen);
  const subscriptionOpen = useSubscriptionStore((state) => state.isOpen);

  return (
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={paymentI18n[language]}>
        <CheckoutReturnHandler />
        {rechargeOpen ? <RechargeDialog /> : null}
        {subscriptionOpen ? <SubscriptionDialog /> : null}
      </I18nextProvider>
    </QueryClientProvider>
  );
}
