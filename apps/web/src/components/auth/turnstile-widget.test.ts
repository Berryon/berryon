import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import { ApiError } from "@/lib/api";

const widgetSource = readFileSync(resolve(import.meta.dirname, "turnstile-widget.tsx"), "utf8");
const generationHeadersSource = readFileSync(
  resolve(import.meta.dirname, "../../lib/generation-command-headers.ts"),
  "utf8",
);
const canvasProjectMenuSource = readFileSync(
  resolve(import.meta.dirname, "../canvas/canvas-project-menu.tsx"),
  "utf8",
);
const agentClientSource = readFileSync(
  resolve(import.meta.dirname, "../../lib/agent/agent-client.ts"),
  "utf8",
);

test("generation for all users reuses server-side clearance instead of a token per command", () => {
  assert.match(widgetSource, /generationClearancePromise/);
  assert.match(widgetSource, /generationClearanceExpiresAt/);
  assert.match(widgetSource, /fetchGenerationClearanceStatus/);
  assert.match(widgetSource, /\/api\/turnstile\/generation/);
  assert.match(widgetSource, /left-1\/2 top-1\/2/);
  assert.match(generationHeadersSource, /env\.VITE_TURNSTILE_SITE_KEY/);
  assert.doesNotMatch(generationHeadersSource, /VITE_TURNSTILE_ENABLED/);
  assert.doesNotMatch(generationHeadersSource, /isAdmin|queryClient|user\.me/);
  assert.match(generationHeadersSource, /ensureGenerationTurnstileClearance/);
  assert.match(canvasProjectMenuSource, /preloadGenerationTurnstile/);
  assert.doesNotMatch(generationHeadersSource, /CF-Turnstile-Response/);
  assert.doesNotMatch(generationHeadersSource, /generation-tickets|Generation-Ticket/);
  assert.doesNotMatch(agentClientSource, /generationCommandHeaders/);
  assert.match(agentClientSource, /requestGenerationClearance/);
});

test("a failed Turnstile script load can be retried", () => {
  const loaderSource = widgetSource.slice(
    widgetSource.indexOf("function loadTurnstileScript"),
    widgetSource.indexOf("export async function preloadGenerationTurnstile"),
  );

  assert.match(loaderSource, /scriptPromise\.catch/);
  assert.match(loaderSource, /turnstileScriptPromise = null/);
  assert.match(loaderSource, /script\.remove\(\)/);
});

test("reset and unmount reject a pending Turnstile execution", () => {
  const resetSource = widgetSource.slice(
    widgetSource.indexOf("const reset = useCallback"),
    widgetSource.indexOf("const handleToken = useCallback"),
  );
  const effectSource = widgetSource.slice(
    widgetSource.indexOf("useEffect(() =>"),
    widgetSource.indexOf("useImperativeHandle("),
  );

  assert.match(resetSource, /rejectPendingExecution\("Turnstile verification reset"\)/);
  assert.match(effectSource, /void readyPromise\.catch/);
  assert.match(effectSource, /rejectPendingExecution\("Turnstile verification cancelled"\)/);
  assert.doesNotMatch(widgetSource, /["']retry["']\s*:/);
});

type ChallengeOptions = {
  appearance: string;
  execution: string;
  callback: (token: string) => void;
  "error-callback": (code: string) => void;
  "timeout-callback": () => void;
  "refresh-timeout": string;
};
type ClearanceExports = {
  ensureGenerationTurnstileClearance: (
    siteKey: string,
    apiUrl: string,
    refresh?: boolean,
  ) => Promise<void>;
  preloadGenerationTurnstile: (apiUrl: string) => Promise<void>;
  GenerationVerificationTimeoutError: new () => Error;
  GenerationVerificationError: new (code?: string) => Error & { readonly code?: string };
};
const widgetCode = transformSync(widgetSource, {
  loader: "tsx",
  format: "cjs",
  jsx: "automatic",
}).code;
const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

function browserHarness(renderFailure?: { code: string | number } | { error: Error }) {
  const scripts: (EventTarget & { id: string; remove: () => void })[] = [];
  const containers: { remove: () => void }[] = [];
  const widgets: ChallengeOptions[] = [];
  const removedWidgets: string[] = [];
  const containerRemovals: unknown[] = [];
  const executedWidgets: string[] = [];
  const resetWidgets: string[] = [];
  const retryDelays: number[] = [];
  const pendingRetries = new Set<ReturnType<typeof setTimeout>>();
  const registry = new Map<
    string,
    { options: ChallengeOptions; retryTimer?: ReturnType<typeof setTimeout> }
  >();
  const requests: RequestInit[] = [];
  const sdkFailure = (code: string | number, index = 0) => {
    const id = `widget-${index + 1}`;
    const widget = registry.get(id)!;
    widget.options["error-callback"](String(code));
    // Cached SDK schedules after the app callback; numeric 200100 skips ordinary retry.
    if (code === 200100) return;
    const delay = code === 300030 || code === 300031 ? 0 : 10_000;
    retryDelays.push(delay);
    widget.retryTimer = setTimeout(() => {
      pendingRetries.delete(widget.retryTimer!);
      resetWidgets.push(id);
      assert.ok(registry.has(id), "Nothing to reset found for provided container");
    }, delay);
    pendingRetries.add(widget.retryTimer);
  };
  const turnstile = {
    render: (_container: unknown, options: ChallengeOptions) => {
      if (renderFailure && "error" in renderFailure) throw renderFailure.error;
      widgets.push(options);
      const id = `widget-${widgets.length}`;
      registry.set(id, { options });
      if (renderFailure && "code" in renderFailure) sdkFailure(renderFailure.code);
      return id;
    },
    execute: (id: string) => executedWidgets.push(id),
    remove: (id: string) => {
      removedWidgets.push(id);
      const retryTimer = registry.get(id)?.retryTimer;
      if (retryTimer !== undefined) {
        clearTimeout(retryTimer);
        pendingRetries.delete(retryTimer);
      }
      registry.delete(id);
    },
  };
  const window: { turnstile?: typeof turnstile } = { turnstile };
  const expired = () => ({
    ok: true,
    json: async () => ({ success: true, data: { active: false } }),
  });
  const active = () => ({
    ok: true,
    json: async () => ({
      success: true,
      data: { active: true, expiresAt: new Date(Date.now() + 600_000).toISOString() },
    }),
  });
  let respond = async (
    _init: RequestInit,
  ): Promise<{ ok: boolean; json: () => Promise<unknown> }> => expired();
  const module = { exports: {} };
  runInNewContext(widgetCode, {
    module,
    require: (name: string) => {
      if (name === "react") return { forwardRef: (value: unknown) => value };
      if (name === "@/lib/api") return { ApiError };
      if (name === "@/i18n") {
        return {
          i18n: {
            t: (key: string) => {
              const messages: Record<string, string> = {
                "common:errors.generationVerificationFailed":
                  "Verification failed. Please try again.",
                "common:errors.generationVerificationClock":
                  "Check your device date and time, then refresh the page and try again.",
              };
              assert.ok(key in messages, `Unexpected translation key: ${key}`);
              return messages[key];
            },
          },
        };
      }
      return {};
    },
    window,
    document: {
      getElementById: () => scripts[0] ?? null,
      createElement: (tag: string) => {
        if (tag === "script") {
          const script = Object.assign(new EventTarget(), {
            id: "",
            remove: () => scripts.splice(scripts.indexOf(script), 1),
          });
          return script;
        }
        const container = {
          remove: () => {
            containerRemovals.push(container);
            const index = containers.indexOf(container);
            if (index !== -1) containers.splice(index, 1);
          },
        };
        return container;
      },
      head: { appendChild: (script: (typeof scripts)[number]) => scripts.push(script) },
      body: { appendChild: (container: (typeof containers)[number]) => containers.push(container) },
    },
    fetch: (_url: URL, init: RequestInit) => {
      requests.push(init);
      return respond(init);
    },
    setTimeout,
    clearTimeout,
    queueMicrotask,
    Date,
    URL,
    AbortController,
    AbortSignal: { any: undefined },
    Error,
  });
  const exports = module.exports as ClearanceExports;
  return {
    ...exports,
    start: () => exports.ensureGenerationTurnstileClearance("site-key", "https://example.com"),
    scripts,
    containers,
    widgets,
    removedWidgets,
    containerRemovals,
    executedWidgets,
    resetWidgets,
    retryDelays,
    pendingRetries,
    registry,
    sdkFailure,
    requests,
    window,
    turnstile,
    active,
    expired,
    respond: (response: typeof respond) => {
      respond = response;
    },
  };
}

function stall(signal: AbortSignal) {
  return new Promise<never>((_resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
}

test("stalled script times out, removes listeners/script, and allows an explicit retry", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const h = browserHarness();
  delete h.window.turnstile;
  const first = h.start();
  const rejected = assert.rejects(first, h.GenerationVerificationTimeoutError);
  await flush();
  const oldScript = h.scripts[0];
  t.mock.timers.tick(20_000);
  await rejected;
  assert.equal(h.scripts.length, 0);
  assert.equal(h.widgets.length, 0);
  assert.equal(h.requests.length, 1);
  const retry = h.start();
  await flush();
  h.window.turnstile = h.turnstile;
  oldScript.dispatchEvent(new Event("load"));
  await flush();
  assert.equal(h.widgets.length, 0, "an old load event cannot release the retry");
  h.scripts[0].dispatchEvent(new Event("load"));
  await flush();
  h.respond(async () => h.active());
  h.widgets[0].callback("token");
  await retry;
  assert.equal(h.containers.length, 0);
});

test("stalled challenge cleans up and ignores late callbacks while an explicit retry succeeds", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const h = browserHarness();
  const first = h.start();
  const rejected = assert.rejects(first, h.GenerationVerificationTimeoutError);
  await flush();
  const oldWidget = h.widgets[0];
  t.mock.timers.tick(90_000);
  await rejected;
  assert.deepEqual(h.removedWidgets, ["widget-1"]);
  assert.equal(h.containers.length, 0);
  oldWidget.callback("late-token");
  oldWidget["error-callback"]("300020");
  await flush();
  assert.equal(h.requests.length, 1, "late callbacks must not send a verification POST");
  const retry = h.start();
  await flush();
  assert.equal(h.widgets.length, 2);
  h.respond(async () => h.active());
  h.widgets[1].callback("retry-token");
  await retry;
  assert.equal(h.containers.length, 0);
  assert.deepEqual(h.removedWidgets, ["widget-1", "widget-2"]);
});

test("generation verification is shown on execution and an interactive timeout allows retry", async () => {
  const h = browserHarness();
  const first = h.start();
  const rejected = assert.rejects(first, h.GenerationVerificationTimeoutError);
  await flush();
  const widget = h.widgets[0];
  assert.equal(widget.execution, "execute");
  assert.equal(widget.appearance, "execute");
  assert.equal(widget["refresh-timeout"], "never");
  assert.deepEqual(h.executedWidgets, ["widget-1"]);

  widget["timeout-callback"]();
  await rejected;
  assert.deepEqual(h.removedWidgets, ["widget-1"]);
  assert.equal(h.containers.length, 0);
  assert.equal(h.requests.length, 1);

  const retry = h.start();
  await flush();
  assert.deepEqual(h.executedWidgets, ["widget-1", "widget-2"]);
  h.respond(async () => h.active());
  h.widgets[1].callback("retry-token");
  await retry;
  assert.equal(h.requests.filter((request) => request.method === "POST").length, 1);
});

test("clearance GET and POST return an unauthorized error for an expired session", async () => {
  for (const method of ["GET", "POST"]) {
    const h = browserHarness();
    h.respond(async (init) =>
      (init.method ?? "GET") === method ? new Response(null, { status: 401 }) : h.expired(),
    );
    const rejected = assert.rejects(h.start(), (error) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.code, "UNAUTHORIZED");
      assert.equal(error.status, 401);
      return true;
    });
    if (method === "POST") {
      await flush();
      h.widgets[0].callback("token");
    }
    await rejected;
    assert.equal(h.containers.length, 0);
    assert.deepEqual(h.executedWidgets, method === "GET" ? [] : ["widget-1"]);
    assert.deepEqual(h.removedWidgets, method === "GET" ? [] : ["widget-1"]);
    assert.deepEqual(
      h.requests.map((request) => request.method ?? "GET"),
      method === "GET" ? ["GET"] : ["GET", "POST"],
    );
  }
});

test("clearance GET, POST and response-body stalls abort after 15 seconds and remain retryable", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  for (const phase of ["GET", "POST", "body"]) {
    const h = browserHarness();
    h.respond(async (init) => {
      if (phase === "GET" || init.method === "POST") {
        if (phase === "body") return { ok: true, json: () => stall(init.signal!) };
        return stall(init.signal!);
      }
      return h.expired();
    });
    const first = h.start();
    const rejected = assert.rejects(first, h.GenerationVerificationTimeoutError);
    await flush();
    if (phase !== "GET") h.widgets[0].callback("token");
    await flush();
    t.mock.timers.tick(15_000);
    await rejected;
    assert.equal(h.requests.at(-1)!.signal!.aborted, true);
    assert.equal(h.containers.length, 0);
    h.respond(async () => h.active());
    await h.start();
  }
});

test("late verification responses cannot cache clearance after challenge failure", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const h = browserHarness();
  let finishPost!: (value: ReturnType<typeof h.active>) => void;
  h.respond(async (init) =>
    init.method === "POST"
      ? new Promise((resolve) => {
          finishPost = resolve;
        })
      : h.expired(),
  );
  const first = h.start();
  const rejected = assert.rejects(first, /[Vv]erification failed/);
  await flush();
  h.widgets[0].callback("token");
  h.widgets[0]["error-callback"]("300020");
  await rejected;
  assert.equal(h.requests[1].signal!.aborted, true);
  finishPost(h.active());
  await flush();
  h.respond(async () => h.active());
  await h.start();
  assert.equal(h.requests.length, 3, "retry must check the server rather than use late success");
  assert.equal(h.containers.length, 0);
});

test("successful verification deduplicates callers and tokens, cleans up and caches clearance", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const h = browserHarness();
  const first = h.start();
  assert.equal(h.start(), first);
  await flush();
  h.respond(async () => h.active());
  h.widgets[0].callback("token");
  h.widgets[0].callback("duplicate-token");
  await first;
  assert.equal(h.requests.length, 2);
  assert.equal(h.requests[1].method, "POST");
  assert.deepEqual({ ...h.requests[1].headers }, { "CF-Turnstile-Response": "token" });
  assert.equal(h.containers.length, 0);
  assert.deepEqual(h.removedWidgets, ["widget-1"]);
  h.widgets[0].callback("late-token");
  await h.start();
  t.mock.timers.tick(90_000);
  await h.start();
  assert.equal(h.requests.length, 2);
});

test("verification and challenge abort work when AbortSignal.any is unavailable", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const h = browserHarness();
  const first = h.start();
  await flush();
  h.respond(async () => h.active());
  h.widgets[0].callback("token");
  await first;
  assert.equal(h.requests.length, 2);
  assert.equal(h.containers.length, 0);

  const failed = browserHarness();
  failed.respond(async (init) => (init.method === "POST" ? stall(init.signal!) : failed.expired()));
  const pending = failed.start();
  const rejection = assert.rejects(pending, /[Vv]erification failed/);
  await flush();
  failed.widgets[0].callback("token");
  failed.widgets[0]["error-callback"]("300020");
  await rejection;
  await flush();
  assert.equal(failed.requests[1].signal!.aborted, true);
  assert.equal(failed.containers.length, 0);
  assert.deepEqual(failed.removedWidgets, ["widget-1"]);
  t.mock.timers.tick(90_000);
  assert.equal(failed.requests.length, 2);
});

for (const [code, delay] of [
  [200100, null],
  ["200100", 10_000],
  [300020, 10_000],
  ["600010", 10_000],
  [300030, 0],
  [300031, 0],
] as const) {
  test(`SDK retry after error callback is cancelled for ${typeof code} ${code}`, async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
    const h = browserHarness();
    let rejections = 0;
    const first = h.start();
    const rejected = assert.rejects(first, (error) => {
      rejections++;
      assert.ok(error instanceof h.GenerationVerificationError);
      assert.equal(error.code, String(code));
      if (String(code) === "200100") {
        assert.equal(
          error.message,
          "Check your device date and time, then refresh the page and try again.",
        );
      } else {
        assert.equal(error.message, "Verification failed. Please try again.");
      }
      return true;
    });
    await flush();
    h.sdkFailure(code);
    assert.deepEqual(h.retryDelays, delay === null ? [] : [delay]);
    await rejected;
    assert.doesNotThrow(() => t.mock.timers.tick(10_000));
    assert.equal(h.pendingRetries.size, 0);
    assert.deepEqual(h.resetWidgets, []);
    h.widgets[0]["error-callback"](String(code));
    h.widgets[0].callback("late-token");
    await flush();
    assert.equal(rejections, 1);
    assert.deepEqual(h.removedWidgets, ["widget-1"]);
    assert.equal(h.containerRemovals.length, 1);
    assert.equal(h.registry.size, 0);
    assert.equal(h.requests.length, 1, "initial challenge failure must not POST verification");
    const retry = h.start();
    await flush();
    assert.equal(h.widgets.length, 2, "an explicit retry must render a fresh widget");
    h.respond(async () => h.active());
    h.widgets[1].callback("retry-token");
    await retry;
    assert.equal(h.requests.filter((request) => request.method === "POST").length, 1);
    assert.deepEqual(h.removedWidgets, ["widget-1", "widget-2"]);
    assert.equal(h.containerRemovals.length, 2);
    assert.equal(h.registry.size, 0);
  });
}

test("a synchronous render error callback disposes its returned widget exactly once", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const h = browserHarness({ code: 300030 });
  await assert.rejects(h.start());
  await flush();
  assert.doesNotThrow(() => t.mock.timers.tick(90_000));
  assert.deepEqual(h.removedWidgets, ["widget-1"]);
  assert.equal(h.containerRemovals.length, 1);
  assert.equal(h.executedWidgets.length, 0);
  assert.equal(h.registry.size, 0);
  assert.equal(h.pendingRetries.size, 0);
  assert.equal(h.requests.length, 1);
});

test("a thrown render error cleans up its container without attempting widget disposal", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const error = new Error("render failed");
  const h = browserHarness({ error });
  await assert.rejects(h.start(), (actual) => actual === error);
  await flush();
  t.mock.timers.tick(90_000);
  assert.equal(h.containerRemovals.length, 1);
  assert.equal(h.containers.length, 0);
  assert.deepEqual(h.removedWidgets, []);
  assert.equal(h.requests.length, 1);
});

test("exempt submissions reuse the status until refresh or expiry", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const h = browserHarness();
  delete h.window.turnstile;
  h.respond(async () => ({
    ok: true,
    json: async () => ({
      success: true,
      data: { active: false, exempt: true, reason: "trusted", expiresAt: null },
    }),
  }));
  await h.preloadGenerationTurnstile("https://example.com");
  await h.start();
  await h.start();
  assert.equal(h.requests.length, 1);
  await h.ensureGenerationTurnstileClearance("site-key", "https://example.com", true);
  assert.equal(h.requests.length, 2);
  t.mock.timers.tick(300_000);
  await h.start();
  assert.equal(h.requests.length, 3);
  assert.equal(h.scripts.length, 0);
  assert.equal(h.widgets.length, 0);
  assert.equal(h.executedWidgets.length, 0);
});
