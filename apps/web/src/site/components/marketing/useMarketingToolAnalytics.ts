import { useCallback, useRef } from "react";
import { trackGenerationResultViewed } from "@/lib/product-analytics";
import type { MarketingPrompt } from "../../data";
import type { MarketingLocale } from "../../lib/i18n";
import { toLegacyCreditUnits } from "../../lib/legacy-credit-units";
import {
  type MarketingToolAnalyticsContext,
  trackMarketingToolEvent as trackAnalyticsEvent,
} from "../../lib/marketing-analytics";
import {
  estimateMarketingToolMicroUsd,
  getPromptAspectRatio,
  type MarketingToolTaskSummary,
} from "../../lib/marketing-tools-api";

type Args = {
  creditsEstimate?: number | null;
  isSignedIn: boolean;
  locale: MarketingLocale;
  modelId?: string | null;
  selectedPrompt: MarketingPrompt | undefined;
  toolSlug: string;
};

/** Analytics keep the $0.01 unit the `estimated_credits` property has always used. */
function estimateAnalyticsUnits(prompt: MarketingPrompt | undefined) {
  if (!prompt) return null;
  const microUsd = estimateMarketingToolMicroUsd(prompt);
  return microUsd === null ? null : toLegacyCreditUnits(microUsd);
}

export function useMarketingToolAnalytics({
  creditsEstimate,
  isSignedIn,
  locale,
  modelId,
  selectedPrompt,
  toolSlug,
}: Args) {
  const trackedResultTaskIdsRef = useRef<Set<string>>(new Set());

  const getAnalyticsContext = useCallback(
    (
      overrides: Partial<MarketingToolAnalyticsContext> = {},
      promptForContext = selectedPrompt,
    ): MarketingToolAnalyticsContext => ({
      aspectRatio: promptForContext && getPromptAspectRatio(promptForContext),
      category: promptForContext?.category[0],
      creditsEstimate: creditsEstimate ?? estimateAnalyticsUnits(promptForContext),
      isSignedIn,
      locale,
      modelId: modelId ?? promptForContext?.recommendedModel,
      promptSlug: promptForContext?.slug,
      toolSlug,
      ...overrides,
    }),
    [creditsEstimate, isSignedIn, locale, modelId, selectedPrompt, toolSlug],
  );

  const trackMarketingToolEvent = useCallback(
    (
      eventName: string,
      overrides: Partial<MarketingToolAnalyticsContext> = {},
      promptForContext = selectedPrompt,
    ) => {
      return trackAnalyticsEvent(eventName, getAnalyticsContext(overrides, promptForContext));
    },
    [getAnalyticsContext, selectedPrompt],
  );

  const trackResultReady = useCallback(
    (nextTask: MarketingToolTaskSummary, source: string) => {
      const eventName = {
        succeeded: "marketing_tool_generate_result",
        failed: "marketing_tool_generate_failed",
        cancelled: "marketing_tool_generate_cancelled",
      }[nextTask.status as "succeeded" | "failed" | "cancelled"];
      const key = `${nextTask.id}:${nextTask.status}`;
      if (!eventName || trackedResultTaskIdsRef.current.has(key)) {
        return;
      }
      if (
        nextTask.status === "succeeded" &&
        !trackGenerationResultViewed(nextTask, { surface: "marketing_tool", toolSlug })
      ) {
        return;
      }

      const sent = trackMarketingToolEvent(eventName, {
        errorCode: nextTask.errorCode,
        modelId: nextTask.providerModel,
        resultCount: nextTask.results?.length ?? 0,
        source,
        taskStatus: nextTask.status,
      });
      if (sent) trackedResultTaskIdsRef.current.add(key);
    },
    [toolSlug, trackMarketingToolEvent],
  );

  return { trackMarketingToolEvent, trackResultReady };
}
