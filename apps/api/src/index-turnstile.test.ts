import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./index.ts", import.meta.url), "utf8");

describe("Turnstile rollback switch", () => {
  it("bypasses the recent IP and signup verification gates when disabled", () => {
    expect(source).toContain("if (!env.TURNSTILE_ENABLED) return next();");
    expect(source).toMatch(/requiresSignupVerification =\s+env\.TURNSTILE_ENABLED/);
  });

  it("validates generation once before Cloudflare pre-clearance protects API commands", () => {
    expect(source).toContain(
      'baseApp.post("/api/turnstile/generation", requireTurnstile("generation", true)',
    );
    expect(source).not.toContain("const generationTurnstileRoutes =");
    expect(source).toContain("const marketingGenerationTurnstileRoutes");
  });
});
