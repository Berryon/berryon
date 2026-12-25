import type { GenerationClearanceReason } from "@repo/shared";
import type { Context, Next } from "hono";

export type SecurityPolicyDomain =
  | "signupRisk"
  | "generationClearance"
  | "contentModeration"
  | "rateLimit";

export const REQUIRED_CLOUD_SECURITY_DOMAINS: readonly SecurityPolicyDomain[] = [
  "signupRisk",
  "generationClearance",
  "contentModeration",
  "rateLimit",
];

export type RegistrationEmailBlockReason = "disposable_email_domain" | "untrusted_email_domain";

export type NetworkSignals = {
  country: string | null;
  asn: number | null;
  isTor: boolean;
  hostingOrVpnAsn: boolean | null;
};

export type SignupBonusNetworkBlockReason = "tor_exit_node" | "hosting_or_vpn_asn";

export type SignupBonusLimits = {
  dailyIpLimit: number;
  weeklyIpLimit: number;
  rollingDayMs: number;
  rollingWeekMs: number;
  newAccountEvaluationWindowMs: number;
  requireOAuthForSignupBonus: boolean;
};

export type SignupRiskPolicyProvider = {
  getRegistrationEmailBlockReason?: (email: string) => RegistrationEmailBlockReason | null;
  canonicalizeEmailForReward?: (email: string) => string;
  extractNetworkSignals?: (headers: Headers) => NetworkSignals;
  getSignupBonusNetworkBlockReason?: (
    signals: NetworkSignals,
    existingMetadata?: unknown,
  ) => SignupBonusNetworkBlockReason | null;
  getSignupBonusLimits?: () => SignupBonusLimits;
};

export type GenerationClearanceScope = "app" | "marketing";

export type GenerationClearanceThresholds = {
  trustedAgeMs: number;
  trustedGenerationDays: number;
  velocityWindowMs: number;
  velocityThreshold: number;
};

export type GenerationClearancePolicyProvider = {
  getThresholds?: () => GenerationClearanceThresholds;
  getSessionExemption?: (
    sessionId: string,
    scope: GenerationClearanceScope,
  ) => "automation" | "development" | null;
  requiresClearance?: (input: {
    userId: string;
    sessionId: string;
    scope: GenerationClearanceScope;
  }) => Promise<{ required: boolean; reason: GenerationClearanceReason } | null>;
};

export type ContentModerationBlockCategory =
  | "lexical"
  | "child_safety_csam_term"
  | "child_safety_minor_sexualized"
  | "indirect_instruction"
  | "nudity";

export type ContentModerationEscalationInput = {
  userId: string;
  reason: string;
  verdict: string;
  policyVersion?: string;
};

export type ContentModerationPolicyProvider = {
  policyVersion?: string;
  classifyPromptBlock?: (
    request: unknown,
    semanticReview: boolean,
  ) => ContentModerationBlockCategory | null;
  classifyNudityRequest?: (text: string) => "nudity" | null;
  getRequestPolicyPrompt?: () => string;
  getImagePolicyPrompt?: () => string;
  onEscalatedBlock?: (input: ContentModerationEscalationInput) => Promise<void>;
};

export type RateLimitConfigLike = {
  windowMs: number;
  maxRequests: number;
};

export type RateLimitBucket =
  | "global"
  | "review-sync"
  | "auth"
  | "signup-rewards"
  | "registration-attribution"
  | "api-user"
  | "checkout"
  | "webhook"
  | "ai-generation"
  | "presign-second"
  | "presign-minute"
  | "presign-hour";

export type RateLimitPolicyProvider = {
  resolveLimit?: (bucket: RateLimitBucket, fallback: RateLimitConfigLike) => RateLimitConfigLike;
  getAgentChatMaxTurnsPerHour?: () => number;
};

export type RequestIntegrityPolicyProvider = {
  handleRequest?: (c: Context, next: Next) => Promise<Response | undefined>;
};

export type SecurityPolicyOverrides = {
  signupRisk?: SignupRiskPolicyProvider;
  generationClearance?: GenerationClearancePolicyProvider;
  contentModeration?: ContentModerationPolicyProvider;
  rateLimit?: RateLimitPolicyProvider;
  requestIntegrity?: RequestIntegrityPolicyProvider;
};

let registeredOverrides: SecurityPolicyOverrides = {};
let cloudSecurityProviderName: string | null = null;

export function registerSecurityPolicyProvider(
  overrides: SecurityPolicyOverrides,
  options?: { providerName?: string },
): void {
  registeredOverrides = {
    signupRisk: overrides.signupRisk
      ? { ...registeredOverrides.signupRisk, ...overrides.signupRisk }
      : registeredOverrides.signupRisk,
    generationClearance: overrides.generationClearance
      ? { ...registeredOverrides.generationClearance, ...overrides.generationClearance }
      : registeredOverrides.generationClearance,
    contentModeration: overrides.contentModeration
      ? { ...registeredOverrides.contentModeration, ...overrides.contentModeration }
      : registeredOverrides.contentModeration,
    rateLimit: overrides.rateLimit
      ? { ...registeredOverrides.rateLimit, ...overrides.rateLimit }
      : registeredOverrides.rateLimit,
    requestIntegrity: overrides.requestIntegrity
      ? { ...registeredOverrides.requestIntegrity, ...overrides.requestIntegrity }
      : registeredOverrides.requestIntegrity,
  };
  if (options?.providerName) {
    cloudSecurityProviderName = options.providerName;
  }
}

export function getSecurityPolicyOverrides(): Readonly<SecurityPolicyOverrides> {
  return registeredOverrides;
}

export function getMissingCloudSecurityDomains(): SecurityPolicyDomain[] {
  return REQUIRED_CLOUD_SECURITY_DOMAINS.filter((domain) => !registeredOverrides[domain]);
}

export function isCloudSecurityRegistered(): boolean {
  return cloudSecurityProviderName !== null && getMissingCloudSecurityDomains().length === 0;
}

export function getCloudSecurityProviderName(): string | null {
  return cloudSecurityProviderName;
}

export function resetSecurityPolicyProvider(): void {
  registeredOverrides = {};
  cloudSecurityProviderName = null;
}
