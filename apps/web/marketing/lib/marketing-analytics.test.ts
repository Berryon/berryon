import assert from "node:assert/strict";
import test from "node:test";
import { buildMarketingToolAnalyticsParams, trackMarketingToolEvent } from "./marketing-analytics";

test("builds compact marketing tool analytics params without prompt text", () => {
  assert.deepEqual(
    buildMarketingToolAnalyticsParams({
      aspectRatio: "4:5",
      category: "product-photography",
      creditsEstimate: 6,
      isSignedIn: true,
      locale: "en",
      modelId: "gpt-image-2",
      promptEdited: false,
      promptSlug: "navy-field-watch-packshot",
      resultCount: 1,
      source: "submit",
      taskStatus: "succeeded",
      toolSlug: "gpt-image-2",
    }),
    {
      aspect_ratio: "4:5",
      estimated_credits: 6,
      is_signed_in: true,
      locale: "en",
      model_id: "gpt-image-2",
      prompt_category: "product-photography",
      prompt_edited: false,
      prompt_slug: "navy-field-watch-packshot",
      result_count: 1,
      ui_source: "submit",
      task_status: "succeeded",
      tool_slug: "gpt-image-2",
    },
  );
});

test("tracks marketing tool events only when gtag is available", () => {
  const calls: unknown[][] = [];
  const previousWindow = globalThis.window;
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      gtag: (...args: unknown[]) => calls.push(args),
      location: { pathname: "/gpt-image-2" },
    },
  });

  try {
    trackMarketingToolEvent("marketing_tool_generate_submit", {
      modelId: "gpt-image-2",
      promptSlug: "comparison-infographic",
      source: "tool_runner",
      toolSlug: "gpt-image-2",
    });
  } finally {
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: previousWindow,
    });
  }

  assert.deepEqual(calls, [
    [
      "event",
      "marketing_tool_generate_submit",
      {
        model_id: "gpt-image-2",
        page_path: "/gpt-image-2",
        prompt_slug: "comparison-infographic",
        tool_slug: "gpt-image-2",
        ui_source: "tool_runner",
      },
    ],
  ]);
});
