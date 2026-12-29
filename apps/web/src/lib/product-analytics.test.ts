import assert from "node:assert/strict";
import test from "node:test";
import { trackGenerationResultViewed, type ViewedGenerationTask } from "./product-analytics";

function task(id: string, finishedAt = new Date().toISOString()): ViewedGenerationTask {
  return {
    id,
    finishedAt,
    type: "video_generate",
    source: "marketing_tool",
    provider: "apimart",
    providerModel: "kling-4.5",
    results: [{ mediaId: id, url: "https://example.com/0", mediaType: "video" }],
  };
}

test("a result is reported once per browser and old history is ignored", () => {
  const oldWindow = globalThis.window;
  const calls: unknown[][] = [];
  const values = new Map<string, string>();
  const fakeWindow: Record<string, unknown> = {
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    },
  };
  Object.defineProperty(globalThis, "window", { configurable: true, value: fakeWindow });
  const view = { surface: "marketing_tool", toolSlug: "kling-4-5" } as const;
  try {
    assert.equal(trackGenerationResultViewed(task("a"), view), false);
    fakeWindow.gtag = (...args: unknown[]) => calls.push(args);
    assert.equal(trackGenerationResultViewed(task("a"), view), true);
    assert.equal(trackGenerationResultViewed(task("a"), view), false);

    values.set("berryon:analytics:viewed-tasks", JSON.stringify(["seen-before-reload"]));
    assert.equal(trackGenerationResultViewed(task("seen-before-reload"), view), false);
    values.set("berryon:analytics:viewed-tasks", "not json");
    assert.equal(trackGenerationResultViewed(task("b"), view), true);

    const twoDaysAgo = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
    assert.equal(trackGenerationResultViewed(task("old", twoDaysAgo), view), false);

    assert.equal(calls.length, 2);
    assert.deepEqual(calls[0], [
      "event",
      "generation_result_viewed",
      {
        media_type: "video_generate",
        task_source: "marketing_tool",
        provider: "apimart",
        model: "kling-4.5",
        result_count: 1,
        surface: "marketing_tool",
        tool_slug: "kling-4-5",
      },
    ]);
  } finally {
    Object.defineProperty(globalThis, "window", { configurable: true, value: oldWindow });
  }
});
