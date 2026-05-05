import { describe, expect, it } from "vitest";
import {
  REFERRAL_ATTRIBUTION_COOKIE,
  readReferralAttributionCookie,
} from "../referral-attribution";

describe("referral attribution cookie", () => {
  it("reads and normalizes the referral code from cookie headers", () => {
    const headers = new Headers({
      cookie: `other=value; ${REFERRAL_ATTRIBUTION_COOKIE}=abc123xy`,
    });

    expect(readReferralAttributionCookie(headers)).toBe("ABC123XY");
  });

  it("returns null when the attribution cookie is absent", () => {
    const headers = new Headers({ cookie: "other=value" });

    expect(readReferralAttributionCookie(headers)).toBeNull();
  });
});
