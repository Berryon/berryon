import { expect, it } from "vitest";
import { parseAccountBuild, resolveAccountBuild } from "./account-build";

const official = {
  requireAccount: true,
  webOrigin: "https://berryon.ai",
  apiOrigin: "https://api.berryon.ai",
};
const override = {
  BERRYON_DESKTOP_REQUIRE_ACCOUNT: "false",
  BERRYON_DESKTOP_WEB_ORIGIN: "http://127.0.0.1:4010/",
  BERRYON_DESKTOP_API_ORIGIN: "http://localhost:4011",
};

it("defaults to an optional account on the production origins", () => {
  expect(parseAccountBuild({})).toEqual({ ...official, requireAccount: false });
  expect(resolveAccountBuild(true, {})).toEqual({ ...official, requireAccount: false });
});

it("ignores the environment in a packaged app and honours it in development", () => {
  expect(resolveAccountBuild(true, override, official)).toEqual(official);
  expect(resolveAccountBuild(false, override, official)).toEqual({
    requireAccount: false,
    webOrigin: "http://127.0.0.1:4010",
    apiOrigin: "http://localhost:4011",
  });
});

it.each([
  { BERRYON_DESKTOP_REQUIRE_ACCOUNT: "yes" },
  { BERRYON_DESKTOP_WEB_ORIGIN: "http://berryon.ai" },
  { BERRYON_DESKTOP_WEB_ORIGIN: "https://berryon.ai/app" },
  { BERRYON_DESKTOP_API_ORIGIN: "https://user:pass@api.berryon.ai" },
  { BERRYON_DESKTOP_API_ORIGIN: "file:///tmp" },
  { BERRYON_DESKTOP_API_ORIGIN: "api.berryon.ai" },
])("rejects an invalid build value %o", (env) => {
  expect(() => parseAccountBuild(env)).toThrow(/BERRYON_DESKTOP_/);
});
