import assert from "node:assert/strict";
import test from "node:test";
import { resolveRuntimeApiUrl } from "./runtime-api-url";

test("production pairs the current domain with its API and ignores the build-time URL", () => {
  for (const domain of ["berryon.art", "berryon.ai", "future.example", "www.future.example"]) {
    assert.equal(
      resolveRuntimeApiUrl(true, `https://${domain}`, "https://api.legacy.example"),
      `https://api.${domain}`,
    );
  }
  assert.equal(
    resolveRuntimeApiUrl(true, "https://future.example:8443"),
    "https://api.future.example:8443",
  );
  assert.throws(() => resolveRuntimeApiUrl(true, "null"));
});

test("SSR has no browser API origin; development retains Portless configuration", () => {
  assert.equal(resolveRuntimeApiUrl(true, undefined, "https://api.legacy.example"), "");
  assert.equal(
    resolveRuntimeApiUrl(
      false,
      "https://fix.berryon.localhost",
      "https://fix.api.berryon.localhost",
    ),
    "https://fix.api.berryon.localhost",
  );
  assert.equal(resolveRuntimeApiUrl(false, undefined), "http://localhost:3060");
});
