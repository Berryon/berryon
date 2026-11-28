import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import { parseSync, Visitor } from "oxc-parser";
import {
  type MarketingToolAnalyticsContext,
  trackFirstCreationEvent,
  trackMarketingToolEvent,
} from "../../lib/marketing-analytics";

const source = readFileSync(new URL("./MarketingToolRunner.tsx", import.meta.url), "utf8");
const parsed = parseSync("MarketingToolRunner.tsx", source);
assert.deepEqual(parsed.errors, []);
const callbacks = new Map<string, string>();
new Visitor({
  VariableDeclarator(node) {
    if (node.id.type !== "Identifier" || node.init?.type !== "CallExpression") return;
    if (!["handleSubmit", "submitGeneration"].includes(node.id.name)) return;
    const callback = node.init.arguments[0];
    assert.ok(callback);
    callbacks.set(node.id.name, source.slice(callback.start, callback.end));
  },
  CallExpression(node) {
    if (node.callee.type !== "Identifier" || node.callee.name !== "useEffect") return;
    const callback = node.arguments[0];
    if (!callback) return;
    const text = source.slice(callback.start, callback.end);
    if (text.includes("consumePendingMarketingGeneration")) callbacks.set("resume", text);
  },
}).visit(parsed.program);

function harness() {
  const events: string[] = [];
  let intercepted = true;
  let guardWait: Promise<void> | undefined;
  let pending: Promise<void> | undefined;
  const context: Record<string, unknown> = {
    compact: undefined,
    canSubmit: true,
    sessionPending: false,
    hydrated: true,
    authModalOpen: false,
    authenticatedCloseRef: { current: true },
    submittingRef: { current: false },
    isSignedIn: true,
    sessionData: { user: { id: "owner" } },
    prompt: "test brief",
    isLogoGenerator: false,
    isThumbnail: false,
    recoveryTool: undefined,
    isInternalPromptTool: false,
    selectedPrompt: undefined,
    selectedPromptSlug: "preset",
    referenceImage: null,
    page: { slug: "photo-to-crayon" },
    pendingGenerateAttemptRef: { current: null },
    pendingGenerateKey: "pending",
    lastTaskKey: "last",
    removeStorage() {},
    writeStorage() {},
    consumePendingMarketingGeneration: () => true,
    requestAuth: () => events.push("auth"),
    setAuthModalOpen() {},
    setStatus() {},
    setError() {},
    setTask() {},
    getPromptAspectRatio: () => "1:1",
    trackFirstCreationEvent,
    trackMarketingToolEvent: (name: string) => events.push(name),
    trackResultReady: () => events.push("result"),
    promptFirstPurchase: async (_id: string, analytics: unknown) => {
      events.push("guard");
      assert.equal(
        JSON.stringify(analytics),
        JSON.stringify({ toolSlug: "photo-to-crayon", source: "tool_runner" }),
      );
      if (guardWait) await guardWait;
      return intercepted;
    },
    ensureAppGenerationClearance: async () => {},
    generateMarketingToolImage: async () => {
      events.push("server");
      return { task: { id: "task", status: "succeeded", results: [] } };
    },
  };
  function evaluate(name: string) {
    const callback = callbacks.get(name);
    assert.ok(callback);
    const { code } = transformSync(`(${callback})`, { loader: "tsx", target: "es2022" });
    return runInNewContext(code, context);
  }
  const submit = evaluate("submitGeneration") as () => Promise<void>;
  context.submitGeneration = () => {
    pending = submit();
    return pending;
  };
  const click = evaluate("handleSubmit") as () => void;
  const resume = evaluate("resume") as () => void;
  return {
    context,
    events,
    allow() {
      intercepted = false;
    },
    holdGuard() {
      let release!: () => void;
      guardWait = new Promise<void>((resolve) => {
        release = resolve;
      });
      return release;
    },
    async click() {
      click();
      await pending;
    },
    async resume() {
      resume();
      await pending;
    },
  };
}

test("only explicit clicks record intent; auth resume and closing the guard never resubmit", async () => {
  const calls: unknown[][] = [];
  const previousWindow = globalThis.window;
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      gtag: (...args: unknown[]) => calls.push(args),
    },
  });
  try {
    const h = harness();
    h.context.isSignedIn = false;
    await h.click();
    assert.deepEqual(h.events, ["auth"]);
    h.context.isSignedIn = true;
    await h.resume();
    assert.deepEqual(h.events, ["auth", "guard"]);
    assert.equal(calls.length, 1, "auth resume is the same explicit attempt");
    h.allow();
    await Promise.resolve();
    assert.deepEqual(h.events, ["auth", "guard"], "acknowledgment alone cannot submit");
    await h.click();
    assert.equal(calls.length, 2, "retry requires a second explicit intent");
    assert.deepEqual(h.events, [
      "auth",
      "guard",
      "guard",
      "marketing_tool_generate_submit",
      "server",
      "marketing_tool_generate_accepted",
      "result",
    ]);
  } finally {
    Object.defineProperty(globalThis, "window", { configurable: true, value: previousWindow });
  }
});

test("disabled clicks produce no intent; broken telemetry preserves the full generation path", async () => {
  const telemetryCalls: unknown[] = [];
  const previousWindow = globalThis.window;
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      location: { pathname: "/photo-to-crayon" },
      gtag: (...args: unknown[]) => {
        telemetryCalls.push(args[1]);
        throw new Error("analytics unavailable");
      },
    },
  });
  try {
    const h = harness();
    for (const [key, value] of [
      ["canSubmit", false],
      ["sessionPending", true],
    ] as const) {
      const original = h.context[key];
      h.context[key] = value;
      await h.click();
      assert.deepEqual(h.events, []);
      h.context[key] = original;
    }
    (h.context.submittingRef as { current: boolean }).current = true;
    await h.click();
    assert.deepEqual(h.events, []);
    (h.context.submittingRef as { current: boolean }).current = false;
    assert.equal(telemetryCalls.length, 0);
    await h.click();
    assert.deepEqual(h.events, ["guard"]);
    assert.deepEqual(telemetryCalls, ["marketing_tool_generate_intent"]);
    h.context.trackMarketingToolEvent = (
      name: string,
      params: Partial<MarketingToolAnalyticsContext>,
    ) => {
      h.events.push(name);
      return trackMarketingToolEvent(name, { ...params, toolSlug: "photo-to-crayon" });
    };
    h.context.trackResultReady = () => {
      h.events.push("result");
      return trackMarketingToolEvent("marketing_tool_generate_result", {
        toolSlug: "photo-to-crayon",
        source: "submit",
        taskStatus: "succeeded",
      });
    };
    h.allow();
    await h.click();
    assert.deepEqual(h.events, [
      "guard",
      "guard",
      "marketing_tool_generate_submit",
      "server",
      "marketing_tool_generate_accepted",
      "result",
    ]);
    assert.deepEqual(telemetryCalls, [
      "marketing_tool_generate_intent",
      "marketing_tool_generate_intent",
      "marketing_tool_generate_submit",
      "marketing_tool_generate_accepted",
      "marketing_tool_generate_result",
    ]);
    assert.equal((h.context.submittingRef as { current: boolean }).current, false);
  } finally {
    Object.defineProperty(globalThis, "window", { configurable: true, value: previousWindow });
  }
});

test("a second click during the pending guard cannot add intent or bypass interception", async () => {
  let intentCalls = 0;
  const previousWindow = globalThis.window;
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      gtag: () => {
        intentCalls++;
      },
    },
  });
  try {
    const h = harness();
    const release = h.holdGuard();
    const first = h.click();
    const second = h.click();
    assert.deepEqual(h.events, ["guard"]);
    assert.equal(intentCalls, 1);
    release();
    await Promise.all([first, second]);
    assert.deepEqual(h.events, ["guard"]);
    assert.equal((h.context.submittingRef as { current: boolean }).current, false);
  } finally {
    Object.defineProperty(globalThis, "window", { configurable: true, value: previousWindow });
  }
});
