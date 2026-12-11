/**
 * Bug class: generation verification that hangs, leaks Turnstile widgets or containers, sends a
 * stale verification, caches a late success, or hides an expired session behind a generic error.
 * Guards: 1b5d3c73e (401 restores login), 3592ec695 (bounded waits), b999fbaf1 (dispose widgets
 * after SDK callbacks), 706a0bcd4 (widget survives callback updates), e90b7bd57 (hardened flows),
 * 25d5802b5 (reuse pre-clearance), 0e5b8bee0 and 5e8151c71 (show the challenge on execution).
 *
 * Model-based property: random sequences of verification attempts, each with a random server
 * status, Turnstile SDK callbacks, verification response, late callbacks, and elapsed time, run
 * against the real module. After every attempt, the outcome matches a small reference model and
 * nothing is left behind.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { ApiError } from "@/lib/api";
import { browserHarness, flush, stall } from "./turnstile-widget.test-harness";

type StatusResponse =
  | "active"
  | "expired"
  | "exempt"
  | "badExpiry"
  | "unauthorized"
  | "error"
  | "stall";
type VerifyResponse = "active" | "expired" | "unauthorized" | "error" | "stall";
type SdkEvent =
  | { kind: "token"; token: string }
  | { kind: "emptyToken" }
  | { kind: "error"; code: number }
  | { kind: "timeout" }
  | { kind: "unsupported" };
type Attempt = {
  gapMs: number;
  refresh: boolean;
  callers: number;
  status: StatusResponse;
  sdk: SdkEvent[];
  verify: VerifyResponse;
  late: SdkEvent[];
};
type Expected =
  | { ok: true; ttlMs: number | null }
  | { ok: false; error: "unauthorized" | "timeout" | "sdk" | "other"; code?: number };

const sdkEvent: fc.Arbitrary<SdkEvent> = fc.oneof(
  {
    weight: 4,
    arbitrary: fc
      .constantFrom("tok-a", "tok-b")
      .map((token) => ({ kind: "token" as const, token })),
  },
  { weight: 1, arbitrary: fc.constant({ kind: "emptyToken" as const }) },
  {
    weight: 2,
    arbitrary: fc
      .constantFrom(200100, 300020, 300030, 110200, 600010)
      .map((code) => ({ kind: "error" as const, code })),
  },
  { weight: 1, arbitrary: fc.constant({ kind: "timeout" as const }) },
  { weight: 1, arbitrary: fc.constant({ kind: "unsupported" as const }) },
);

const attempt: fc.Arbitrary<Attempt> = fc.record({
  gapMs: fc.constantFrom(0, 1_000, 290_000, 400_000, 700_000),
  refresh: fc.boolean(),
  callers: fc.integer({ min: 1, max: 3 }),
  status: fc.constantFrom<StatusResponse>(
    "active",
    "expired",
    "expired",
    "exempt",
    "badExpiry",
    "unauthorized",
    "error",
    "stall",
  ),
  // An empty list is a challenge that never answers.
  sdk: fc.array(sdkEvent, { maxLength: 3 }),
  verify: fc.constantFrom<VerifyResponse>(
    "active",
    "active",
    "expired",
    "unauthorized",
    "error",
    "stall",
  ),
  late: fc.array(sdkEvent, { maxLength: 2 }),
});

const ACTIVE_TTL_MS = 600_000;
const EXEMPT_TTL_MS = 300_000;
const EXPIRY_BUFFER_MS = 5_000;

/** Reference model for one attempt that reaches the server. */
function expectedOutcome(a: Attempt): Expected {
  switch (a.status) {
    case "active":
      return { ok: true, ttlMs: ACTIVE_TTL_MS };
    case "exempt":
      return { ok: true, ttlMs: EXEMPT_TTL_MS };
    case "unauthorized":
      return { ok: false, error: "unauthorized" };
    case "error":
      return { ok: false, error: "other" };
    case "stall":
      return { ok: false, error: "timeout" };
  }
  // The challenge handles callbacks in order: the first failure wins, a token starts one
  // verification, and callbacks during verification other than failures are ignored.
  let verifying = false;
  for (const event of a.sdk) {
    if (event.kind === "token") {
      verifying = true;
      continue;
    }
    if (event.kind === "emptyToken") {
      if (verifying) continue;
      return { ok: false, error: "other" };
    }
    if (event.kind === "error") return { ok: false, error: "sdk", code: event.code };
    if (event.kind === "timeout") return { ok: false, error: "timeout" };
    return { ok: false, error: "other" };
  }
  if (!verifying) return { ok: false, error: "timeout" };
  switch (a.verify) {
    case "active":
      return { ok: true, ttlMs: ACTIVE_TTL_MS };
    case "unauthorized":
      return { ok: false, error: "unauthorized" };
    case "stall":
      return { ok: false, error: "timeout" };
    default:
      return { ok: false, error: "other" };
  }
}

function fire(h: ReturnType<typeof browserHarness>, index: number, event: SdkEvent) {
  const widget = h.widgets[index];
  if (event.kind === "token") widget.callback(event.token);
  else if (event.kind === "emptyToken") widget.callback("");
  // Like the real SDK, an error callback schedules a retry that disposal must cancel.
  else if (event.kind === "error")
    h.registry.has(`widget-${index + 1}`)
      ? h.sdkFailure(event.code, index)
      : widget["error-callback"](String(event.code));
  else if (event.kind === "timeout") widget["timeout-callback"]();
  else (widget as unknown as { "unsupported-callback"?: () => void })["unsupported-callback"]?.();
}

test("generation verification matches the reference model and always cleans up", async (t) => {
  await fc.assert(
    fc.asyncProperty(fc.array(attempt, { minLength: 1, maxLength: 4 }), async (attempts) => {
      // A fresh clock per run, so a failed run's timers cannot leak into the next one.
      t.mock.timers.reset();
      t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
      const h = browserHarness();
      let current: Attempt = attempts[0];
      h.respond(async (init) => {
        const isVerify = init.method === "POST";
        const response = isVerify ? current.verify : current.status;
        if (response === "stall") return stall(init.signal!);
        if (response === "unauthorized" || response === "error") {
          return new Response(null, { status: response === "unauthorized" ? 401 : 500 });
        }
        if (response === "active") return h.active();
        if (response === "exempt") {
          return {
            ok: true,
            json: async () => ({ success: true, data: { active: false, exempt: true } }),
          };
        }
        if (response === "badExpiry") {
          return {
            ok: true,
            json: async () => ({ success: true, data: { active: true, expiresAt: "soon" } }),
          };
        }
        return h.expired();
      });

      let cachedUntil = 0;
      for (const [index, a] of attempts.entries()) {
        current = a;
        const context = JSON.stringify({ index, attempts });
        t.mock.timers.tick(a.gapMs);
        if (a.refresh) cachedUntil = 0;
        const cacheHit = Date.now() + EXPIRY_BUFFER_MS < cachedUntil;
        const requestsBefore = h.requests.length;
        const widgetsBefore = h.widgets.length;

        let outcome: { ok: true } | { ok: false; error: unknown } | undefined;
        const callers = Array.from({ length: a.callers }, (_, caller) =>
          h.ensureGenerationTurnstileClearance(
            "site-key",
            "https://example.com",
            a.refresh && caller === 0,
          ),
        );
        void Promise.all(callers).then(
          () => {
            outcome = { ok: true };
          },
          (error: unknown) => {
            outcome = { ok: false, error };
          },
        );
        await flush();

        if (h.widgets.length > widgetsBefore) {
          for (const event of a.sdk) fire(h, widgetsBefore, event);
          await flush();
        }
        // Every wait is bounded: the challenge gives up after 90 seconds at most.
        for (let elapsed = 0; outcome === undefined && elapsed <= 120_000; elapsed += 5_000) {
          t.mock.timers.tick(5_000);
          await flush();
        }
        assert.ok(outcome, `attempt never settled: ${context}`);
        const settledAt = Date.now();

        const requests = h.requests.slice(requestsBefore);
        if (cacheHit) {
          assert.equal(requests.length, 0, `cached clearance must not call the server: ${context}`);
          assert.ok(outcome.ok, context);
        } else {
          const expected = expectedOutcome(a);
          assert.equal(requests[0]?.method ?? "GET", "GET", context);
          assert.ok(requests.length >= 1 && requests.length <= 2, context);
          assert.equal(requests.filter((r) => r.method === "POST").length <= 1, true, context);
          assert.equal(outcome.ok, expected.ok, `outcome ${JSON.stringify(outcome)}: ${context}`);
          if (expected.ok) {
            if (expected.ttlMs !== null) cachedUntil = settledAt + expected.ttlMs;
          } else {
            const error = (outcome as { error: unknown }).error;
            if (expected.error === "unauthorized") {
              assert.ok(error instanceof ApiError, context);
              assert.equal(error.code, "UNAUTHORIZED", context);
              assert.equal(error.status, 401, context);
            } else {
              assert.ok(!(error instanceof ApiError), `only a 401 means signed out: ${context}`);
            }
            if (expected.error === "timeout") {
              assert.ok(error instanceof h.GenerationVerificationTimeoutError, context);
            }
            if (expected.error === "sdk") {
              assert.ok(error instanceof h.GenerationVerificationError, context);
              assert.equal(error.code, String(expected.code), context);
            }
          }
        }

        // Late callbacks after settlement must not verify, cache, or render anything.
        const requestsAfterSettle = h.requests.length;
        if (h.widgets.length > widgetsBefore) {
          for (const event of a.late) fire(h, widgetsBefore, event);
        }
        await flush();
        assert.equal(
          h.requests.length,
          requestsAfterSettle,
          `late callback sent a request: ${context}`,
        );
        // Nothing is left behind: no container, no live widget, no pending SDK retry.
        assert.equal(h.containers.length, 0, `leaked container: ${context}`);
        assert.equal(h.registry.size, 0, `leaked widget: ${context}`);
        assert.equal(h.pendingRetries.size, 0, `leaked SDK retry: ${context}`);
        assert.equal(h.widgets.length - widgetsBefore <= 1, true, context);
      }
    }),
    { numRuns: 300 },
  );
});
