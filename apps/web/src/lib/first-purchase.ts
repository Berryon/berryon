import { openRechargeDialog, useRechargeStore } from "@/stores/use-recharge-store";
import type { FirstCreationAnalyticsContext } from "../../marketing/lib/marketing-analytics";
import { ApiError, api, unwrap } from "./api";
import { getCurrentUserId } from "./auth-client";
import {
  acknowledgeFirstPurchase,
  hasAcknowledgedFirstPurchase,
  shouldPromptFirstPurchase,
} from "./first-purchase-policy";
import { trackPaywallShown } from "./product-analytics";

/** true means the purchase dialog owns this attempt; retry only after an explicit user action. */
export async function promptFirstPurchase(
  userId: string,
  analyticsContext?: FirstCreationAnalyticsContext,
): Promise<boolean> {
  if (!userId || hasAcknowledgedFirstPurchase(userId)) return false;
  if (useRechargeStore.getState().isOpen) return true;
  const profile = await unwrap(api.api.user.me.$get());
  if (profile.id !== userId || getCurrentUserId() !== userId) {
    throw new ApiError("Unauthorized", "UNAUTHORIZED", undefined, 401);
  }
  if (!shouldPromptFirstPurchase(profile)) {
    if (
      profile.hasPurchasedCredits === true ||
      profile.plan?.effectiveTier === "starter" ||
      profile.plan?.effectiveTier === "pro"
    )
      acknowledgeFirstPurchase(userId);
    return false;
  }
  if (hasAcknowledgedFirstPurchase(userId)) return false;
  if (useRechargeStore.getState().isOpen) return true;
  trackPaywallShown("first_creation", { tool_slug: analyticsContext?.toolSlug ?? null });
  openRechargeDialog("first_creation", userId, analyticsContext);
  return true;
}
