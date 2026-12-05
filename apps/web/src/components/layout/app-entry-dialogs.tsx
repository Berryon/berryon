import { useLocation } from "react-router";
import { getCheckoutReturnState } from "@/lib/checkout-return";
import { useRechargeStore } from "@/stores/use-recharge-store";
import { useSubscriptionStore } from "@/stores/use-subscription-store";
import { ReleaseCampaignDialog } from "./release-campaign-dialog";

export function AppEntryDialogs() {
  const location = useLocation();
  const isRechargeOpen = useRechargeStore((state) => state.isOpen);
  const isSubscriptionOpen = useSubscriptionStore((state) => state.isOpen);
  const paymentOpen =
    isRechargeOpen || isSubscriptionOpen || Boolean(getCheckoutReturnState(location.search));
  return <ReleaseCampaignDialog blocked={paymentOpen} />;
}
