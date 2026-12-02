import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import * as oauthError from "../../src/lib/oauth-error";

type SocialResult = { data?: { url?: string }; error?: { message: string } };
type SocialOptions = {
  callbackURL: string;
  errorCallbackURL: string;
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

const originalUrl = "https://berryon.ai/tools/test?draft=keep";
const oauthUrl = "https://accounts.google.com/oauth?state=popup";
const hookSource = transformSync(
  readFileSync(new URL("./marketing-popup-login.ts", import.meta.url), "utf8"),
  { loader: "ts", format: "cjs" },
).code;

function setup({ mobile = false, blocked = false, closed = false } = {}) {
  const requests: { options: SocialOptions; result: ReturnType<typeof deferred<SocialResult>> }[] =
    [];
  const opened: string[] = [];
  const notifications: string[] = [];
  const state: unknown[] = [];
  const cleanups: (() => void)[] = [];
  const listeners = new Set<(event: unknown) => void>();
  const intervals = new Map<number, () => void>();
  const popup = {
    location: {
      href: "about:blank",
      replace(url: string) {
        this.href = url;
      },
    },
    closed,
    close() {
      popup.closed = true;
    },
  };
  const window = {
    location: {
      href: originalUrl,
      origin: "https://berryon.ai",
      assign(url: string) {
        this.href = url;
      },
    },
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
    "@/components/auth/email-otp-send": { trackLoginTiming() {} },
    "@/lib/oauth-error": oauthError,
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
    performance,
    navigator: { userAgent: mobile ? "iPhone" : "Desktop" },
    AbortController,
    Error,
  });
  // biome-ignore lint/correctness/useHookAtTopLevel: This VM harness supplies fake hooks to execute the real login hook.
  const hook = module.exports.useMarketingPopupLogin({
    onSuccess: () => notifications.push("success"),
    onError: (error: string) => notifications.push(error),
  });
  return {
    hook,
    requests,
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

test("desktop reserves a popup on click then navigates it to the OAuth URL", async () => {
  const flow = setup();
  const login = flow.hook.login("google");
  assert.deepEqual(flow.opened, ["about:blank"]);
  assert.equal(flow.requests.length, 1);
  assert.equal(flow.requests[0].options.callbackURL, "https://berryon.ai/oauth-callback");
  assert.equal(flow.requests[0].options.errorCallbackURL, "https://berryon.ai/oauth-callback");
  assert.equal(flow.requests[0].options.disableRedirect, true);
  flow.requests[0].result.resolve({ data: { url: oauthUrl } });
  await login;
  assert.equal(flow.popup.location.href, oauthUrl);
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

test("failure and early close dispose the reserved popup", async () => {
  for (const outcome of ["error", "missing-url", "closed"]) {
    const flow = setup();
    const login = flow.hook.login("google");
    if (outcome === "closed") flow.popup.close();
    let result: SocialResult = { data: { url: oauthUrl } };
    if (outcome === "error") result = { error: { message: "Google unavailable" } };
    if (outcome === "missing-url") result = { data: {} };
    flow.requests[0].result.resolve(result);
    await login;
    assert.equal(flow.notifications.length, outcome === "closed" ? 0 : 1);
    assert.equal(flow.popup.closed, true);
    assert.equal(flow.popup.location.href, "about:blank");
    assert.equal(flow.state[0], null);
  }
});

test("cancel, unmount and replacement suppress late OAuth results", async () => {
  for (const action of ["cancel", "unmount", "replace"]) {
    const flow = setup();
    const login = flow.hook.login("google");
    let replacement: Promise<void> | undefined;
    if (action === "unmount") flow.unmount();
    else {
      if (action === "replace") replacement = flow.hook.login("google");
      flow.hook.cancel();
    }
    for (const req of flow.requests) {
      assert.equal(req.options.fetchOptions.signal.aborted, true);
      req.result.resolve({ data: { url: oauthUrl } });
    }
    await login;
    await replacement;
    assert.equal(flow.popup.closed, true);
    assert.equal(flow.popup.location.href, "about:blank");
    assert.equal(flow.intervals.size, 0);
    assert.deepEqual(flow.notifications, []);
  }
});

test("closing a navigated popup restores the Google button", async () => {
  const flow = setup();
  const login = flow.hook.login("google");
  flow.requests[0].result.resolve({ data: { url: oauthUrl } });
  await login;
  flow.popup.close();
  for (const poll of flow.intervals.values()) poll();
  assert.equal(flow.state[0], null);
  assert.equal(flow.intervals.size, 0);
});

test("mobile and blocked popup each use one request with the original return URL", async () => {
  for (const mode of ["mobile", "blocked", "closed"]) {
    const mobile = mode === "mobile";
    const flow = setup({ mobile, blocked: mode === "blocked", closed: mode === "closed" });
    const login = flow.hook.login("google");
    assert.equal(flow.requests.length, 1);
    assert.equal(flow.requests[0].options.callbackURL, originalUrl);
    const errorURL = new URL(flow.requests[0].options.errorCallbackURL);
    assert.equal(errorURL.origin + errorURL.pathname, "https://berryon.ai/login");
    assert.equal(errorURL.searchParams.get("returnTo"), "/tools/test?draft=keep");
    flow.requests[0].result.resolve({ data: { url: oauthUrl } });
    await login;
    assert.deepEqual(flow.opened, mobile ? [] : ["about:blank"]);
    assert.equal(flow.window.location.href, oauthUrl);
  }
});

test("cancelled and failed same-tab requests keep their original page", async () => {
  for (const cancelled of [true, false]) {
    const flow = setup({ blocked: true });
    const login = flow.hook.login("google");
    if (cancelled) flow.hook.cancel();
    flow.requests[0].result.resolve(
      cancelled ? { data: { url: oauthUrl } } : { error: { message: "Failed" } },
    );
    await login;
    assert.equal(flow.window.location.href, originalUrl);
    assert.equal(flow.notifications.length, cancelled ? 0 : 1);
  }
});
