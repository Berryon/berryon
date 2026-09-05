import { useCallback, useRef } from "react";
import type { MarketingPrompt } from "../../data";
import type { MarketingLocale } from "../../lib/i18n";
import {
  type MarketingToolAnalyticsContext,
  trackMarketingToolEvent as trackAnalyticsEvent,
} from "../../lib/marketing-analytics";
import {
  type MarketingToolTaskSummary,
  estimateMarketingToolCredits,
  getPromptAspectRatio,
} from "../../lib/marketing-tools-api";

type Args = {
  isSignedIn: boolean;
  locale: MarketingLocale;
  selectedPrompt: MarketingPrompt | undefined;
  toolSlug: string;
};

export function useMarketingToolAnalytics({ isSignedIn, locale, selectedPrompt, toolSlug }: Args) {
  const trackedResultTaskIdsRef = useRef<Set<string>>(new Set());

  const getAnalyticsContext = useCallback(
    (
      overrides: Partial<MarketingToolAnalyticsContext> = {},
      promptForContext = selectedPrompt,
    ): MarketingToolAnalyticsContext => ({
      aspectRatio: getPromptAspectRatio(promptForContext),
      category: promptForContext?.category[0],
      creditsEstimate: estimateMarketingToolCredits(promptForContext),
      isSignedIn,
      locale,
      modelId: promptForContext?.recommendedModel,
      promptSlug: promptForContext?.slug,
      toolSlug,
      ...overrides,
    }),
    [isSignedIn, locale, selectedPrompt, toolSlug],
  );

  const trackMarketingToolEvent = useCallback(
    (
      eventName: string,
      overrides: Partial<MarketingToolAnalyticsContext> = {},
      promptForContext = selectedPrompt,
    ) => {
      trackAnalyticsEvent(eventName, getAnalyticsContext(overrides, promptForContext));
    },
    [getAnalyticsContext, selectedPrompt],
  );

  const trackResultReady = useCallback(
    (nextTask: MarketingToolTaskSummary, source: string) => {
      if (nextTask.status !== "succeeded" || trackedResultTaskIdsRef.current.has(nextTask.id)) {
        return;
      }

      trackedResultTaskIdsRef.current.add(nextTask.id);
      trackMarketingToolEvent("marketing_tool_generate_result", {
        resultCount: nextTask.results?.length ?? 0,
        source,
        taskStatus: nextTask.status,
      });
    },
    [trackMarketingToolEvent],
  );

  return { trackMarketingToolEvent, trackResultReady };
}
