import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./index.ts", import.meta.url), "utf8");

describe("Turnstile rollback switch", () => {
  it("bypasses the recent IP and signup verification gates when disabled", () => {
    expect(source).toContain("if (!env.TURNSTILE_ENABLED) return next();");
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
