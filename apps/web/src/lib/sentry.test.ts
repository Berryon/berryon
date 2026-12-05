import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import { isReviewUrl, sanitizeReviewUrl } from "./review-url-privacy";

const code = transformSync(readFileSync(new URL("./sentry.ts", import.meta.url), "utf8"), {
  loader: "ts",
  format: "cjs",
  target: "es2022",
  supported: { "dynamic-import": false },
  define: { "import.meta.env.MODE": '"production"' },
}).code;

function createHarness(enabled = true) {
  let imports = 0;
  let options: Parameters<typeof import("@sentry/react").init>[0];
  const users: unknown[] = [];
  const captured: unknown[] = [];
  const location = { href: "https://berryon.ai/app" };
  const module = { exports: {} as typeof import("./sentry") };
  runInNewContext(code, {
    module,
    window: { location },
    require(name: string) {
      if (name === "@/env")
        return { env: { VITE_SENTRY_DSN: enabled ? "https://public@example.invalid/1" : "" } };
      if (name === "@/lib/app-version") return { APP_VERSION: "build-timestamp" };
      if (name === "@/lib/review-url-privacy") return { isReviewUrl, sanitizeReviewUrl };
      if (name === "@sentry/react") {
        imports += 1;
        return {
          init: (value: typeof options) => {
            options = value;
          },
          setUser: (user: unknown) => users.push(user),
          captureException: (error: unknown) => captured.push(error),
        };
      }
      throw new Error(`Unexpected import: ${name}`);
    },
  });
  return {
    api: module.exports,
    users,
    captured,
    location,
    imports: () => imports,
    options: () => options,
  };
}

test("disabled Sentry never imports the SDK for initialization, identity, or errors", async () => {
  const h = createHarness(false);
  await h.api.initSentry();
  await h.api.setSentryUser("user-a");
  h.api.captureException(new Error("disabled"));
  await new Promise(setImmediate);
  assert.equal(h.imports(), 0);
});

test("Sentry identifies users with only the ID and clears it on logout", async () => {
  const h = createHarness();
  await h.api.initSentry();
  await h.api.setSentryUser("user-a");
  await h.api.setSentryUser(null);
  await h.api.setSentryUser("user-b");
  assert.deepEqual(JSON.parse(JSON.stringify(h.users)), [
    null,
    { id: "user-a" },
    null,
    { id: "user-b" },
  ]);
  assert.equal(h.imports(), 1);
  assert.equal(h.options()?.sendDefaultPii, false);
});

test("logout during deferred SDK import cannot restore the old user", async () => {
  const h = createHarness();
  const login = h.api.setSentryUser("user-a");
  const logout = h.api.setSentryUser(null);
  assert.equal(h.imports(), 0);
  await Promise.all([login, logout]);
  assert.deepEqual(h.users, [null, null]);
});

test("clearing an anonymous user before initSentry does not eagerly import the SDK", async () => {
  const h = createHarness();
  await h.api.setSentryUser(null);
  assert.equal(h.imports(), 0);
  await h.api.initSentry();
  assert.equal(h.imports(), 1);
  assert.deepEqual(h.users, [null]);
});

test("review events stay filtered and review URLs in breadcrumbs stay sanitized", async () => {
  const h = createHarness();
  await h.api.initSentry();
  const options = h.options();
  assert.ok(options);
  const reviewUrl = "https://berryon.ai/review/invite/secret-token";
  assert.equal(options.beforeSend?.({ type: undefined, request: { url: reviewUrl } }, {}), null);
  assert.equal(
    options.beforeSendTransaction?.({ type: "transaction", transaction: reviewUrl }, {}),
    null,
  );
  const breadcrumb = options.beforeBreadcrumb?.({ data: { url: reviewUrl } }, {});
  assert.equal(breadcrumb?.data?.url, sanitizeReviewUrl(reviewUrl));
  h.location.href = reviewUrl;
  h.api.captureException(new Error("private review"));
  await new Promise(setImmediate);
  assert.equal(h.captured.length, 0);
});
