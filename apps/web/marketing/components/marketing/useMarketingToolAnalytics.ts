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

      const sent = trackMarketingToolEvent(eventName, {
        errorCode: nextTask.errorCode,
        resultCount: nextTask.results?.length ?? 0,
        source,
        taskStatus: nextTask.status,
      });
      if (sent) trackedResultTaskIdsRef.current.add(key);
    },
    [trackMarketingToolEvent],
  );

  return { trackMarketingToolEvent, trackResultReady };
}
