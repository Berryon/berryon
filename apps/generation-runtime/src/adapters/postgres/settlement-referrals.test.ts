import { describe, expect, it } from "vitest";
import {
  decideQualifiedReferralReward,
  getCurrentUtcWeekBounds,
  isWithinReferralSignupApplyWindow,
} from "./settlement-referrals";

const userCreatedAt = new Date("2026-08-18T12:00:00.000Z");

describe("legacy referral qualification decisions", () => {
  it("keeps the exact 15-minute boundary and legacy future-timestamp behavior", () => {
    expect(
      isWithinReferralSignupApplyWindow(userCreatedAt, new Date("2026-08-18T12:15:00.000Z")),
    ).toBe(true);
    expect(
      isWithinReferralSignupApplyWindow(userCreatedAt, new Date("2026-08-18T12:15:00.001Z")),
    ).toBe(false);
    expect(
      isWithinReferralSignupApplyWindow(userCreatedAt, new Date("2026-08-18T11:59:59.999Z")),
    ).toBe(true);
  });

  it("applies blocking precedence before signup-bonus and weekly-cap checks", () => {
    expect(
      decideQualifiedReferralReward({
        referredUserCreatedAt: userCreatedAt,
        referralCreatedAt: new Date("2026-08-18T12:15:00.001Z"),
        hasBlockedSignupBonus: true,
        awardedThisWeek: 200,
      }),
    ).toEqual({
      kind: "blocked",
      reason: "applied_after_signup_window",
      creditsAwarded: 0,
    });
    expect(
      decideQualifiedReferralReward({
        referredUserCreatedAt: userCreatedAt,
        referralCreatedAt: new Date("2026-08-18T12:10:00.000Z"),
        hasBlockedSignupBonus: true,
        awardedThisWeek: 200,
      }),
    ).toEqual({
      kind: "blocked",
      reason: "signup_bonus_blocked",
      creditsAwarded: 0,
    });
  });

  it("allows exactly one 40-credit reward at the 200-credit weekly cap", () => {
    expect(
      decideQualifiedReferralReward({
        referredUserCreatedAt: userCreatedAt,
        referralCreatedAt: new Date("2026-08-18T12:10:00.000Z"),
        hasBlockedSignupBonus: false,
        awardedThisWeek: 160,
      }),
    ).toEqual({ kind: "grant", creditsAwarded: 40 });
    expect(
      decideQualifiedReferralReward({
        referredUserCreatedAt: userCreatedAt,
        referralCreatedAt: new Date("2026-08-18T12:10:00.000Z"),
        hasBlockedSignupBonus: false,
        awardedThisWeek: 161,
      }),
    ).toEqual({
      kind: "blocked",
      reason: "weekly_cap_reached",
      creditsAwarded: 0,
    });
  });
});

describe("UTC referral week bounds", () => {
  it("uses Monday 00:00 UTC as an inclusive start and the next Monday as an exclusive end", () => {
    const { start, end } = getCurrentUtcWeekBounds(new Date("2026-08-23T23:59:59.999Z"));
    expect(start.toISOString()).toBe("2026-08-17T00:00:00.000Z");
    expect(end.toISOString()).toBe("2026-08-24T00:00:00.000Z");

    const monday = getCurrentUtcWeekBounds(new Date("2026-08-24T00:00:00.000Z"));
    expect(monday.start.toISOString()).toBe("2026-08-24T00:00:00.000Z");
    expect(monday.end.toISOString()).toBe("2026-08-31T00:00:00.000Z");
  });
});
