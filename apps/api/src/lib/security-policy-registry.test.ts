import { afterEach, describe, expect, it } from "vitest";
import { canonicalizeEmailForReward, getRegistrationEmailBlockReason } from "./email-risk";
import {
  classifyGenerationPromptBlock,
  classifyNudityRequest,
  getGenerationPromptPolicyVersion,
} from "./generation-prompt-policy";
import { extractNetworkSignals } from "./network-risk";
import { checkRateLimit, resetRateLimitStore, resolveRateLimit } from "./rate-limit";
import {
  getCloudSecurityProviderName,
  getMissingCloudSecurityDomains,
  isCloudSecurityRegistered,
  registerSecurityPolicyProvider,
  resetSecurityPolicyProvider,
} from "./security-policy-registry";

describe("security-policy-registry", () => {
  afterEach(() => {
    resetSecurityPolicyProvider();
    resetRateLimitStore();
  });

  it("starts unregistered with all four required domains missing", () => {
    expect(isCloudSecurityRegistered()).toBe(false);
    expect(getCloudSecurityProviderName()).toBeNull();
    expect(getMissingCloudSecurityDomains()).toEqual([
      "signupRisk",
      "generationClearance",
      "contentModeration",
      "rateLimit",
    ]);
  });

  it("requires a provider name and all four domains to mark Cloud security as registered", () => {
    registerSecurityPolicyProvider(
      {
        signupRisk: {},
        generationClearance: {},
      },
      { providerName: "berryon-cloud" },
    );
    expect(isCloudSecurityRegistered()).toBe(false);
    expect(getMissingCloudSecurityDomains()).toEqual(["contentModeration", "rateLimit"]);

    registerSecurityPolicyProvider({
      contentModeration: {},
      rateLimit: {},
    });
    expect(isCloudSecurityRegistered()).toBe(true);
    expect(getCloudSecurityProviderName()).toBe("berryon-cloud");
    expect(getMissingCloudSecurityDomains()).toEqual([]);
  });

  it("delegates signup risk, network signals, content moderation, and rate limits to registered overrides", () => {
    registerSecurityPolicyProvider(
      {
        signupRisk: {
          getRegistrationEmailBlockReason: (email) =>
            email.endsWith("@blocked.test") ? "untrusted_email_domain" : null,
          canonicalizeEmailForReward: (email) => `canon:${email.toLowerCase()}`,
          extractNetworkSignals: () => ({
            country: "SG",
            asn: 64512,
            isTor: false,
            hostingOrVpnAsn: true,
          }),
        },
        generationClearance: {},
        contentModeration: {
          policyVersion: "cloud-v9",
          classifyPromptBlock: (request) =>
            typeof request === "object" &&
            request !== null &&
            "prompt" in request &&
            request.prompt === "custom-blocked"
              ? "lexical"
              : null,
          classifyNudityRequest: (text) => (text === "custom-nude" ? "nudity" : null),
        },
        rateLimit: {
          resolveLimit: (bucket, fallback) =>
            bucket === "checkout" ? { windowMs: 60_000, maxRequests: 1 } : fallback,
        },
      },
      { providerName: "test-cloud" },
    );

    expect(getRegistrationEmailBlockReason("user@blocked.test")).toBe("untrusted_email_domain");
    expect(getRegistrationEmailBlockReason("user@custom-company.io")).toBeNull();
    expect(canonicalizeEmailForReward("Alice@Example.com")).toBe("canon:alice@example.com");
    expect(extractNetworkSignals(new Headers())).toEqual({
      country: "SG",
      asn: 64512,
      isTor: false,
      hostingOrVpnAsn: true,
    });

    expect(getGenerationPromptPolicyVersion()).toBe("cloud-v9");
    expect(classifyGenerationPromptBlock({ prompt: "custom-blocked" })).toBe("lexical");
    expect(classifyGenerationPromptBlock({ prompt: "safe landscape" })).toBeNull();
    expect(classifyNudityRequest("custom-nude")).toBe("nudity");
    expect(classifyNudityRequest("landscape")).toBeNull();

    expect(resolveRateLimit("checkout", { windowMs: 3_600_000, maxRequests: 5 })).toEqual({
      windowMs: 60_000,
      maxRequests: 1,
    });
    expect(checkRateLimit("checkout:user-1", { windowMs: 3_600_000, maxRequests: 5 }).limited).toBe(
      false,
    );
    expect(checkRateLimit("checkout:user-1", { windowMs: 3_600_000, maxRequests: 5 }).limited).toBe(
      true,
    );
  });

  it("merges optional requestIntegrity providers without affecting required domains", () => {
    const handleRequest = async () => undefined;
    registerSecurityPolicyProvider({
      requestIntegrity: { handleRequest },
    });
    expect(isCloudSecurityRegistered()).toBe(false);
    expect(getMissingCloudSecurityDomains()).toEqual([
      "signupRisk",
      "generationClearance",
      "contentModeration",
      "rateLimit",
    ]);
  });
});
