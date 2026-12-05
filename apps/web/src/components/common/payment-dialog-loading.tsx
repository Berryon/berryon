import { useTranslation } from "react-i18next";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import type { AppLanguage } from "@/i18n/config";
import { common } from "@/locales/en/common";
import { common as zhCommon } from "@/locales/zh-CN/common";
import { useRechargeStore } from "@/stores/use-recharge-store";
import { useSubscriptionStore } from "@/stores/use-subscription-store";

// Public routes can use a different language from the signed-in workspace.
const messages = { en: common, "zh-CN": zhCommon };

export function PaymentDialogLoading({ language }: { language?: AppLanguage }) {
  const copy = language && messages[language];
  const recharge = useRechargeStore((state) => state.isOpen);
  const subscription = useSubscriptionStore((state) => state.isOpen);
  const { t } = useTranslation("common", { useSuspense: false });

  // Checkout returns also load the public payment chunk in the background.
  if (!recharge && !subscription) return null;
  const close = subscription
    ? useSubscriptionStore.getState().close
    : useRechargeStore.getState().close;
  const title = subscription
    ? (copy?.subscription.title ?? t("subscription.title"))
    : (copy?.recharge.title ?? t("recharge.title"));
  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent
        style={{ zIndex: 600 }}
        closeLabel={copy?.actions.close ?? t("actions.close")}
        srTitle={title}
        aria-describedby={undefined}
        className="min-h-64 w-[min(94vw,56rem)] max-w-none place-items-center"
      >
        <BerryonLoader size="region" label={copy?.status.loading ?? t("status.loading")} />
      </DialogContent>
    </Dialog>
  );
}
