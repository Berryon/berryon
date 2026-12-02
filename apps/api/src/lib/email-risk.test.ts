import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "../env";
import { canonicalizeEmailForReward, getRegistrationEmailBlockReason } from "./email-risk";
import { getRegistrationEmailBlockReasonForSignup } from "./registration-email-policy";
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
});

afterEach(() => {
  env.RESEND_API_KEY = originalResendApiKey;
  env.EMAIL_FROM = originalEmailFrom;
  vi.restoreAllMocks();
});

describe("registration email policy", () => {
  it("collapses Gmail dots, subaddresses, casing, and googlemail aliases", () => {
    const variants = [
      "John.Smith+berry@gmail.com",
      "johnsmith+test@googlemail.com",
      "J.O.H.N.S.M.I.T.H@GMAIL.COM",
    ];

    expect(variants.map(canonicalizeEmailForReward)).toEqual([
      "johnsmith@gmail.com",
      "johnsmith@gmail.com",
      "johnsmith@gmail.com",
    ]);
  });

  it("removes Microsoft subaddresses without removing meaningful dots", () => {
    expect(canonicalizeEmailForReward("John.Smith+berry@Outlook.com")).toBe(
      "john.smith@outlook.com",
    );
  });

  it("preserves punctuation for providers without documented alias rules", () => {
    expect(canonicalizeEmailForReward("John.Smith+berry@example.com")).toBe(
      "john.smith+berry@example.com",
    );
  });

  it("blocks known disposable domains", () => {
    expect(getRegistrationEmailBlockReason("bot@mailinator.com")).toBe("disposable_email_domain");
  });

  it("allows common mailbox providers and blocks unknown domains", () => {
    expect(getRegistrationEmailBlockReason("creator@gmail.com")).toBeNull();
    expect(getRegistrationEmailBlockReason("creator@unknown-company.example")).toBe(
      "untrusted_email_domain",
    );
  });
});

describe("invited registration email policy", () => {
  it("allows an untrusted company email only while its invitation is pending", async () => {
    hasPendingReviewInvitationMock.mockResolvedValue(true);

    await expect(
      getRegistrationEmailBlockReasonForSignup("creator@company.example"),
    ).resolves.toBeNull();
    expect(hasPendingReviewInvitationMock).toHaveBeenCalledWith("creator@company.example");
    expect(getRegistrationEmailBlockReason("creator@company.example")).toBe(
      "untrusted_email_domain",
    );
  });

  it("keeps an uninvited company email blocked", async () => {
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
