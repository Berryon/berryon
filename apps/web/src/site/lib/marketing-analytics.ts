export type MarketingToolAnalyticsContext = {
  aspectRatio?: string | null;
  category?: string | null;
  creditsEstimate?: number | null;
  errorCode?: string | null;
  errorStatus?: number | null;
  isSignedIn?: boolean | null;
  locale?: string | null;
  modelId?: string | null;
  promptEdited?: boolean | null;
  promptSlug?: string | null;
  resultCount?: number | null;
  source?: string | null;
  taskStatus?: string | null;
  toolSlug: string;
};

const MAX_PARAM_LENGTH = 100;

export type FirstCreationAnalyticsContext = { toolSlug: string; source: "tool_runner" };
export type FirstCreationDialogAction = "shown" | "dismiss" | "credits" | "subscription";

// Only code-owned MarketingToolRunner pages belong to this measurement cohort.
const FIRST_CREATION_TOOL_SLUGS = new Set([
  "photo-to-illustration",
  "photo-to-oil-painting",
  "photo-to-crayon",
  "ai-dreamcore-generator",
  "ai-fauvism-generator",
  "ai-watermark-remover",
  "ai-logo-generator",
  "ai-character-sheet-generator",
  "ai-age-filter",
  "bald-filter",
  "buzz-cut-filter",
  "ai-hair-color-changer",
  "ai-product-photography",
  "photo-restoration",
  "photo-to-cartoon",
  "retro-geometric-poster-maker",
  "big-head-photo-maker",
  "ai-future-art-generator",
  "ai-vintage-poster-maker",
  "ai-risograph-generator",
  "ai-cyanotype-generator",
  "ai-stipple-generator",
  "ai-woodcut-generator",
  "ai-etching-generator",
  "ai-linocut-generator",
  "ai-silkscreen-generator",
  "cut-paper-collage-maker",
  "photo-to-anime",
  "photo-to-comic",
  "ai-claymation-filter",
  "ai-thumbnail-generator",
  "clumsy-scribble-generator",
  "seamless-texture-generator",
  "gpt-image-2-5",
  "sketch-to-image",
  "ai-christmas-photo",
  "ai-candy-cane-photo",
  "ai-80s-style",
]);

export function trackFirstCreationEvent(
  action: "intent" | FirstCreationDialogAction,
  context: FirstCreationAnalyticsContext,
) {
  if (context.source !== "tool_runner" || !FIRST_CREATION_TOOL_SLUGS.has(context.toolSlug))
    return false;
  const eventName = {
    intent: "marketing_tool_generate_intent",
    shown: "marketing_tool_first_creation_shown",
    dismiss: "marketing_tool_first_creation_dismiss",
    credits: "marketing_tool_first_creation_choice",
    subscription: "marketing_tool_first_creation_choice",
  }[action];
  return trackAnalyticsEvent(eventName, {
    tool_slug: context.toolSlug,
    ui_source: context.source,
    ...(action === "credits" || action === "subscription" ? { choice: action } : {}),
  });
}

export function buildMarketingToolAnalyticsParams(context: MarketingToolAnalyticsContext) {
  return compactAnalyticsParams({
    aspect_ratio: context.aspectRatio,
    estimated_credits: context.creditsEstimate,
    error_code: context.errorCode,
    error_status: context.errorStatus,
    is_signed_in: context.isSignedIn,
    locale: context.locale,
    model_id: context.modelId,
    page_path: getCurrentPagePath(),
    prompt_category: context.category,
    prompt_edited: context.promptEdited,
    prompt_slug: context.promptSlug,
    result_count: context.resultCount,
    ui_source: context.source,
    task_status: context.taskStatus,
    tool_slug: context.toolSlug,
  });
}

export function trackMarketingToolEvent(eventName: string, context: MarketingToolAnalyticsContext) {
  if (typeof window === "undefined") return false;
  try {
    window.sessionStorage.setItem(
      "berryon:marketing-source",
      JSON.stringify({
        tool_slug: context.toolSlug,
        locale: context.locale,
        model_id: context.modelId,
      }),
    );
  } catch {
    /* Storage can be disabled; analytics must not interrupt the tool. */
  }
  return trackAnalyticsEvent(eventName, buildMarketingToolAnalyticsParams(context));
}

export function trackAnalyticsEvent(eventName: string, params: Record<string, unknown>) {
  if (typeof window === "undefined") return false;
  try {
    const gtag = (window as Window & { gtag?: (...args: unknown[]) => void }).gtag;
    if (typeof gtag !== "function") return false;
    gtag("event", eventName, compactAnalyticsParams(params));
    return true;
  } catch {
    return false;
  }
}

export function trackCheckoutEvent(eventName: string, params: Record<string, unknown>) {
  let attribution: Record<string, unknown> = {};
  try {
    const source = JSON.parse(window.sessionStorage.getItem("berryon:marketing-source") ?? "null");
    if (source && typeof source === "object") {
      attribution = {
        tool_slug: source.tool_slug,
        locale: source.locale,
        model_id: source.model_id,
      };
    }
  } catch {
    /* Optional attribution. */
  }
  return trackAnalyticsEvent(eventName, {
    ...attribution,
    ...params,
    page_path: getCurrentPagePath(),
  });
}

function compactAnalyticsParams(params: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(params)
      .filter(([, value]) => value !== undefined && value !== null && value !== "")
      .map(([key, value]) => [key, normalizeAnalyticsValue(value)]),
  );
}

function normalizeAnalyticsValue(value: unknown) {
  if (typeof value !== "string") return value;
  return value.slice(0, MAX_PARAM_LENGTH);
}

function getCurrentPagePath() {
  if (typeof window === "undefined") return undefined;
  return window.location.pathname;
}
