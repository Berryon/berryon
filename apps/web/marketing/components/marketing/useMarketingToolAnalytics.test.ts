import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

test("marketing terminal events distinguish async failure and cancellation and dedupe repeated polls", () => {
  const events: string[] = [];
  const module = {
    exports: {} as {
      useMarketingToolAnalytics: (args: unknown) => {
        trackResultReady: (task: unknown, source: string) => void;
      };
    },
  };
  const code = ts.transpileModule(
    readFileSync(new URL("./useMarketingToolAnalytics.ts", import.meta.url), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } },
  ).outputText;
  runInNewContext(code, {
    exports: module.exports,
    require: (name: string) => {
      if (name === "react")
        return { useRef: (current: unknown) => ({ current }), useCallback: (fn: unknown) => fn };
      if (name.includes("marketing-analytics"))
        return {
          trackMarketingToolEvent: (event: string) => {
            events.push(event);
            return true;
          },
        };
      return { estimateMarketingToolCredits: () => 1, getPromptAspectRatio: () => "1:1" };
    },
  });
  const analytics = module.exports.useMarketingToolAnalytics({
    isSignedIn: true,
    locale: "en",
    toolSlug: "ai-logo-generator",
  });
  for (const status of ["running", "failed", "failed", "succeeded", "succeeded"]) {
    analytics.trackResultReady({ id: "retryable-task", status }, "poll");
  }
  analytics.trackResultReady({ id: "other-task", status: "cancelled" }, "poll");
  assert.deepEqual(events, [
    "marketing_tool_generate_failed",
    "marketing_tool_generate_result",
    "marketing_tool_generate_cancelled",
  ]);
});
