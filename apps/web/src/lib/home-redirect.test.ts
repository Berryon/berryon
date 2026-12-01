import assert from "node:assert/strict";
import test from "node:test";
import { shouldRedirectSignedInMarketingHome } from "./home-redirect";

test("redirects signed-in visitors from marketing home to /app unless opted out", () => {
  assert.equal(
    shouldRedirectSignedInMarketingHome({
      hasRealSession: true,
      isPending: false,
      search: "",
    }),
    true,
  );
  assert.equal(
    shouldRedirectSignedInMarketingHome({
      hasRealSession: true,
      isPending: false,
      search: "?utm_source=x&utm_medium=organic_social",
    }),
    true,
  );
});

test("stays on marketing home when pending, signed out, or explicitly opted out", () => {
  assert.equal(
    shouldRedirectSignedInMarketingHome({
      hasRealSession: true,
      isPending: true,
      search: "",
    }),
    false,
  );
  assert.equal(
    shouldRedirectSignedInMarketingHome({
      hasRealSession: false,
      isPending: false,
      search: "",
    }),
    false,
  );
  assert.equal(
    shouldRedirectSignedInMarketingHome({
      hasRealSession: true,
      isPending: false,
      search: "?marketing=1",
    }),
    false,
  );
  assert.equal(
    shouldRedirectSignedInMarketingHome({
      hasRealSession: true,
      isPending: false,
      search: "?utm_source=x&marketing=1",
    }),
    false,
  );
});
