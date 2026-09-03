import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./index.ts", import.meta.url), "utf8");

describe("Turnstile rollback switch", () => {
  it("keeps manual IP blocks active while bypassing signup verification when disabled", () => {
    expect(source).toContain('baseApp.use("/api/*", rejectBlockedIp);');
    expect(source).toMatch(/requiresSignupVerification =\s+env\.TURNSTILE_ENABLED/);
  });

  it("enforces reusable generation clearance at app and marketing generation routes", () => {
    expect(source).toContain('.route("/api/turnstile/generation", generationClearanceRoute)');
    expect(source).toContain("const appGenerationClearanceRoutes");
    expect(source).toContain('requireGenerationClearance("app-canary")');
    expect(source).toContain("const marketingGenerationClearanceRoutes");
    expect(source).toContain('requireGenerationClearance("marketing")');
    expect(source).not.toContain("marketingGenerationTurnstileRoutes");
  });
});
