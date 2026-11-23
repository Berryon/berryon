import { type AIModel, buildLogoGenerationPrompt, type ThumbnailRatio } from "@repo/shared";
import { useMemo } from "react";
import type { MarketingPrompt } from "../../data";
import type { MarketingToolTaskSummary } from "../../lib/marketing-tools-api";
import type { FutureArtTextRatio } from "./marketing-tool-runner-types";

type MarketingToolRunnerStatusCopy = {
  status: {
    ahead: string;
    cancelled: string;
    failed: string;
    queued: string;
    ready: string;
    running: string;
    succeeded: string;
  };
};

export function readPromptSlugFromHash() {
  const hash = window.location.hash.slice(1);
  if (!hash.startsWith("prompt=")) return null;

  try {
    return decodeURIComponent(hash.slice("prompt=".length));
  } catch {
    return null;
  }
}

export function getLocalizedTaskStatusLabel(
  task: MarketingToolTaskSummary | null,
  copy: MarketingToolRunnerStatusCopy,
) {
  if (!task) return copy.status.ready;
  if (task.status === "queued") {
    return task.queuePosition
      ? `${copy.status.queued} · ${task.queuePosition + 1} ${copy.status.ahead}`
      : copy.status.queued;
  }
  if (task.status === "running") return copy.status.running;
  if (task.status === "succeeded") return copy.status.succeeded;
  if (task.status === "cancelled") return copy.status.cancelled;
  return copy.status.failed;
}

export function buildSelectedToolPrompt({
  isLogoGenerator,
  prompt,
  selectedPrompt,
}: {
  isLogoGenerator: boolean;
  prompt: string;
  selectedPrompt: MarketingPrompt | undefined;
}) {
  const trimmedPrompt = prompt.trim();
  if (!isLogoGenerator || !selectedPrompt?.prompt) return trimmedPrompt;

  return (
    buildLogoGenerationPrompt({ promptSlug: selectedPrompt.slug, userBrief: trimmedPrompt })
      ?.prompt ?? trimmedPrompt
  );
}

export function useRunnerPreset(
  preset: MarketingPrompt | undefined,
  options: {
    futureArtRatio?: FutureArtTextRatio;
    hasFutureArtReference: boolean;
    thumbnailRatio?: ThumbnailRatio;
    logoModel?: AIModel;
  },
): MarketingPrompt | undefined {
  const { futureArtRatio, hasFutureArtReference, thumbnailRatio, logoModel } = options;
  return useMemo(() => {
    if (!preset) return undefined;
    if (futureArtRatio) {
      const aspectRatio = hasFutureArtReference ? "auto" : futureArtRatio;
      return { ...preset, suggestedParams: { ...preset.suggestedParams, aspectRatio } };
    }
    if (thumbnailRatio)
      return {
        ...preset,
        recommendedModel: "gpt-image-2.5-flare",
        suggestedParams: { aspectRatio: thumbnailRatio },
      };
    if (logoModel) return { ...preset, recommendedModel: logoModel };
    return preset;
  }, [preset, futureArtRatio, hasFutureArtReference, thumbnailRatio, logoModel]);
}
