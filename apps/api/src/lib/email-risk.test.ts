import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "../env";
import { canonicalizeEmailForReward, getRegistrationEmailBlockReason } from "./email-risk";
import { getRegistrationEmailBlockReasonForSignup } from "./registration-email-policy";
import {
  registerSecurityPolicyProvider,
  resetSecurityPolicyProvider,
} from "./security-policy-registry";
import { sendEmail } from "./transactional-email";

const { hasPendingReviewInvitationMock, resendSendMock } = vi.hoisted(() => ({
  hasPendingReviewInvitationMock: vi.fn(),
  resendSendMock: vi.fn(),
}));

vi.mock("../db", () => ({ db: {} }));

vi.mock("./project-review-invitations", () => ({
  hasPendingReviewInvitation: hasPendingReviewInvitationMock,
}));

vi.mock("resend", () => ({
  Resend: class {
    emails = { send: resendSendMock };
  },
}));

const originalResendApiKey = env.RESEND_API_KEY;
const originalEmailFrom = env.EMAIL_FROM;

beforeEach(() => {
  hasPendingReviewInvitationMock.mockReset();
  resendSendMock.mockReset();
  resetSecurityPolicyProvider();
});

afterEach(() => {
  resetSecurityPolicyProvider();
  env.RESEND_API_KEY = originalResendApiKey;
  env.EMAIL_FROM = originalEmailFrom;
  vi.restoreAllMocks();
});

describe("registration email policy", () => {
  it("normalizes casing and whitespace by default", () => {
    expect(canonicalizeEmailForReward("  John.Smith@Example.COM ")).toBe("john.smith@example.com");
  });

  it("blocks known disposable domains and allows standard domains by default", () => {
    expect(getRegistrationEmailBlockReason("bot@mailinator.com")).toBe("disposable_email_domain");
    expect(getRegistrationEmailBlockReason("creator@gmail.com")).toBeNull();
    expect(getRegistrationEmailBlockReason("creator@company.example")).toBeNull();
    expect(getRegistrationEmailBlockReason("not-an-email")).toBe("untrusted_email_domain");
  });

  it("delegates domain restrictions and canonicalization to a registered provider", () => {
    registerSecurityPolicyProvider({
      signupRisk: {
        getRegistrationEmailBlockReason: (email) =>
          email.endsWith("@company.example") ? "untrusted_email_domain" : null,
        canonicalizeEmailForReward: (email) => email.toLowerCase().replace(/\+[^@]+/, ""),
      },
    });

    expect(getRegistrationEmailBlockReason("creator@company.example")).toBe(
      "untrusted_email_domain",
    );
    expect(canonicalizeEmailForReward("Alice+tag@Example.com")).toBe("alice@example.com");
  });
});

describe("invited registration email policy", () => {
  it("allows a provider-blocked company email only while its invitation is pending", async () => {
    registerSecurityPolicyProvider({
      signupRisk: {
        getRegistrationEmailBlockReason: (email) =>
          email.endsWith("@company.example") ? "untrusted_email_domain" : null,
      },
    });
    hasPendingReviewInvitationMock.mockResolvedValue(true);

    await expect(
      getRegistrationEmailBlockReasonForSignup("creator@company.example"),
    ).resolves.toBeNull();
    expect(hasPendingReviewInvitationMock).toHaveBeenCalledWith("creator@company.example");
    expect(getRegistrationEmailBlockReason("creator@company.example")).toBe(
      "untrusted_email_domain",
    );
  });

  it("keeps an uninvited provider-blocked company email blocked", async () => {
    registerSecurityPolicyProvider({
      signupRisk: {
        getRegistrationEmailBlockReason: (email) =>
          email.endsWith("@company.example") ? "untrusted_email_domain" : null,
      },
    });
    hasPendingReviewInvitationMock.mockResolvedValue(false);

    await expect(getRegistrationEmailBlockReasonForSignup("creator@company.example")).resolves.toBe(
      "untrusted_email_domain",
    );
  });

  it("keeps disposable email blocked without checking invitations", async () => {
    hasPendingReviewInvitationMock.mockResolvedValue(true);

    await expect(getRegistrationEmailBlockReasonForSignup("bot@mailinator.com")).resolves.toBe(
      "disposable_email_domain",
    );
    expect(hasPendingReviewInvitationMock).not.toHaveBeenCalled();
  });
});

describe("transactional email", () => {
  it("sends through the configured Resend account", async () => {
    env.RESEND_API_KEY = "test-resend-key";
    env.EMAIL_FROM = "noreply@berryon.ai";
    resendSendMock.mockResolvedValue({ data: { id: "email-id" }, error: null });

    await sendEmail("reviewer@company.example", "Review invitation", "<p>Review</p>");

    expect(resendSendMock).toHaveBeenCalledWith({
      from: "noreply@berryon.ai",
      to: "reviewer@company.example",
      subject: "Review invitation",
      html: "<p>Review</p>",
    });
  });

  it("throws a generic failure without logging the recipient", async () => {
    env.RESEND_API_KEY = "test-resend-key";
    resendSendMock.mockResolvedValue({
      data: null,
      error: { message: "Rejected private@company.example with token secret-token" },
    });
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const failure = sendEmail("private@company.example", "Secret", "<p>token</p>");
    await expect(failure).rejects.toThrow("Email send failed");
    await expect(failure).rejects.not.toThrow(/private@company\.example|secret-token/);
    expect(errorLog).not.toHaveBeenCalled();

    errorLog.mockRestore();
  });
});
