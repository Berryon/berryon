import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";

type SocialResult = { data?: { url?: string }; error?: { message: string } };
type SocialOptions = {
  callbackURL: string;
  disableRedirect: boolean;
  fetchOptions: { signal: AbortSignal };
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
const originalUrl = "https://berryon.ai/tools/test?draft=keep";
const oauthUrl = "https://accounts.google.com/oauth?state=popup";
const hookSource = transformSync(
  readFileSync(new URL("./marketing-popup-login.ts", import.meta.url), "utf8"),
  { loader: "ts", format: "cjs" },
).code;

function setup({ mobile = false, blocked = false } = {}) {
  const preparation = deferred<void>();
  const requests: { options: SocialOptions; result: ReturnType<typeof deferred<SocialResult>> }[] =
    [];
  const signals: AbortSignal[] = [];
  const opened: string[] = [];
  const notifications: string[] = [];
  const state: unknown[] = [];
  const cleanups: (() => void)[] = [];
  const listeners = new Set<(event: unknown) => void>();
  const intervals = new Map<number, () => void>();
  const popup = {
    closed: false,
    close() {
      popup.closed = true;
    },
  };
  const window = {
    location: { href: originalUrl, origin: "https://berryon.ai" },
    screenX: 0,
    screenY: 0,
    outerWidth: 1200,
    outerHeight: 900,
    open(url: string) {
      opened.push(url);
      return blocked ? null : popup;
    },
    setInterval(callback: () => void) {
      intervals.set(1, callback);
      return 1;
    },
    clearInterval(id: number) {
      intervals.delete(id);
    },
    addEventListener(_type: string, callback: (event: unknown) => void) {
      listeners.add(callback);
    },
    removeEventListener(_type: string, callback: (event: unknown) => void) {
      listeners.delete(callback);
    },
  };
  const dependencies: Record<string, unknown> = {
    react: {
      useRef: (current: unknown) => ({ current }),
      useCallback: (callback: unknown) => callback,
      useState(initial: unknown) {
        const index = state.length;
        state.push(initial);
        return [initial, (value: unknown) => (state[index] = value)];
      },
      useEffect(callback: () => () => void) {
        cleanups.push(callback());
      },
    },
    "@/lib/auth-client": {
      authClient: {
        signIn: {
          social(options: SocialOptions) {
            const result = deferred<SocialResult>();
            requests.push({ options, result });
            return result.promise;
          },
        },
      },
    },
  };
  const module = {
    exports: {} as {
      useMarketingPopupLogin: (options: unknown) => {
        login: (provider: "google") => Promise<void>;
        cancel: () => void;
      };
    },
  };
  runInNewContext(hookSource, {
    module,
    require: (name: string) => dependencies[name],
    window,
    navigator: { userAgent: mobile ? "iPhone" : "Desktop" },
    AbortController,
    Error,
  });
  // biome-ignore lint/correctness/useHookAtTopLevel: This VM harness supplies fake hooks to execute the real login hook.
  const hook = module.exports.useMarketingPopupLogin({
    prepareAuth: (signal: AbortSignal) => {
      signals.push(signal);
      return preparation.promise;
    },
    onCancel: () => notifications.push("cancel"),
    onSuccess: () => notifications.push("success"),
    onError: (error: string) => notifications.push(error),
  });
  return {
    hook,
    preparation,
    requests,
    signals,
    opened,
    notifications,
    state,
    popup,
    window,
    intervals,
    listeners,
    unmount: () => {
      for (const cleanup of cleanups) cleanup();
    },
    message: (source: unknown, origin = window.location.origin) => {
      for (const listener of listeners) {
        listener({ source, origin, data: { type: "oauth-callback", success: true } });
      }
    },
  };
}

test("desktop finishes preparation and URL request before opening OAuth directly", async () => {
  const flow = setup();
  const login = flow.hook.login("google");
  assert.equal(flow.requests.length, 0);
  assert.deepEqual(flow.opened, []);
  flow.preparation.resolve();
  await flush();
  assert.equal(flow.requests.length, 1);
  assert.equal(flow.requests[0].options.callbackURL, "https://berryon.ai/oauth-callback");
  assert.equal(flow.requests[0].options.disableRedirect, true);
  assert.equal(flow.requests[0].options.fetchOptions.signal, flow.signals[0]);
  assert.deepEqual(flow.opened, []);
  flow.requests[0].result.resolve({ data: { url: oauthUrl } });
  await login;
  assert.deepEqual(flow.opened, [oauthUrl]);
  assert.equal(flow.intervals.size, 1);
  flow.message({});
  flow.message(flow.popup, "https://attacker.test");
  assert.deepEqual(flow.notifications, []);
  flow.message(flow.popup);
  assert.deepEqual(flow.notifications, ["success"]);
  assert.equal(flow.popup.closed, true);
  assert.equal(flow.intervals.size, 0);
  assert.equal(flow.state[0], null);
  flow.unmount();
  assert.equal(flow.listeners.size, 0);
});

test("failed preparation or OAuth URL never opens a popup", async () => {
  for (const failure of ["preparation", "social", "missing-url"]) {
    const flow = setup();
    const login = flow.hook.login("google");
    if (failure === "preparation") {
      flow.preparation.reject(new Error("Verification failed"));
    } else {
      flow.preparation.resolve();
      await flush();
      flow.requests[0].result.resolve(
        failure === "social" ? { error: { message: "Google unavailable" } } : { data: {} },
      );
    }
    await login;
    assert.deepEqual(flow.opened, []);
    assert.equal(flow.notifications.length, 1);
    assert.equal(flow.state[0], null);
    flow.unmount();
  }
});

test("cancel, unmount, or replacement suppresses late preparation and OAuth results", async () => {
  for (const phase of ["preparation", "social"]) {
    for (const action of ["cancel", "unmount", "replace"]) {
      const flow = setup();
      const login = flow.hook.login("google");
      if (phase === "social") {
        flow.preparation.resolve();
        await flush();
      }
      let replacement: Promise<void> | undefined;
      if (action === "cancel") flow.hook.cancel();
      if (action === "unmount") flow.unmount();
      if (action === "replace") {
        replacement = flow.hook.login("google");
        flow.hook.cancel();
      }
      assert.equal(flow.signals[0].aborted, true);
      flow.preparation.resolve();
      for (const request of flow.requests) request.result.resolve({ data: { url: oauthUrl } });
      await login;
      await replacement;
      assert.deepEqual(flow.opened, []);
      assert.equal(flow.requests.length, phase === "social" ? 1 : 0);
    }
  }
});

test("closing, cancelling, replacing, or unmounting cleans up the ready popup", async () => {
  for (const action of ["close", "cancel", "replace", "unmount"]) {
    const flow = setup();
    const login = flow.hook.login("google");
    flow.preparation.resolve();
    await flush();
    flow.requests[0].result.resolve({ data: { url: oauthUrl } });
    await login;
    if (action === "close") {
      flow.popup.closed = true;
      for (const poll of flow.intervals.values()) poll();
    }
    if (action === "cancel") flow.hook.cancel();
    if (action === "unmount") flow.unmount();
    if (action === "replace") {
      const replacement = flow.hook.login("google");
      assert.equal(flow.popup.closed, true);
      assert.equal(flow.intervals.size, 0);
      flow.hook.cancel();
      await replacement;
    }
    assert.equal(flow.popup.closed, true);
    assert.equal(flow.intervals.size, 0);
    assert.equal(flow.signals[0].aborted, true);
    assert.deepEqual(flow.notifications, action === "unmount" ? [] : ["cancel"]);
  }
});

test("mobile prepares before requesting a same-tab return and never opens a popup", async () => {
  const flow = setup({ mobile: true });
  const login = flow.hook.login("google");
  assert.equal(flow.requests.length, 0);
  flow.preparation.resolve();
  await flush();
  assert.equal(flow.requests[0].options.callbackURL, originalUrl);
  flow.requests[0].result.resolve({ data: { url: oauthUrl } });
  await login;
  assert.deepEqual(flow.opened, []);
  assert.equal(flow.window.location.href, oauthUrl);
});

test("blocked popup requests a same-tab return without repeating preparation", async () => {
  const flow = setup({ blocked: true });
  const login = flow.hook.login("google");
  flow.preparation.resolve();
  await flush();
  flow.requests[0].result.resolve({ data: { url: oauthUrl } });
  await flush();
  assert.deepEqual(flow.opened, [oauthUrl]);
  assert.equal(flow.signals.length, 1);
  assert.equal(flow.requests.length, 2);
  assert.equal(flow.requests[1].options.callbackURL, originalUrl);
  assert.equal(flow.requests[1].options.fetchOptions.signal, flow.signals[0]);
  assert.equal(flow.window.location.href, originalUrl);
  const sameTabUrl = "https://accounts.google.com/oauth?state=same-tab";
  flow.requests[1].result.resolve({ data: { url: sameTabUrl } });
  await login;
  assert.equal(flow.window.location.href, sameTabUrl);
  assert.equal(flow.intervals.size, 0);
  assert.deepEqual(flow.notifications, []);
});

test("blocked-popup fallback errors and cancellation never navigate the opener", async () => {
  for (const outcome of ["error", "missing-url", "cancel", "unmount"]) {
    const flow = setup({ blocked: true });
    const login = flow.hook.login("google");
    flow.preparation.resolve();
    await flush();
    flow.requests[0].result.resolve({ data: { url: oauthUrl } });
    await flush();
    if (outcome === "cancel") flow.hook.cancel();
    if (outcome === "unmount") flow.unmount();
    const result: SocialResult = { data: { url: oauthUrl } };
    if (outcome === "error") result.error = { message: "Fallback failed" };
    if (outcome === "missing-url") result.data = {};
    flow.requests[1].result.resolve(result);
    await login;
    assert.equal(flow.window.location.href, originalUrl);
    assert.equal(flow.intervals.size, 0);
    if (outcome === "error" || outcome === "missing-url") {
      assert.equal(flow.notifications.length, 1);
      assert.equal(flow.state[0], null);
    }
  }
});
