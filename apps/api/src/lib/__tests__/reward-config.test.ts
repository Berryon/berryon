import {
  DAILY_GRANT_CREDITS,
  MAX_WEEKLY_REFERRAL_REWARDS,
  REFERRED_REWARD,
  REFERRER_REWARD,
  SIGNUP_BONUS_CREDITS,
} from "@repo/shared";
import { describe, expect, it } from "vitest";

describe("reward configuration", () => {
  it("matches the current free reward policy", () => {
    expect(SIGNUP_BONUS_CREDITS).toBe(200);
    expect(DAILY_GRANT_CREDITS).toBe(50);
    expect(REFERRER_REWARD).toBe(20);
    expect(REFERRED_REWARD).toBe(20);
    expect(MAX_WEEKLY_REFERRAL_REWARDS).toBe(200);
  });
});
