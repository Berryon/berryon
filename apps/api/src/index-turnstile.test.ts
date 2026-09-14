import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./index.ts", import.meta.url), "utf8");

describe("Turnstile configuration", () => {
  it("retains IP blocking and auth rate limiting", () => {
    expect(source).toContain('baseApp.use("/api/*", rejectBlockedIp);');
    expect(source).toContain('ipRateLimit("auth", AUTH_IP_LIMIT)');
  });

  it("enforces reusable generation clearance at app and marketing generation routes", () => {
    expect(source).toContain('.route("/api/turnstile/generation", generationClearanceRoute)');
    expect(source).toContain("const appGenerationClearanceRoutes");
    expect(source).toContain('requireGenerationClearance("app")');
    expect(source).toContain("const marketingGenerationClearanceRoutes");
    expect(source).toContain('requireGenerationClearance("marketing")');
    expect(source).not.toContain("marketingGenerationTurnstileRoutes");
  });
});
