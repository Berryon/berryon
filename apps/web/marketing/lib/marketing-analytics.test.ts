import assert from "node:assert/strict";
import test from "node:test";
import { cartoonStylePages } from "../data/cartoon-style-pages";
import { inlineMarketingToolSlugs } from "../data/tools";
import {
  buildMarketingToolAnalyticsParams,
  type FirstCreationAnalyticsContext,
  trackFirstCreationEvent,
  trackMarketingToolEvent,
} from "./marketing-analytics";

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

test("first-creation events cover Runner pages with only bounded public parameters", () => {
  const calls: unknown[][] = [];
  const previousWindow = globalThis.window;
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      gtag: (...args: unknown[]) => calls.push(args),
      location: { pathname: "/canvas/private-project", search: "?prompt=private" },
      sessionStorage: { setItem: () => assert.fail("must not alter attribution") },
    },
  });
  try {
    const slugs = [
      ...inlineMarketingToolSlugs,
      "photo-to-cartoon",
      ...cartoonStylePages.map((page) => page.slug),
      "ai-thumbnail-generator",
      "clumsy-scribble-generator",
      "seamless-texture-generator",
      "gpt-image-2-5",
      "sketch-to-image",
    ];
    for (const toolSlug of slugs) {
      assert.equal(trackFirstCreationEvent("intent", { toolSlug, source: "tool_runner" }), true);
    }
    const context = {
      toolSlug: "photo-to-crayon",
      source: "tool_runner",
      userId: "private-owner",
      prompt: "private prompt",
      referenceUrl: "https://private.invalid/image",
    } as FirstCreationAnalyticsContext;
    for (const action of ["shown", "dismiss", "credits", "subscription"] as const)
      assert.equal(trackFirstCreationEvent(action, context), true);
    for (const toolSlug of ["/canvas/private-id", "https://private.invalid", "unknown-customer-id"])
      assert.equal(trackFirstCreationEvent("shown", { toolSlug, source: "tool_runner" }), false);
    assert.equal(
      trackFirstCreationEvent("shown", { toolSlug: "photo-to-crayon", source: "private" } as never),
      false,
    );
    assert.equal(calls.length, slugs.length + 4);
    for (const [, name, params] of calls) {
      assert.ok(typeof name === "string" && name.length <= 40);
      assert.deepEqual(
        Object.keys(params as object).sort(),
        name === "marketing_tool_first_creation_choice"
          ? ["choice", "tool_slug", "ui_source"]
          : ["tool_slug", "ui_source"],
      );
    }
    assert.deepEqual(calls.at(-1), [
      "event",
      "marketing_tool_first_creation_choice",
      {
        choice: "subscription",
        tool_slug: "photo-to-crayon",
        ui_source: "tool_runner",
      },
    ]);
  } finally {
    Object.defineProperty(globalThis, "window", { configurable: true, value: previousWindow });
  }
});

test("missing or throwing analytics cannot interrupt a caller", () => {
  const previousWindow = globalThis.window;
  try {
    for (const gtag of [
      undefined,
      () => {
        throw new Error("blocked analytics");
      },
    ]) {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: { gtag, location: { pathname: "/photo-to-crayon" } },
      });
      assert.equal(
        trackFirstCreationEvent("intent", {
          toolSlug: "photo-to-crayon",
          source: "tool_runner",
        }),
        false,
      );
      assert.equal(
        trackMarketingToolEvent("marketing_tool_generate_submit", {
          toolSlug: "photo-to-crayon",
          source: "tool_runner",
        }),
        false,
      );
    }
  } finally {
    Object.defineProperty(globalThis, "window", { configurable: true, value: previousWindow });
  }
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
