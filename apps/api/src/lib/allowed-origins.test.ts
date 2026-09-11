import { describe, expect, it } from "vitest";
import { getRequestFrontendOrigin } from "./allowed-origins";

const config = {
  ALLOWED_ORIGINS: ["https://berryon.art", "https://berryon.ai", "https://future.example:8443"],
  FRONTEND_URL: "https://legacy.example",
};

describe("request return origin", () => {
  it.each(config.ALLOWED_ORIGINS)("returns the allowlisted origin %s", (origin) => {
    expect(
      getRequestFrontendOrigin(
        new Request("https://api.berryon.ai", { headers: { origin } }),
        config,
      ),
    ).toBe(origin);
  });
  it.each([
    "null",
    "",
    "https://evil.example",
    "https://berryon.ai.evil.example",
    "https://berryon.ai/path",
    "http://berryon.ai",
  ])("rejects untrusted Origin %j without falling back to the API host or old domain", (origin) => {
    expect(
      getRequestFrontendOrigin(
        new Request("https://api.berryon.ai", { headers: { origin } }),
        config,
      ),
    ).toBeUndefined();
  });
  it("matches an Origin-less request only against known API hosts, without trusting proxy headers", () => {
    expect(getRequestFrontendOrigin(new Request("http://api.berryon.ai"), config)).toBe(
      "https://berryon.ai",
    );
    expect(getRequestFrontendOrigin(new Request("https://api.future.example:8443"), config)).toBe(
      "https://future.example:8443",
    );
    expect(
      getRequestFrontendOrigin(
        new Request("https://evil.example", { headers: { "x-forwarded-host": "api.berryon.ai" } }),
        config,
      ),
    ).toBeUndefined();
  });
  it("preserves the legacy default only when no allowlist is configured", () => {
    expect(
      getRequestFrontendOrigin(new Request("http://localhost"), {
        FRONTEND_URL: config.FRONTEND_URL,
      }),
    ).toBe(config.FRONTEND_URL);
  });
});
