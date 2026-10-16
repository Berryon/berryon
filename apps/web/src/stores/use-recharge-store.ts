import { create } from "zustand";
import { acknowledgeFirstPurchase } from "@/lib/first-purchase-policy";
import type {
  FirstCreationAnalyticsContext,
  FirstCreationDialogAction,
} from "../../marketing/lib/marketing-analytics";

interface RechargeState {
  isOpen: boolean;
  reason: string | undefined;
  firstCreationUserId: string | undefined;
  firstCreationAnalytics: FirstCreationAnalyticsContext | undefined;
  firstCreationActions: FirstCreationDialogAction[];

  open: (
    reason?: string,
    firstCreationUserId?: string,
    analyticsContext?: FirstCreationAnalyticsContext,
  ) => void;
  recordFirstCreationAction: (
    action: FirstCreationDialogAction,
    userId: string | undefined,
    expectedContext: FirstCreationAnalyticsContext | undefined,
  ) => FirstCreationAnalyticsContext | undefined;
  close: () => void;
}

export const useRechargeStore = create<RechargeState>()((set, get) => ({
  isOpen: false,
  reason: undefined,
  firstCreationUserId: undefined,
  firstCreationAnalytics: undefined,
  firstCreationActions: [],

  open: (reason, firstCreationUserId, analyticsContext) =>
    set({
      isOpen: true,
      reason,
      firstCreationUserId,
      firstCreationAnalytics:
        reason === "first_creation" && analyticsContext
          ? { toolSlug: analyticsContext.toolSlug, source: analyticsContext.source }
          : undefined,
      firstCreationActions: [],
    }),

  recordFirstCreationAction: (action, userId, expectedContext) => {
    const state = get();
    if (
      !state.isOpen ||
      state.reason !== "first_creation" ||
      !userId ||
      state.firstCreationUserId !== userId ||
      !state.firstCreationAnalytics ||
      state.firstCreationAnalytics !== expectedContext ||
      state.firstCreationActions.includes(action) ||
      (action !== "shown" && !state.firstCreationActions.includes("shown"))
    )
      return undefined;
    set({ firstCreationActions: [...state.firstCreationActions, action] });
    return state.firstCreationAnalytics;
  },

  close: () =>
    set((state) => {
      if (state.firstCreationUserId) acknowledgeFirstPurchase(state.firstCreationUserId);
      return {
        isOpen: false,
        reason: undefined,
        firstCreationUserId: undefined,
        firstCreationAnalytics: undefined,
        firstCreationActions: [],
      };
    }),
}));

/** For use outside React components (e.g. API error handlers). */
export function openRechargeDialog(
  reason?: string,
  firstCreationUserId?: string,
  analyticsContext?: FirstCreationAnalyticsContext,
) {
  useRechargeStore.getState().open(reason, firstCreationUserId, analyticsContext);
}
