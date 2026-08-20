import { describe, expect, it } from "vitest";
import { canonicalizeEmailForReward, getSignupRewardEmailBlockReason } from "./email-risk";

describe("email reward risk", () => {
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

  it("blocks known disposable domains from signup rewards", () => {
    expect(getSignupRewardEmailBlockReason("bot@mailinator.com")).toBe("disposable_email_domain");
  });

  it("allows common mailbox providers and defers unknown domains", () => {
    expect(getSignupRewardEmailBlockReason("creator@gmail.com")).toBeNull();
    expect(getSignupRewardEmailBlockReason("creator@unknown-company.example")).toBe(
      "untrusted_email_domain",
    );
  });
});
