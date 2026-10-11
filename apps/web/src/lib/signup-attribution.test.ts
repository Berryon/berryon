import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import * as shared from "@repo/shared";
import * as authPlugins from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { transformSync } from "esbuild";
import { hcWithType } from "../../../api/src/client";
import { stripLocaleFromPath } from "../../marketing/lib/i18n";

type Attribution = typeof import("./signup-attribution");
const attributionSource = readFileSync(new URL("./signup-attribution.ts", import.meta.url), "utf8");
const authSource = readFileSync(new URL("./auth-client.ts", import.meta.url), "utf8");
const MAX_AGE_MS = shared.SIGNUP_ATTRIBUTION_MAX_AGE_SECONDS * 1000;

function createHarness(
  options: {
    fetch?: typeof fetch;
    storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">;
    url?: string;
    referrer?: string;
    setTimeout?: typeof setTimeout;
    clearTimeout?: typeof clearTimeout;
  } = {},
) {
  const values = new Map<string, string>();
  const storage = options.storage ?? {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
  const fetch = options.fetch ?? (async () => Response.json({ success: true }));
  const window = {
    location: new URL(options.url ?? "https://berryon.art/pricing"),
    sessionStorage: storage,
  };
  const document = { referrer: options.referrer ?? "" };
  const module = { exports: {} as Attribution };
  runInNewContext(transformSync(attributionSource, { loader: "ts", format: "cjs" }).code, {
    module,
    require: (name: string) => {
      if (name === "@repo/shared") return shared;
      if (name === "@repo/api/client") return { hcWithType };
      if (name === "../../marketing/lib/i18n") return { stripLocaleFromPath };
      throw new Error(`Unexpected dependency: ${name}`);
    },
    window,
    document,
    fetch,
    URL,
    AbortController,
    setTimeout: options.setTimeout ?? setTimeout,
    clearTimeout: options.clearTimeout ?? clearTimeout,
  });

  function loadAuth() {
    const authModule = { exports: {} as { authClient: ReturnType<typeof createAuthClient> } };
    runInNewContext(transformSync(authSource, { loader: "ts", format: "cjs" }).code, {
      module: authModule,
      require: (name: string) => {
        if (name === "./signup-attribution") return module.exports;
        if (name === "../env") {
          return { env: { VITE_API_URL: "https://berryon.art", VITE_GOOGLE_CLIENT_ID: "" } };
        }
        if (name === "better-auth/client/plugins") return authPlugins;
        if (name === "better-auth/react") {
          return {
            createAuthClient: (config: Parameters<typeof createAuthClient>[0]) =>
              createAuthClient({
                ...config,
                fetchOptions: { ...config?.fetchOptions, customFetchImpl: fetch },
              }),
          };
        }
        throw new Error(`Unexpected dependency: ${name}`);
      },
      window,
      document,
    });
    return authModule.exports.authClient;
  }
  return { lib: module.exports, values, storage, loadAuth };
}

function plain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

test("public landing capture strips supported locales and never stores URLs or private content", () => {
  const { lib } = createHarness();
  for (const locale of ["", "/en", "/zh-CN", "/ja", "/ko"]) {
    for (const path of shared.signupLandingPaths) {
      const touch = lib.parseSignupFirstTouch({
        url: `https://berryon.art${locale}${path}?token=secret&prompt=private#content`,
        referrer: "",
      });
      assert.equal(touch?.landingPath, path);
      assert.equal(JSON.stringify(touch).includes("secret"), false);
      assert.equal(JSON.stringify(touch).includes("https:"), false);
    }
  }
  for (const path of [
    "/review/invite/secret",
    "/zh-CN/review/project/id",
    "/project/id",
    "/projects/id",
    "/canvas/id",
    "/login",
    "/register",
    "/oauth-callback",
    "/app",
    "/assets/private",
    "/brand-kits/private",
    "/settings",
  ]) {
    assert.equal(
      lib.parseSignupFirstTouch({ url: `https://berryon.art${path}?token=secret`, referrer: "" }),
      null,
    );
  }
  const unknown = lib.parseSignupFirstTouch({
    url: "https://berryon.art/unobserved-public-tool?prompt=secret#private",
    referrer: "",
  });
  assert.equal(unknown?.landingPath, null);
  assert.equal(JSON.stringify(unknown).includes("unobserved"), false);
  assert.equal(lib.parseSignupFirstTouch({ url: "not a URL", referrer: "" }), null);
  assert.equal(lib.parseSignupFirstTouch({ url: "file:///pricing", referrer: "" }), null);
});

test("real AI, search and social referrers use finite claims; internal navigation does not reattribute", () => {
  const { lib } = createHarness();
  for (const [host, source, medium] of [
    ["chatgpt.com", "chatgpt", "referral"],
    ["chat.openai.com", "chatgpt", "referral"],
    ["www.perplexity.ai", "perplexity", "referral"],
    ["claude.ai", "claude", "referral"],
    ["gemini.google.com", "gemini", "referral"],
    ["copilot.microsoft.com", "copilot", "referral"],
    ["www.google.com", "google", "organic"],
    ["www.bing.com", "bing", "organic"],
    ["duckduckgo.com", "duckduckgo", "organic"],
    ["t.co", "x", "organic_social"],
    ["xhslink.cn", "xiaohongshu", "organic_social"],
    ["chatgpt.com.attacker.invalid", "unknown", "referral"],
  ]) {
    const touch = lib.parseSignupFirstTouch({
      url: "https://berryon.art/pricing",
      referrer: `https://${host}/private-conversation?token=secret`,
    });
    assert.equal(touch?.source, source);
    assert.equal(touch?.medium, medium);
    assert.equal(JSON.stringify(touch).includes("secret"), false);
  }
  for (const referrer of ["https://berryon.art/tools", "https://app.berryon.art/canvas/private"]) {
    assert.equal(lib.parseSignupFirstTouch({ url: "https://berryon.art/pricing", referrer }), null);
  }
  assert.equal(
    lib.parseSignupFirstTouch({ url: "https://berryon.art/pricing", referrer: "invalid" })?.source,
    "unknown",
  );
});

test("migration navigation between both domain families stays internal", () => {
  const { lib } = createHarness();
  for (const landingHost of ["berryon.art", "berryon.ai"]) {
    for (const referrerHost of ["berryon.art", "app.berryon.art", "berryon.ai", "www.berryon.ai"]) {
      assert.equal(
        lib.parseSignupFirstTouch({
          url: `https://${landingHost}/pricing`,
          referrer: `https://${referrerHost}/tools`,
        }),
        null,
      );
    }
    for (const referrerHost of [
      "berryon.ai.attacker.invalid",
      "fakeberryon.ai",
      "berryon.art.attacker.invalid",
    ]) {
      assert.equal(
        lib.parseSignupFirstTouch({
          url: `https://${landingHost}/pricing`,
          referrer: `https://${referrerHost}/tools`,
        })?.medium,
        "referral",
      );
    }
  }
});

test("only approved UTM enums survive and random, incomplete or invalid UTM becomes unknown", () => {
  const { lib } = createHarness();
  assert.deepEqual(
    plain(
      lib.parseSignupFirstTouch({
        url: "https://berryon.art/tools?utm_source=x&utm_medium=organic_social&utm_campaign=melt_workflow_20261005&utm_content=thread&token=secret",
        referrer: "https://www.google.com/search?q=private",
      }),
    ),
    {
      landingPath: "/tools",
      source: "x",
      medium: "organic_social",
      utmSource: "x",
      utmMedium: "organic_social",
      utmCampaign: "melt_workflow_20261005",
      utmContent: "thread",
    },
  );
  for (const query of [
    "utm_source=private-source&utm_medium=paid&utm_campaign=secret&utm_content=secret",
    "utm_source=chatgpt",
    "utm_source=x&utm_medium=organic_social&utm_campaign=secret",
    "utm_source=x&utm_medium=organic_social&utm_content=secret",
    "utm_term=secret",
  ]) {
    const touch = lib.parseSignupFirstTouch({
      url: `https://berryon.art/tools?${query}`,
      referrer: "https://www.google.com/search",
    });
    assert.equal(touch?.source, "unknown");
    assert.equal(touch?.medium, "unknown");
    assert.equal(JSON.stringify(touch).includes("secret"), false);
    assert.equal(JSON.stringify(touch).includes("private-source"), false);
  }
});

test("first touch survives route changes, reload and denied session storage for seven days", () => {
  const first = createHarness();
  const touch = first.lib.rememberSignupFirstTouch(
    { url: "https://berryon.art/tools", referrer: "https://chatgpt.com/" },
    first.storage as Storage,
    1000,
  );
  assert.deepEqual(
    first.lib.rememberSignupFirstTouch(
      { url: "https://berryon.art/login?token=private", referrer: "" },
      first.storage as Storage,
      2000,
    ),
    touch,
  );
  assert.equal(first.values.size, 1);
  const restored = createHarness({ storage: first.storage });
  assert.deepEqual(
    plain(
      restored.lib.rememberSignupFirstTouch(
        { url: "https://berryon.art/canvas/id", referrer: "" },
        first.storage as Storage,
        3000,
      ),
    ),
    plain(touch),
  );
  assert.equal(
    restored.lib.rememberSignupFirstTouch(
      { url: "https://berryon.art/login", referrer: "" },
      first.storage as Storage,
      1000 + MAX_AGE_MS,
    ),
    null,
  );
  assert.equal(first.values.size, 0);
  assert.equal(
    restored.lib.rememberSignupFirstTouch(
      { url: "https://berryon.art/pricing", referrer: "" },
      first.storage as Storage,
      1000 + MAX_AGE_MS,
    )?.source,
    "direct",
  );

  const denied = createHarness({
    storage: {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    },
  });
  const retained = denied.lib.rememberSignupFirstTouch({
    url: "https://berryon.art/tools",
    referrer: "https://claude.ai/",
  });
  assert.equal(retained?.source, "claude");
  assert.deepEqual(
    denied.lib.rememberSignupFirstTouch({ url: "https://berryon.art/pricing", referrer: "" }),
    retained,
  );
});

test("stored full URLs, private paths, extra fields and future timestamps are rejected", () => {
  for (const stored of [
    { firstTouch: { landingPath: "https://berryon.art/pricing" }, observedAt: 1000 },
    { firstTouch: { landingPath: "/review/invite/secret" }, observedAt: 1000 },
    {
      firstTouch: { source: "chatgpt", fullUrl: "https://berryon.art/?token=secret" },
      observedAt: 1000,
    },
    {
      firstTouch: {
        landingPath: null,
        source: "direct",
        medium: "direct",
        utmSource: null,
        utmMedium: null,
        utmCampaign: null,
        utmContent: null,
      },
      observedAt: 5000,
    },
  ]) {
    const { lib, values, storage } = createHarness();
    values.set("berryon:signup-first-touch", JSON.stringify(stored));
    assert.equal(
      lib.rememberSignupFirstTouch(
        { url: "https://berryon.art/login", referrer: "" },
        storage as Storage,
        3000,
      ),
      null,
    );
    assert.equal(values.size, 0);
  }
});

test("installed Better Auth awaits global capture despite a per-call onRequest and shares concurrent requests", async () => {
  let releaseCapture: (response: Response) => void = () => {};
  let captureStarted: () => void = () => {};
  const started = new Promise<void>((resolve) => {
    captureStarted = resolve;
  });
  const capture = new Promise<Response>((resolve) => {
    releaseCapture = resolve;
  });
  const events: string[] = [];
  let capturedBody: unknown;
  const harness = createHarness({
    url: "https://berryon.art/tools?token=private",
    referrer: "https://chatgpt.com/c/private",
    fetch: async (input, init) => {
      const path = new URL(input.toString()).pathname;
      events.push(path);
      if (path === "/api/registration-attribution/capture") {
        assert.equal(init?.credentials, "include");
        capturedBody = JSON.parse(String(init?.body));
        captureStarted();
        return capture;
      }
      return Response.json({ redirect: false, url: "https://accounts.google.com/" });
    },
  });
  const auth = harness.loadAuth();
  const social = auth.signIn.social(
    { provider: "google", disableRedirect: true },
    {
      onRequest: () => {
        events.push("per-call");
      },
    },
  );
  await started;
  const simultaneous = harness.lib.captureSignupAttributionForAuthRequest(
    {
      url: "https://berryon.art/api/auth/one-tap/callback",
      method: "POST",
    },
    "https://berryon.art",
  );
  assert.deepEqual(events, ["per-call", "/api/registration-attribution/capture"]);
  releaseCapture(Response.json({ success: true }));
  await Promise.all([social, simultaneous]);
  assert.deepEqual(events, [
    "per-call",
    "/api/registration-attribution/capture",
    "/api/auth/sign-in/social",
  ]);
  assert.equal(JSON.stringify(capturedBody).includes("private"), false);
  assert.equal((capturedBody as { firstTouch: { source: string } }).firstTouch.source, "chatgpt");
});

test("only account-creating auth mutations capture and every optional failure still reaches actual auth", async () => {
  for (const authPath of ["/sign-in/social", "/sign-in/email-otp", "/one-tap/callback"]) {
    const events: string[] = [];
    let failedOnce = false;
    const harness = createHarness({
      fetch: async (input) => {
        const path = new URL(input.toString()).pathname;
        events.push(path);
        if (path === "/api/registration-attribution/capture" && !failedOnce) {
          failedOnce = true;
          throw new Error("offline");
        }
        return Response.json({ success: true });
      },
    });
    const auth = harness.loadAuth();
    await auth.$fetch(authPath, {
      method: "POST",
      body: { credential: "private" },
      onRequest: () => {},
    });
    assert.deepEqual(events, ["/api/registration-attribution/capture", `/api/auth${authPath}`]);
    await auth.$fetch(authPath, { method: "POST", body: {} });
    assert.deepEqual(events.slice(2), [
      "/api/registration-attribution/capture",
      `/api/auth${authPath}`,
    ]);
    await auth.$fetch(authPath, { method: "POST", body: {} });
    assert.equal(
      events.filter((path) => path === "/api/registration-attribution/capture").length,
      2,
    );
  }
  const paths: string[] = [];
  const harness = createHarness({
    fetch: async (input) => {
      paths.push(new URL(input.toString()).pathname);
      return Response.json({ success: true });
    },
  });
  const auth = harness.loadAuth();
  for (const path of [
    "/get-session",
    "/sign-out",
    "/email-otp/send-verification-otp",
    "/update-user",
    "/sign-in/social-extra",
  ]) {
    await auth.$fetch(path, { method: "POST", body: {} });
  }
  await auth.$fetch("/sign-in/social", { method: "GET" });
  assert.equal(paths.includes("/api/registration-attribution/capture"), false);
});

test("two-second timeout aborts optional capture and still releases actual auth; HTTP failure retries", async () => {
  let timeout: () => void = () => {};
  let startedCapture: () => void = () => {};
  const started = new Promise<void>((resolve) => {
    startedCapture = resolve;
  });
  let signal: AbortSignal | null | undefined;
  const events: string[] = [];
  const harness = createHarness({
    setTimeout: ((callback: () => void, duration: number) => {
      assert.equal(duration, 2000);
      timeout = callback;
      return 1;
    }) as unknown as typeof setTimeout,
    clearTimeout: (() => {}) as typeof clearTimeout,
    fetch: async (input, init) => {
      const path = new URL(input.toString()).pathname;
      events.push(path);
      if (path === "/api/registration-attribution/capture") {
        signal = init?.signal;
        startedCapture();
        return new Promise<Response>(() => {});
      }
      return Response.json({ success: true });
    },
  });
  const auth = harness.loadAuth();
  const signingIn = auth.$fetch("/sign-in/email-otp", { method: "POST", body: {} });
  await started;
  timeout();
  await signingIn;
  assert.equal(signal?.aborted, true);
  assert.deepEqual(events, [
    "/api/registration-attribution/capture",
    "/api/auth/sign-in/email-otp",
  ]);

  let calls = 0;
  const failedHttp = createHarness({
    fetch: async () => {
      calls++;
      return Response.json({ success: false }, { status: 503 });
    },
  });
  failedHttp.lib.rememberSignupFirstTouch({ url: "https://berryon.art/pricing", referrer: "" });
  const request = { url: "https://berryon.art/api/auth/sign-in/social", method: "POST" };
  await failedHttp.lib.captureSignupAttributionForAuthRequest(request, "https://berryon.art");
  await failedHttp.lib.captureSignupAttributionForAuthRequest(request, "https://berryon.art");
  assert.equal(calls, 2);
});
