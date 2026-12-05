import assert from "node:assert/strict";
import test from "node:test";
import type { GenerationTaskSummary } from "@repo/shared";
import {
  trackGenerationCompleted,
  trackNewAccountSignUp,
  trackPaywallShown,
} from "./product-analytics";

type StubWindow = {
  gtag: (...args: unknown[]) => void;
  localStorage: {
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
  };
};

function stubWindow(options: { storageFails?: boolean } = {}) {
  const calls: unknown[][] = [];
  const values = new Map<string, string>();
  const stub: StubWindow = {
    gtag: (...args: unknown[]) => calls.push(args),
    localStorage: {
      getItem: (key) => {
        if (options.storageFails) throw new Error("storage disabled");
        return values.get(key) ?? null;
      },
      setItem: (key, value) => {
        if (options.storageFails) throw new Error("storage disabled");
        values.set(key, value);
      },
    },
  };
  Object.defineProperty(globalThis, "window", { configurable: true, value: stub });
  return { calls, values };
}

function restoreWindow(oldWindow: unknown) {
  Object.defineProperty(globalThis, "window", { configurable: true, value: oldWindow });
}

function lastEvent(calls: unknown[][]) {
  const call = calls.at(-1);
  assert.ok(call, "expected a gtag call");
  assert.equal(call[0], "event");
  return { name: call[1], params: call[2] as Record<string, unknown> };
}

test("sign_up fires once per account and stays silent afterwards", () => {
  const oldWindow = globalThis.window;
  const { calls, values } = stubWindow();
  const justNow = new Date().toISOString();
  try {
    assert.equal(trackNewAccountSignUp({ id: "user-1", createdAt: justNow }), true);
    assert.equal(lastEvent(calls).name, "sign_up");
    assert.equal(values.get("berryon:analytics:seen-user:user-1"), "1");

    assert.equal(trackNewAccountSignUp({ id: "user-1", createdAt: justNow }), false);
    assert.equal(calls.length, 1);
  } finally {
    restoreWindow(oldWindow);
  }
});

test("a returning account on an unrecognized browser is not a sign-up", () => {
  const oldWindow = globalThis.window;
  const { calls } = stubWindow();
  const lastWeek = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  try {
    assert.equal(trackNewAccountSignUp({ id: "user-1", createdAt: lastWeek }), false);
    assert.equal(calls.length, 0);

    // Without a usable creation time nothing is reported either.
    assert.equal(trackNewAccountSignUp({ id: "user-2" }), false);
    assert.equal(trackNewAccountSignUp({ id: "user-3", createdAt: "not-a-date" }), false);
    assert.equal(calls.length, 0);
  } finally {
    restoreWindow(oldWindow);
  }
});

test("sign_up does not report when storage is unavailable", () => {
  const oldWindow = globalThis.window;
  const { calls } = stubWindow({ storageFails: true });
  const justNow = new Date().toISOString();
  try {
    assert.equal(trackNewAccountSignUp({ id: "user-1", createdAt: justNow }), false);
    assert.equal(calls.length, 0);
  } finally {
    restoreWindow(oldWindow);
  }

  const anonymousWindow = globalThis.window;
  const anonymous = stubWindow();
  try {
    assert.equal(trackNewAccountSignUp(null), false);
    assert.equal(anonymous.calls.length, 0);
  } finally {
    restoreWindow(anonymousWindow);
  }
});

test("generation_completed carries the media, model and operation", () => {
  const oldWindow = globalThis.window;
  const { calls } = stubWindow();
  try {
    const task = {
      type: "image",
      source: "ui",
      provider: "apimart",
      providerModel: "seedream-5-lite",
      creditsReserved: 6,
      results: [{ id: "r1" }, { id: "r2" }],
    } as unknown as GenerationTaskSummary;

    assert.equal(trackGenerationCompleted({ task, operation: "generate" }), true);
    const event = lastEvent(calls);
    assert.equal(event.name, "generation_completed");
    assert.equal(event.params.media_type, "image");
    assert.equal(event.params.model, "seedream-5-lite");
    assert.equal(event.params.operation, "generate");
    assert.equal(event.params.result_count, 2);
    assert.equal(event.params.credits_reserved, 6);
  } finally {
    restoreWindow(oldWindow);
  }
});

test("paywall_shown reports the reason and any caller context", () => {
  const oldWindow = globalThis.window;
  const { calls } = stubWindow();
  try {
    assert.equal(trackPaywallShown("first_creation", { tool_slug: "ai-logo-generator" }), true);
    const event = lastEvent(calls);
    assert.equal(event.name, "paywall_shown");
    assert.equal(event.params.reason, "first_creation");
    assert.equal(event.params.tool_slug, "ai-logo-generator");

    assert.equal(
      trackPaywallShown("insufficient_credits", { error_code: "INSUFFICIENT_CREDITS" }),
      true,
    );
    assert.equal(lastEvent(calls).params.reason, "insufficient_credits");
  } finally {
    restoreWindow(oldWindow);
  }
});
