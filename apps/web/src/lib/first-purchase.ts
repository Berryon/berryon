import { env } from "@/env";
import type { FirstCreationAnalyticsContext } from "@/site/lib/marketing-analytics";
import { openRechargeDialog, useRechargeStore } from "@/stores/use-recharge-store";
import { ApiError, api, unwrap } from "./api";
import { getCurrentUserId } from "./auth-client";
import { isBillingEnabled } from "./billing-display";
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
  if (env.VITE_DESKTOP_MODE || !isBillingEnabled()) return false;
  if (!userId || hasAcknowledgedFirstPurchase(userId)) return false;
  if (useRechargeStore.getState().isOpen) return true;
  const profile = await unwrap(api.api.user.me.$get());
  if (profile.id !== userId || getCurrentUserId() !== userId) {
    throw new ApiError("Unauthorized", "UNAUTHORIZED", undefined, 401);
  }
  if (!shouldPromptFirstPurchase(profile)) {
    if (profile.hasPurchased === true) acknowledgeFirstPurchase(userId);
    return false;
  }
  if (hasAcknowledgedFirstPurchase(userId)) return false;
  if (useRechargeStore.getState().isOpen) return true;
  trackPaywallShown("first_creation", { tool_slug: analyticsContext?.toolSlug ?? null });
  openRechargeDialog("first_creation", userId, analyticsContext);
  return true;
}
